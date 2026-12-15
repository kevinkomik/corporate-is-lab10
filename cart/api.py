from django.core.exceptions import ValidationError as DjangoValidationError
from django.shortcuts import get_object_or_404
from django.urls import path
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from catalog.models import ProductVariant

from .services import add_to_cart, get_cart, set_quantity


class CartItemSerializer(serializers.Serializer):
    variant_id = serializers.IntegerField(source="variant.pk")
    product_id = serializers.IntegerField(source="variant.product.pk")
    name = serializers.CharField(source="variant.product.name")
    variant_name = serializers.CharField(source="variant.name")
    price = serializers.DecimalField(source="variant.price", max_digits=10, decimal_places=2)
    quantity = serializers.IntegerField()
    total = serializers.DecimalField(max_digits=12, decimal_places=2)


class CartSerializer(serializers.Serializer):
    items = CartItemSerializer(many=True)
    count = serializers.IntegerField()
    total = serializers.DecimalField(max_digits=12, decimal_places=2)


class AddItemSerializer(serializers.Serializer):
    variant = serializers.PrimaryKeyRelatedField(
        queryset=ProductVariant.objects.filter(is_active=True)
    )
    quantity = serializers.IntegerField(min_value=1, default=1)


class QuantitySerializer(serializers.Serializer):
    quantity = serializers.IntegerField(min_value=0)


def cart_response(cart):
    cart = type(cart).objects.prefetch_related("items__variant__product").get(pk=cart.pk)
    return Response(CartSerializer(cart).data)


class CartView(APIView):
    def get(self, request):
        return cart_response(get_cart(request, create=True))


class CartItemsView(APIView):
    def post(self, request):
        serializer = AddItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cart = get_cart(request, create=True)
        add_to_cart(
            cart, serializer.validated_data["variant"], serializer.validated_data["quantity"]
        )
        return cart_response(cart)


class CartItemDetailView(APIView):
    def patch(self, request, variant_id):
        serializer = QuantitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cart = get_cart(request, create=True)
        variant = get_object_or_404(ProductVariant, pk=variant_id)
        try:
            set_quantity(cart, variant, serializer.validated_data["quantity"])
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.messages) from error
        return cart_response(cart)

    def delete(self, request, variant_id):
        cart = get_cart(request, create=True)
        cart.items.filter(variant_id=variant_id).delete()
        return cart_response(cart)


urlpatterns = [
    path("cart/", CartView.as_view(), name="api-cart"),
    path("cart/items/", CartItemsView.as_view(), name="api-cart-items"),
    path("cart/items/<int:variant_id>/", CartItemDetailView.as_view(), name="api-cart-item"),
]
