from decimal import Decimal

from django.test import TestCase

from catalog.models import Category, Product


class ProductSuggestionTests(TestCase):
    """Поле suggestion в постраничном ответе каталога: подсказка при опечатке."""

    @classmethod
    def setUpTestData(cls):
        category = Category.objects.create(name="Книги", slug="books")
        cls.book = Product.objects.create(
            category=category,
            name="Чистый код",
            slug="clean-code",
            sku="BK-1",
            price=Decimal("1290"),
            stock=10,
        )
        Product.objects.create(
            category=category,
            name="Канбан",
            slug="kanban",
            sku="BK-2",
            price=Decimal("1190"),
            stock=5,
        )

    def test_suggestion_is_null_when_search_found_something(self):
        response = self.client.get("/api/catalog/products/", {"q": "код"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["count"], 1)
        self.assertIsNone(response.json()["suggestion"])

    def test_suggestion_offers_similar_product_on_typo(self):
        response = self.client.get("/api/catalog/products/", {"q": "кодд"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["count"], 0)
        self.assertEqual(response.json()["suggestion"], "Чистый код")

    def test_suggestion_is_null_without_query(self):
        response = self.client.get("/api/catalog/products/")
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()["suggestion"])

    def test_pagination_is_not_broken_by_suggestion(self):
        response = self.client.get("/api/catalog/products/", {"page": 1}).json()
        self.assertEqual(
            sorted(response.keys()), ["count", "next", "previous", "results", "suggestion"]
        )
