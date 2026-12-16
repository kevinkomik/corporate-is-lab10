import { http, HttpResponse } from 'msw'
import { beforeEach, expect, test } from 'vitest'
import { guestCart } from '../cart/guestCart'
import { queryClient } from '../queryClient'
import { makeProduct } from '../test/fixtures'
import { server } from '../test/server'
import { login, requireUser } from './session'

beforeEach(() => {
  localStorage.clear()
  guestCart.clear()
  queryClient.clear()
})

test('requireUser отправляет гостя на вход с адресом возврата', async () => {
  const error = await requireUser(new Request('http://localhost/checkout?step=1')).catch((e) => e)
  expect(error).toBeInstanceOf(Response)
  expect(error.headers.get('Location')).toBe('/login?next=%2Fcheckout%3Fstep%3D1')
})

test('при входе гостевая корзина переносится на сервер', async () => {
  let merged: unknown = null
  server.use(
    http.post('*/api/auth/token/', () => HttpResponse.json({ access: 'a', refresh: 'r' })),
    http.post('*/api/cart/merge/', async ({ request }) => {
      merged = await request.json()
      return HttpResponse.json({ items: [], count: 0, total: '0.00' })
    }),
    http.get('*/api/auth/me/', () =>
      HttpResponse.json({
        id: 1,
        username: 'buyer',
        email: '',
        first_name: '',
        last_name: '',
        is_manager: false,
      }),
    ),
  )
  const product = makeProduct({ id: 7, variants: [] })
  const variant = product.variants[0] ?? {
    id: 11,
    name: 'Стандарт',
    sku: 'BK-1',
    price: '1290.00',
    stock: 5,
    in_stock: true,
    is_active: true,
  }
  guestCart.add({
    variantId: variant.id,
    productId: product.id,
    name: product.name,
    variantName: variant.name,
    slug: product.slug,
    image: null,
    stock: 5,
    price: product.price,
  })
  guestCart.add({
    variantId: variant.id,
    productId: product.id,
    name: product.name,
    variantName: variant.name,
    slug: product.slug,
    image: null,
    stock: 5,
    price: product.price,
  })

  await login('buyer', 'secret')

  expect(merged).toEqual({ items: [{ variant: variant.id, quantity: 2 }] })
  expect(guestCart.items()).toEqual([])
})

test('неверный пароль — понятное сообщение', async () => {
  server.use(
    http.post('*/api/auth/token/', () =>
      HttpResponse.json(
        { detail: 'No active account found with the given credentials' },
        { status: 401 },
      ),
    ),
  )
  await expect(login('buyer', 'wrong')).rejects.toThrow('Неверное имя пользователя или пароль')
})
