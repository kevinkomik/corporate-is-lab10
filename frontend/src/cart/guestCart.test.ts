import { beforeEach, expect, test } from 'vitest'
import { guestCart, type AddableItem } from './guestCart'

const item: AddableItem = {
  variantId: 11,
  productId: 1,
  name: 'Книга «Чистый код»',
  variantName: 'Стандарт',
  slug: 'bk-001',
  image: null,
  stock: 5,
  price: '1290.00',
}

beforeEach(() => {
  localStorage.clear()
  guestCart.clear()
})

test('повторное добавление увеличивает количество, но не больше остатка', () => {
  guestCart.add(item, 2)
  guestCart.add(item, 10)

  const [line] = guestCart.items()
  expect(line.quantity).toBe(5)
  expect(line.total).toBe('6450.00')
})

test('количество 0 убирает строку из корзины', () => {
  guestCart.add(item, 1)
  guestCart.setQuantity(item.variantId, 0)

  expect(guestCart.items()).toEqual([])
})

test('разные варианты одного товара — разные строки', () => {
  guestCart.add(item, 1)
  guestCart.add({ ...item, variantId: 12, variantName: 'Подарочное издание' }, 1)

  expect(guestCart.items().map((line) => line.variant_id)).toEqual([11, 12])
})
