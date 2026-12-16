import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, toApiError, type Cart } from '../api/client'
import { cartQuery } from './useCart'

/**
 * Изменение количества позиции корзины на сервере с оптимистичным обновлением.
 *
 * Разбор ошибок версии, написанной ассистентом, — в docs/ai-review-cart.md.
 */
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
      // без отмены идущий запрос корзины перезапишет оптимистичное значение старым
      await queryClient.cancelQueries({ queryKey: cartQuery().queryKey })
      const previous = queryClient.getQueryData<Cart>(cartQuery().queryKey)
      if (previous) {
        // создаём новый объект: TanStack Query сравнивает данные по ссылке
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
    // перезапрос и после ошибки: сервер мог ограничить количество остатком
    onSettled: () => queryClient.invalidateQueries({ queryKey: cartQuery().queryKey }),
  })
}
