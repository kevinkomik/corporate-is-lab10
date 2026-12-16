import type { OrderStatus } from '../api/client'

// Record<OrderStatus, string>: если в модели появится новый статус и типы перегенерируют,
// TypeScript потребует добавить для него подпись
export const statusLabels: Record<OrderStatus, string> = {
  new: 'Новый',
  confirmed: 'Подтверждён',
  shipped: 'Передан в доставку',
  delivered: 'Доставлен',
  cancelled: 'Отменён',
}

export const transitionLabels: Record<OrderStatus, string> = {
  new: 'Вернуть в новые',
  confirmed: 'Подтвердить',
  shipped: 'Передать в доставку',
  delivered: 'Отметить доставленным',
  cancelled: 'Отменить',
}
