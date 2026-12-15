import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import { renderRoute } from '../test/render'
import { server } from '../test/server'
import CategoryProducts from './CategoryProducts'

test('показывает товары категории и их количество', async () => {
  renderRoute(<CategoryProducts category="programming" />)
  expect(await screen.findByText('Книга «Канбан»')).toBeInTheDocument()
  expect(screen.getByText('Товаров в категории: 2')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Книга «Канбан»' })).toHaveAttribute(
    'href',
    '/products/bk-007',
  )
})

test('передаёт категорию в запрос и кодирует её', async () => {
  let requested = ''
  server.use(
    http.get('*/api/catalog/products/', ({ request }) => {
      requested = new URL(request.url).search
      return HttpResponse.json({ count: 0, next: null, previous: null, results: [] })
    }),
  )
  renderRoute(<CategoryProducts category="книги и журналы" />)
  expect(await screen.findByText('В категории пока нет товаров.')).toBeInTheDocument()
  expect(new URLSearchParams(requested).get('category')).toBe('книги и журналы')
})

test('при ошибке сервера показывает сообщение', async () => {
  server.use(
    http.get('*/api/catalog/products/', () =>
      HttpResponse.json({ detail: 'Сервис недоступен' }, { status: 503 }),
    ),
  )
  renderRoute(<CategoryProducts category="books" />)
  expect(await screen.findByText('Не удалось загрузить товары')).toBeInTheDocument()
})
