import logging
from decimal import Decimal

from django.db import transaction
from django.db.models import F

from catalog.models import Product, ProductVariant

from .models import Order, OrderItem, OrderStatusLog, PromoCode
from .tasks import enqueue, send_order_placed_task, send_status_changed_task

logger = logging.getLogger(__name__)

COURIER_COST = Decimal("500")
FREE_DELIVERY_FROM = Decimal("5000")


class OrderError(Exception):
    """Операцию с заказом нельзя выполнить. Текст ошибки можно показать пользователю."""


def get_valid_promo(code, *, lock=False):
    queryset = PromoCode.objects.select_for_update() if lock else PromoCode.objects
    promo = queryset.filter(code=code.strip().upper()).first()
    if promo is None or not promo.is_valid_now():
        raise OrderError("Промокод не найден или больше не действует.")
    return promo


def delivery_cost_for(method, amount):
    if method == Order.Delivery.COURIER and amount < FREE_DELIVERY_FROM:
        return COURIER_COST
    return Decimal("0")


@transaction.atomic
def place_order(
    *, user, cart, delivery_method, full_name, phone, email, address="", comment="", promo_code=""
):
    """Оформляет заказ из корзины: списывает остатки, применяет промокод, очищает корзину."""
    items = list(cart.items.all())
    if not items:
        raise OrderError("Корзина пуста.")
    if delivery_method == Order.Delivery.COURIER and not address.strip():
        raise OrderError("Для доставки курьером укажите адрес.")

    # Блокируем строки вариантов до конца транзакции.
    # Порядок по pk защищает от взаимоблокировок
    variants = {
        v.pk: v
        for v in ProductVariant.objects.select_for_update()
        .select_related("product")
        .filter(pk__in=[item.variant_id for item in items])
        .order_by("pk")
    }
    for item in items:
        variant = variants[item.variant_id]
        if not variant.is_active or not variant.product.is_active:
            raise OrderError(f"Товар «{variant.product.name}» снят с продажи.")
        if variant.stock < item.quantity:
            raise OrderError(
                f"«{variant.product.name}», вариант «{variant.name}»: "
                f"осталось только {variant.stock} шт."
            )

    promo = get_valid_promo(promo_code, lock=True) if promo_code.strip() else None
    subtotal = sum(variants[item.variant_id].price * item.quantity for item in items)
    discount = Decimal("0")
    if promo:
        discount = (subtotal * promo.discount_percent / 100).quantize(Decimal("0.01"))
    delivery_cost = delivery_cost_for(delivery_method, subtotal - discount)

    order = Order.objects.create(
        user=user,
        full_name=full_name,
        phone=phone,
        email=email,
        delivery_method=delivery_method,
        address=address,
        comment=comment,
        promo_code=promo,
        subtotal=subtotal,
        discount=discount,
        delivery_cost=delivery_cost,
        total=subtotal - discount + delivery_cost,
    )
    OrderItem.objects.bulk_create(
        OrderItem(
            order=order,
            product=variants[item.variant_id].product,
            variant=variants[item.variant_id],
            product_name=variants[item.variant_id].product.name,
            variant_name=variants[item.variant_id].name,
            price=variants[item.variant_id].price,
            quantity=item.quantity,
        )
        for item in items
    )
    for item in items:
        ProductVariant.objects.filter(pk=item.variant_id).update(stock=F("stock") - item.quantity)
    # Остаток товара — сумма остатков вариантов: обновляем после списания
    for product_id in {variant.product_id for variant in variants.values()}:
        Product.objects.get(pk=product_id).recalc_stock()
    if promo:
        PromoCode.objects.filter(pk=promo.pk).update(used_count=F("used_count") + 1)

    OrderStatusLog.objects.create(
        order=order, to_status=order.status, changed_by=user, comment="Заказ оформлен"
    )
    cart.items.all().delete()

    # Задача ставится в очередь только после успешного COMMIT: если транзакция откатится,
    # письма не будет. Само письмо отправляет worker, а не веб-процесс
    transaction.on_commit(lambda: enqueue(send_order_placed_task, order.pk))
    logger.info("Оформлен заказ №%s на сумму %s, покупатель %s", order.pk, order.total, user)
    return order


@transaction.atomic
def change_status(order, new_status, *, by, comment=""):
    order = Order.objects.select_for_update().get(pk=order.pk)
    if not order.can_change_to(new_status):
        raise OrderError(
            f"Заказ №{order.pk}: нельзя перейти из «{order.get_status_display()}» "
            f"в «{Order.Status(new_status).label}»."
        )
    # Причина отмены обязательна: она попадает в историю статусов и видна покупателю
    if new_status == Order.Status.CANCELLED and not comment.strip():
        raise OrderError("Для отмены заказа укажите причину.")
    if new_status == Order.Status.CANCELLED:
        items = list(order.items.all())
        for item in items:
            ProductVariant.objects.filter(pk=item.variant_id).update(
                stock=F("stock") + item.quantity
            )
        for product_id in {item.product_id for item in items}:
            Product.objects.get(pk=product_id).recalc_stock()

    old_status = order.status
    order.status = new_status
    order.save(update_fields=["status", "updated_at"])
    OrderStatusLog.objects.create(
        order=order, from_status=old_status, to_status=new_status, changed_by=by, comment=comment
    )
    transaction.on_commit(lambda: enqueue(send_status_changed_task, order.pk))
    logger.info("Заказ №%s: %s → %s (%s)", order.pk, old_status, new_status, by)
    return order


@transaction.atomic
def cancel_by_customer(order, user):
    # Статус проверяем по свежей заблокированной строке, а не по объекту, загруженному раньше
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.user_id != user.pk:
        raise OrderError("Это не ваш заказ.")
    if not order.can_be_cancelled_by_customer:
        raise OrderError("Заказ уже в работе, отменить его можно только через менеджера.")
    return change_status(order, Order.Status.CANCELLED, by=user, comment="Отменён покупателем")
