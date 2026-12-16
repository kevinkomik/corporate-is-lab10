from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core import mail
from django.db import transaction
from django.test import TestCase

from cart.models import Cart
from cart.services import add_to_cart
from catalog.models import Category, Product, ProductVariant
from orders.models import Order
from orders.services import change_status, place_order
from orders.tasks import send_order_placed_task, send_status_changed_task

User = get_user_model()

CUSTOMER = {
    "full_name": "Иванова Анна",
    "phone": "+79130000000",
    "email": "anna@example.com",
    "delivery_method": Order.Delivery.PICKUP,
}


class CeleryEmailTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        category = Category.objects.create(name="Книги", slug="books")
        cls.book = Product.objects.create(
            category=category,
            name="Чистый код",
            slug="clean-code",
            sku="BK-1",
            price=Decimal("1000"),
            stock=0,
        )
        cls.variant = ProductVariant.objects.create(
            product=cls.book, name="Стандарт", sku="BK-1", price=Decimal("1000"), stock=5
        )
        cls.user = User.objects.create_user("buyer", password="pass12345")
        cls.manager = User.objects.create_user("manager", password="pass12345")

    def setUp(self):
        self.cart = Cart.objects.create(user=self.user)

    def order(self):
        add_to_cart(self.cart, self.variant, 1)
        return place_order(user=self.user, cart=self.cart, **CUSTOMER)

    def test_tasks_are_configured_for_retries(self):
        for task in (send_order_placed_task, send_status_changed_task):
            with self.subTest(task=task.name):
                self.assertEqual(task.autoretry_for, (OSError,))
                self.assertTrue(task.retry_backoff)
                self.assertGreater(task.max_retries, 0)

    def test_order_email_is_sent_by_task(self):
        with self.captureOnCommitCallbacks(execute=True):
            order = self.order()
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(f"№{order.pk}", mail.outbox[0].subject)
        self.assertEqual(mail.outbox[0].to, ["anna@example.com"])

    def test_status_change_email_is_sent_by_task(self):
        with self.captureOnCommitCallbacks(execute=True):
            order = self.order()
        mail.outbox.clear()
        with self.captureOnCommitCallbacks(execute=True):
            change_status(order, Order.Status.CONFIRMED, by=self.manager)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("подтверждён", mail.outbox[0].subject.lower())

    def test_no_email_when_transaction_rolls_back(self):
        """Негативный сценарий: откат транзакции — задача в очередь не попадает."""
        add_to_cart(self.cart, self.variant, 1)
        with self.assertRaises(RuntimeError), transaction.atomic():
            place_order(user=self.user, cart=self.cart, **CUSTOMER)
            raise RuntimeError("откат транзакции")
        self.assertEqual(mail.outbox, [])
        self.assertFalse(Order.objects.exists())

    def test_task_for_missing_order_fails(self):
        """Негативный сценарий: заказа нет — задача падает, а не молча «успешно» завершается."""
        result = send_order_placed_task.apply(args=[999999])
        self.assertTrue(result.failed())
        self.assertIsInstance(result.result, Order.DoesNotExist)

    def test_smtp_failure_does_not_break_checkout(self):
        """Негативный сценарий: SMTP недоступен — заказ всё равно сохранён."""
        with patch("orders.notifications.send_mail", side_effect=OSError("smtp down")):
            with self.captureOnCommitCallbacks(execute=True):
                order = self.order()
        self.assertTrue(Order.objects.filter(pk=order.pk).exists())
        self.assertEqual(mail.outbox, [])

    def test_broker_outage_does_not_break_checkout(self):
        """Негативный сценарий: Redis недоступен — заказ всё равно оформлен, ошибка в логе."""
        add_to_cart(self.cart, self.variant, 1)
        with patch.object(send_order_placed_task, "delay", side_effect=OSError("broker down")):
            with self.assertLogs("orders.tasks", level="ERROR"):
                with self.captureOnCommitCallbacks(execute=True):
                    order = place_order(user=self.user, cart=self.cart, **CUSTOMER)
        self.assertTrue(Order.objects.filter(pk=order.pk).exists())
