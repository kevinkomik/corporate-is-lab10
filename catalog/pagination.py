from rest_framework.pagination import PageNumberPagination

from .models import Product


class ProductPagination(PageNumberPagination):
    """Страница товаров плюс подсказка «возможно, вы искали».

    Поле добавляется к обычному постраничному ответу, поэтому разметка страницы
    не меняется: count, next, previous, results и suggestion.
    """

    page_size = 20

    def get_paginated_response(self, data):
        response = super().get_paginated_response(data)
        response.data["suggestion"] = None if data else self.suggestion()
        return response

    def suggestion(self):
        query = self.request.query_params.get("q", "").strip()
        if not query:
            return None
        similar = Product.objects.active().similar_to(query).first()
        return similar.name if similar else None

    def get_paginated_response_schema(self, schema):
        return {
            "type": "object",
            "required": ["count", "results"],
            "properties": {
                "count": {"type": "integer", "example": 123},
                "next": {
                    "type": "string",
                    "nullable": True,
                    "format": "uri",
                    "example": "http://api.example.org/accounts/?page=4",
                },
                "previous": {
                    "type": "string",
                    "nullable": True,
                    "format": "uri",
                    "example": "http://api.example.org/accounts/?page=2",
                },
                "results": schema,
                "suggestion": {
                    "type": "string",
                    "nullable": True,
                    "description": (
                        "Название похожего товара, если по запросу ничего не нашлось. "
                        "Иначе null."
                    ),
                },
            },
        }
