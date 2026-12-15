import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    """Позиция заказа всегда ссылается на вариант."""

    dependencies = [
        ("orders", "0003_fill_orderitem_variant"),
        ("catalog", "0004_default_variants"),
    ]

    operations = [
        migrations.AlterField(
            model_name="orderitem",
            name="variant",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="order_items",
                to="catalog.productvariant",
                verbose_name="Вариант",
            ),
        ),
    ]
