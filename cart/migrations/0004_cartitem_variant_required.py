import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    """Строка корзины ссылается на вариант, а не на товар."""

    dependencies = [
        ("cart", "0003_fill_cartitem_variant"),
        ("catalog", "0004_default_variants"),
    ]

    operations = [
        migrations.RemoveConstraint(model_name="cartitem", name="one_line_per_product"),
        migrations.AlterField(
            model_name="cartitem",
            name="variant",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="+",
                to="catalog.productvariant",
                verbose_name="Вариант",
            ),
        ),
        migrations.RemoveField(model_name="cartitem", name="product"),
        migrations.AddConstraint(
            model_name="cartitem",
            constraint=models.UniqueConstraint(
                fields=("cart", "variant"), name="one_line_per_variant"
            ),
        ),
    ]
