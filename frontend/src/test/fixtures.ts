import type { Cart, CartItem, Category, Order, Product, ProductPage, ProductVariant } from '../api/client'

export const categories: Category[] = [
  { id: 1, name: 'Книги', slug: 'books', parent: null },
  { id: 2, name: 'Программирование', slug: 'programming', parent: 'books' },
  { id: 3, name: 'Электроника', slug: 'electronics', parent: null },
]

export function makeVariant(overrides: Partial<ProductVariant> = {}): ProductVariant {
  return {
    id: 11,
    name: 'Стандарт',
    sku: 'BK-001',
    price: '1290.00',
    stock: 30,
    in_stock: true,
    is_active: true,
    ...overrides,
  }
}

export function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 1,
    name: 'Книга «Чистый код»',
    slug: 'bk-001',
    sku: 'BK-001',
    category: categories[1],
    description: 'Классика',
    price: '1290.00',
    old_price: null,
    discount_percent: 0,
    stock: 30,
    in_stock: true,
    image: null,
    variants: [makeVariant()],
    rating: null,
    reviews_count: 0,
    ...overrides,
  }
}

export function makePage(results: Product[]): ProductPage {
  return { count: results.length, next: null, previous: null, results }
}

export function makeCartItem(overrides: Partial<CartItem> = {}): CartItem {
  return {
    variant_id: 11,
    product_id: 1,
    name: 'Книга «Чистый код»',
    variant_name: 'Стандарт',
    slug: 'bk-001',
    image: null,
    stock: 30,
    price: '1290.00',
    quantity: 1,
    total: '1290.00',
    ...overrides,
  }
}

export function makeCart(items: CartItem[] = []): Cart {
  return {
    items,
    count: items.reduce((sum, item) => sum + item.quantity, 0),
    total: items.reduce((sum, item) => sum + Number(item.total), 0).toFixed(2),
  }
}

export function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 1,
    status: 'new',
    status_display: 'Новый',
    full_name: 'Анна Смирнова',
    phone: '+79131234567',
    email: 'anna@example.com',
    delivery_method: 'pickup',
    address: '',
    comment: '',
    promo_code: null,
    subtotal: '1290.00',
    discount: '0.00',
    delivery_cost: '0.00',
    total: '1290.00',
    items: [],
    history: [],
    created_at: '2026-12-16T10:00:00+07:00',
    allowed_transitions: [],
    can_cancel: true,
    ...overrides,
  }
}

export function makeOrderPage(results: Order[]) {
  return { count: results.length, next: null, previous: null, results }
}
