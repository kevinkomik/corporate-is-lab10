import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, toApiError, type CartItem } from '../api/client'
import { meQuery } from '../auth/session'
import { guestCart, useGuestCart, type AddableItem } from './guestCart'
import { useSetQuantity } from './useSetQuantity'

export const cartQuery = () =>
  queryOptions({
    queryKey: ['cart'],
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/cart/')
      if (error) throw toApiError(response, error)
      return data
    },
  })

export type CartState = {
  items: CartItem[]
  count: number
  total: string
  isGuest: boolean
  add: (item: AddableItem, quantity?: number) => void
  setQuantity: (variantId: number, quantity: number) => void
  error: Error | null
}

/** Одинаковый интерфейс для гостевой корзины (localStorage) и серверной. */
export function useCart(): CartState {
  const queryClient = useQueryClient()
  const { data: me } = useQuery(meQuery())
  const isGuest = !me
  const guestItems = useGuestCart()
  const server = useQuery({ ...cartQuery(), enabled: !isGuest })

  const addMutation = useMutation({
    mutationFn: async ({ item, quantity }: { item: AddableItem; quantity: number }) => {
      const { data, error, response } = await api.POST('/api/cart/items/', {
        body: { variant: item.variantId, quantity },
      })
      if (error) throw toApiError(response, error)
      return data
    },
    onSuccess: (cart) => queryClient.setQueryData(cartQuery().queryKey, cart),
  })

  const quantityMutation = useSetQuantity()

  if (isGuest) {
    return {
      items: guestItems,
      count: guestItems.reduce((sum, item) => sum + item.quantity, 0),
      total: guestItems.reduce((sum, item) => sum + Number(item.total), 0).toFixed(2),
      isGuest,
      add: (item, quantity = 1) => guestCart.add(item, quantity),
      setQuantity: (variantId, quantity) => guestCart.setQuantity(variantId, quantity),
      error: null,
    }
  }

  return {
    items: server.data?.items ?? [],
    count: server.data?.count ?? 0,
    total: server.data?.total ?? '0',
    isGuest,
    add: (item, quantity = 1) => addMutation.mutate({ item, quantity }),
    setQuantity: (variantId, quantity) => quantityMutation.mutate({ variantId, quantity }),
    error: addMutation.error ?? quantityMutation.error,
  }
}
