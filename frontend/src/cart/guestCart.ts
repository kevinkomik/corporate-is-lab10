import { useSyncExternalStore } from 'react'
import type { CartItem, Product, ProductVariant } from '../api/client'

// Корзина гостя живёт в localStorage. Цены здесь — снимок на момент добавления:
// после входа корзина переносится на сервер (POST /api/cart/merge/), и считает уже он
const KEY = 'shop-guest-cart'
const listeners = new Set<() => void>()
let cache: CartItem[] | null = null

/** То, что можно положить в корзину: товар вместе с выбранным вариантом. */
export type AddableItem = {
  variantId: number
  productId: number
  name: string
  variantName: string
  slug: string
  image: string | null
  stock: number
  price: string
}

export function variantToAddable(product: Product, variant: ProductVariant): AddableItem {
  return {
    variantId: variant.id,
    productId: product.id,
    name: product.name,
    variantName: variant.name,
    slug: product.slug,
    image: product.image ?? null,
    stock: variant.stock ?? 0,
    price: variant.price,
  }
}

/** Вариант по умолчанию — для карточки каталога, где выбор ещё не сделан. */
export function defaultAddable(product: Product): AddableItem | null {
  const variant = product.variants.find((item) => item.is_active) ?? product.variants[0]
  return variant ? variantToAddable(product, variant) : null
}

function read(): CartItem[] {
  if (cache === null) {
    try {
      cache = JSON.parse(localStorage.getItem(KEY) ?? '[]') as CartItem[]
    } catch {
      cache = []
    }
  }
  return cache
}

function write(items: CartItem[]) {
  cache = items
  localStorage.setItem(KEY, JSON.stringify(items))
  listeners.forEach((listener) => listener())
}

function line(item: AddableItem, quantity: number): CartItem {
  return {
    variant_id: item.variantId,
    product_id: item.productId,
    name: item.name,
    variant_name: item.variantName,
    slug: item.slug,
    image: item.image,
    stock: item.stock,
    price: item.price,
    quantity,
    total: (Number(item.price) * quantity).toFixed(2),
  }
}

export const guestCart = {
  items: read,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  add(item: AddableItem, quantity = 1) {
    const items = read()
    const current = items.find((row) => row.variant_id === item.variantId)?.quantity ?? 0
    const next = Math.min(current + quantity, item.stock)
    write([...items.filter((row) => row.variant_id !== item.variantId), line(item, next)])
  },
  setQuantity(variantId: number, quantity: number) {
    write(
      read()
        .map((item) =>
          item.variant_id === variantId
            ? line(
                {
                  variantId: item.variant_id,
                  productId: item.product_id,
                  name: item.name,
                  variantName: item.variant_name,
                  slug: item.slug,
                  image: item.image,
                  stock: item.stock,
                  price: item.price,
                },
                Math.min(quantity, item.stock),
              )
            : item,
        )
        .filter((item) => item.quantity > 0),
    )
  },
  clear() {
    write([])
  },
}

export function useGuestCart(): CartItem[] {
  return useSyncExternalStore(guestCart.subscribe, guestCart.items)
}
