from django.db import migrations


def create_default_variants(apps, schema_editor):
    """У каждого товара появляется вариант «Стандарт» с его ценой и остатком.

    Так у всех товаров, созданных до этой доработки, есть вариант, на который
    можно перевести позиции корзин и заказов.
    """
    Product = apps.get_model("catalog", "Product")
    ProductVariant = apps.get_model("catalog", "ProductVariant")
    for product in Product.objects.all().iterator():
        ProductVariant.objects.get_or_create(
            product_id=product.pk,
            name="Стандарт",
            defaults={
                "sku": product.sku,
                "price": product.price,
                "stock": product.stock,
                "is_active": True,
            },
        )


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0003_productvariant"),
    ]

    operations = [
        migrations.RunPython(create_default_variants, migrations.RunPython.noop),
    ]
