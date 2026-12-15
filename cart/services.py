from django.core.exceptions import ValidationError
from django.db import transaction

from .models import Cart, CartItem

CART_SESSION_KEY = "cart_id"


def get_cart(request, create=False):
    """Корзина текущего посетителя. При create=False может вернуть None."""
    if request.user.is_authenticated:
        if create:
            return Cart.objects.get_or_create(user=request.user)[0]
        return Cart.objects.filter(user=request.user).first()

    cart_id = request.session.get(CART_SESSION_KEY)
    cart = Cart.objects.filter(pk=cart_id, user__isnull=True).first() if cart_id else None
    if cart is None and create:
        cart = Cart.objects.create()
        request.session[CART_SESSION_KEY] = cart.pk
    return cart


def set_quantity(cart, variant, quantity):
    """Ставит количество варианта в корзине, но не больше остатка именно этого варианта."""
    if not variant.is_active or not variant.product.is_active:
        raise ValidationError("Товар снят с продажи.")
    quantity = min(quantity, variant.stock)
    if quantity <= 0:
        CartItem.objects.filter(cart=cart, variant=variant).delete()
        return 0
    CartItem.objects.update_or_create(cart=cart, variant=variant, defaults={"quantity": quantity})
    cart.save(update_fields=["updated_at"])
    return quantity


def add_to_cart(cart, variant, quantity=1):
    current = cart.items.filter(variant=variant).values_list("quantity", flat=True).first() or 0
    return set_quantity(cart, variant, current + quantity)


@transaction.atomic
def merge_carts(source, target):
    """Переносит варианты из корзины гостя в корзину пользователя и удаляет корзину гостя."""
    for item in source.items.select_related("variant"):
        add_to_cart(target, item.variant, item.quantity)
    source.delete()
