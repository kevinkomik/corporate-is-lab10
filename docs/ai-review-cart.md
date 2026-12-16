# Часть 8. Ревью кода ассистента: хук корзины

Ассистента попросили «хук для обновления количества в корзине с оптимистичным обновлением». Он выдал:

```ts
import { useMutation, useQueryClient } from '@tanstack/react-query'

export function useSetQuantity() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, quantity }: { id: number; quantity: number }) =>
      fetch(`/api/cart/items/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.token}` },
        body: JSON.stringify({ quantity }),
      }).then((r) => r.json()),
    onMutate: ({ id, quantity }) => {
      const cart: any = queryClient.getQueryData(['cart'])
      cart.items.find((item: any) => item.product_id === id).quantity = quantity
      queryClient.setQueryData(['cart'], cart)
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['cart'])
    },
  })
}
```

## 11 проблем

| № | Проблема | Чем обернётся в нашем проекте |
|---|---|---|
| 1 | Адрес без слеша в конце: `/api/cart/items/${id}` | Django на `PATCH /api/cart/items/5` отвечает 500: `APPEND_SLASH` перенаправляет, а POST/PATCH нельзя перенаправить с сохранением тела. |
| 2 | `fetch` мимо клиента `api` | Нет обновления токена, ответ не типизирован, `r.ok` не проверяется: ответ 400 «Товар снят с продажи» превратится в «успех» с телом ошибки в кэше. |
| 3 | `localStorage.token` | Такого ключа у нас нет (`shop-access`), и ручная подстановка токена дублирует middleware — при истечении access запрос не обновится. |
| 4 | Нет `cancelQueries` перед записью в кэш | Идущий запрос корзины завершится позже и перезапишет оптимистичное значение старым. |
| 5 | Объект кэша изменён на месте (`item.quantity = quantity`) | TanStack Query сравнивает данные по ссылке: компоненты не перерисуются, а сохранённые «старые» данные для отката окажутся уже испорченными. |
| 6 | Нет `onError` с откатом и не возвращается контекст | При ошибке на экране останется неверное количество до следующего перезапроса. |
| 7 | `find(...)` без проверки результата | Если позиции в кэше нет, `onMutate` падает с `TypeError`, и мутация вообще не уходит на сервер. |
| 8 | Количество 0 не удаляет строку из кэша | Сервер строку удалит, а интерфейс покажет «0 шт.» до перезапроса. |
| 9 | `invalidateQueries(['cart'])` | Синтаксис TanStack Query v4. В v5 параметры передаются объектом: `invalidateQueries({ queryKey: ['cart'] })`. |
| 10 | Перезапрос только в `onSuccess` | После ошибки кэш не сверяется с сервером. Нужен `onSettled`. |
| 11 | `any` дважды | Компилятор перестаёт проверять структуру корзины: переименование поля в API пройдёт незамеченным. |

Дополнительно: ключ `['cart']` берётся строкой, а не из `cartQuery()` — при изменении ключа в одном
месте хук перестанет попадать в тот же кэш.

## Исправленная версия

`frontend/src/cart/useSetQuantity.ts` (используется в `useCart`):

```ts
export function useSetQuantity() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ variantId, quantity }: { variantId: number; quantity: number }) => {
      const { data, error, response } = await api.PATCH('/api/cart/items/{variant_id}/', {
        params: { path: { variant_id: variantId } },
        body: { quantity },
      })
      if (error) throw toApiError(response, error)
      return data
    },
    onMutate: async ({ variantId, quantity }) => {
      await queryClient.cancelQueries({ queryKey: cartQuery().queryKey })
      const previous = queryClient.getQueryData<Cart>(cartQuery().queryKey)
      if (previous) {
        queryClient.setQueryData<Cart>(cartQuery().queryKey, {
          ...previous,
          items: previous.items
            .map((item) => (item.variant_id === variantId ? { ...item, quantity } : item))
            .filter((item) => item.quantity > 0),
        })
      }
      return { previous }
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(cartQuery().queryKey, context.previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: cartQuery().queryKey }),
  })
}
```

Отличия: путь и тело проверены типами схемы, ошибки DRF разбираются `toApiError`, токен подставляет
middleware клиента, оптимистичное значение создаётся новым объектом и не портит данные для отката,
а `onSettled` сверяет кэш с сервером и после успеха, и после ошибки.

> Позиция корзины у нас адресуется вариантом товара (`variant_id`), а не товаром: доработка №3
> контрольной точки №1 сделала варианты продаваемой единицей.
