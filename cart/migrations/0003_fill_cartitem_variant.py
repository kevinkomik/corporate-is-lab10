from django.db import migrations


def fill_variants(apps, schema_editor):
    """Переводим строки корзин с товара на его вариант."""
    CartItem = apps.get_model("cart", "CartItem")
    ProductVariant = apps.get_model("catalog", "ProductVariant")
    for item in CartItem.objects.filter(variant__isnull=True).iterator():
        variant = (
            ProductVariant.objects.filter(product_id=item.product_id).order_by("pk").first()
        )
        if variant is None:
            item.delete()  # товар без вариантов — строку хранить не на чем
            continue
        item.variant_id = variant.pk
        item.save(update_fields=["variant"])


class Migration(migrations.Migration):
    dependencies = [
        ("cart", "0002_cartitem_variant"),
        ("catalog", "0004_default_variants"),
    ]

    operations = [
        migrations.RunPython(fill_variants, migrations.RunPython.noop),
    ]
