from django.db import migrations


def fill_variants(apps, schema_editor):
    """Переводим позиции заказов на вариант и записываем снимок его названия."""
    OrderItem = apps.get_model("orders", "OrderItem")
    Product = apps.get_model("catalog", "Product")
    ProductVariant = apps.get_model("catalog", "ProductVariant")
    for item in OrderItem.objects.filter(variant__isnull=True).iterator():
        variant = (
            ProductVariant.objects.filter(product_id=item.product_id).order_by("pk").first()
        )
        if variant is None:
            # Товар без вариантов (теоретически невозможно после catalog.0004)
            product = Product.objects.get(pk=item.product_id)
            variant = ProductVariant.objects.create(
                product_id=product.pk,
                name="Стандарт",
                sku=f"{product.sku}-V",
                price=item.price,
                stock=0,
                is_active=True,
            )
        item.variant_id = variant.pk
        item.variant_name = variant.name
        item.save(update_fields=["variant", "variant_name"])


class Migration(migrations.Migration):
    dependencies = [
        ("orders", "0002_orderitem_variant_orderitem_variant_name"),
        ("catalog", "0004_default_variants"),
    ]

    operations = [
        migrations.RunPython(fill_variants, migrations.RunPython.noop),
    ]
