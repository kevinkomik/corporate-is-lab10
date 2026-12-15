from decimal import Decimal

from django.contrib import admin
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase
from rest_framework.test import APIClient

from cart.models import Cart
from cart.services import add_to_cart
from catalog.admin import ProductVariantInline
from catalog.models import Category, Product, ProductVariant
from orders.models import Order
from orders.services import OrderError, place_order

User = get_user_model()

CUSTOMER = {
    "full_name": "Иванова Анна",
    "phone": "+79130000000",
    "email": "anna@example.com",
    "delivery_method": Order.Delivery.PICKUP,
}


class ProductVariantTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        category = Category.objects.create(name="Одежда", slug="clothes")
        cls.tshirt = Product.objects.create(
            category=category,
            name="Футболка",
            slug="tshirt",
            sku="TS-1",
            price=Decimal("1000"),
            stock=0,
        )
        cls.small = ProductVariant.objects.create(
            product=cls.tshirt, name="S", sku="TS-1-S", price=Decimal("1000"), stock=1
        )
        cls.large = ProductVariant.objects.create(
            product=cls.tshirt, name="L", sku="TS-1-L", price=Decimal("1200"), stock=10
        )
        cls.user = User.objects.create_user("buyer", password="pass12345")

    def setUp(self):
        self.cart = Cart.objects.create(user=self.user)

    def test_product_stock_is_sum_of_variant_stocks(self):
        self.tshirt.refresh_from_db()
        self.assertEqual(self.tshirt.stock, 11)

        self.large.stock = 4
        self.large.save()
        self.tshirt.refresh_from_db()
        self.assertEqual(self.tshirt.stock, 5)

    def test_cart_keeps_separate_lines_per_variant(self):
        add_to_cart(self.cart, self.small, 1)
        add_to_cart(self.cart, self.large, 2)

        self.assertEqual(self.cart.items.count(), 2)
        self.assertEqual(
            sorted((i.variant.name, i.quantity) for i in self.cart.items.all()),
            [("L", 2), ("S", 1)],
        )
        self.assertEqual(self.cart.total, Decimal("3400"))  # 1000 + 2 × 1200

    def test_cannot_buy_more_than_variant_stock_when_other_variants_have_stock(self):
        """Негативный сценарий: у варианта S кончился товар, хотя у L ещё 10 штук."""
        add_to_cart(self.cart, self.small, 1)
        ProductVariant.objects.filter(pk=self.small.pk).update(stock=0)  # S раскупили

        with self.assertRaisesMessage(OrderError, "S"):
            place_order(user=self.user, cart=self.cart, **CUSTOMER)

        self.assertFalse(Order.objects.exists())
        self.large.refresh_from_db()
        self.assertEqual(self.large.stock, 10)  # остаток другого варианта не тронут

    def test_order_item_snapshot_contains_variant_name(self):
        add_to_cart(self.cart, self.large, 2)
        order = place_order(user=self.user, cart=self.cart, **CUSTOMER)

        item = order.items.get()
        self.assertEqual(item.variant_name, "L")
        self.assertEqual(item.product_name, "Футболка")
        self.assertEqual(item.price, Decimal("1200"))

        # Снимок: переименование варианта не меняет уже оформленный заказ
        self.large.name = "XL"
        self.large.save()
        item.refresh_from_db()
        self.assertEqual(item.variant_name, "L")

    def test_inactive_variant_cannot_be_added_to_cart(self):
        """Негативный сценарий: снятый с продажи вариант в корзину не кладётся."""
        self.small.is_active = False
        self.small.save()

        with self.assertRaises(ValidationError):
            add_to_cart(self.cart, self.small, 1)
        self.assertEqual(self.cart.items.count(), 0)

    def test_api_rejects_inactive_variant(self):
        self.small.is_active = False
        self.small.save()

        api = APIClient()
        api.force_authenticate(self.user)
        response = api.post("/api/cart/items/", {"variant": self.small.pk, "quantity": 1})
        self.assertEqual(response.status_code, 400)

    def test_variants_are_editable_inline_in_admin(self):
        model_admin = admin.site._registry[Product]
        self.assertIn(ProductVariantInline, model_admin.inlines)
        self.assertIn("variants", [f.name for f in Product._meta.get_fields()])
