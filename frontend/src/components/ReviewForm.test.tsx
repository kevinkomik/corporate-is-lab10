import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import { server } from '../test/server'
import { renderRoute } from '../test/render'
import ReviewForm from './ReviewForm'

test('отправляет отзыв и очищает форму', async () => {
  let body: unknown = null
  server.use(
    http.post('*/api/catalog/products/:slug/reviews/', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json(
        { id: 1, author: 'buyer', rating: 5, text: 'Отличная книга', created_at: '2026-12-16' },
        { status: 201 },
      )
    }),
  )
  renderRoute(<ReviewForm slug="bk-001" />)

  await userEvent.click(screen.getByRole('radio', { name: '5 из 5' }))
  await userEvent.type(screen.getByLabelText('Отзыв'), 'Отличная книга')
  await userEvent.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  await waitFor(() => expect(body).toEqual({ rating: 5, text: 'Отличная книга' }))
  await waitFor(() => expect(screen.getByLabelText('Отзыв')).toHaveValue(''))
})

test('показывает список ошибок сервера над формой', async () => {
  server.use(
    http.post('*/api/catalog/products/:slug/reviews/', () =>
      HttpResponse.json(['Вы уже оставили отзыв на этот товар.'], { status: 400 }),
    ),
  )
  renderRoute(<ReviewForm slug="bk-001" />)

  await userEvent.click(screen.getByRole('radio', { name: '4 из 5' }))
  await userEvent.type(screen.getByLabelText('Отзыв'), 'Хорошая книга')
  await userEvent.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Вы уже оставили отзыв на этот товар.',
  )
})

test('без оценки форма не отправляется', async () => {
  renderRoute(<ReviewForm slug="bk-001" />)

  await userEvent.type(screen.getByLabelText('Отзыв'), 'Хорошая книга')
  await userEvent.click(screen.getByRole('button', { name: 'Отправить отзыв' }))

  expect(await screen.findByText('Поставьте оценку')).toBeInTheDocument()
})
