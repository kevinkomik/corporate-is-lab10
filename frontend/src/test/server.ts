import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { categories, makeCart, makePage, makeProduct } from './fixtures'

export const handlers = [
  http.get('*/api/catalog/categories/', () => HttpResponse.json(categories)),
  http.get('*/api/catalog/products/', () =>
    HttpResponse.json(
      makePage([
        makeProduct(),
        makeProduct({ id: 2, name: 'Книга «Канбан»', slug: 'bk-007', price: '1190.00' }),
      ]),
    ),
  ),
  // Гость: без токенов /api/auth/me/ отвечает 401, корзина на сервере пустая
  http.get('*/api/auth/me/', () =>
    HttpResponse.json({ detail: 'Учётные данные не были предоставлены.' }, { status: 401 }),
  ),
  http.get('*/api/cart/', () => HttpResponse.json(makeCart())),
]

export const server = setupServer(...handlers)
