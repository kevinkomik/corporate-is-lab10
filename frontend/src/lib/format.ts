const priceFormat = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0,
})

const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })

// DRF отдаёт Decimal строкой ("1390.00"): число нужно только для показа, считает деньги сервер
export function formatPrice(value: string): string {
  return priceFormat.format(Number(value))
}

export function formatDate(value: string): string {
  return dateFormat.format(new Date(value))
}
