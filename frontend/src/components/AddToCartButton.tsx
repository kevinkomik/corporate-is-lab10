import type { Product, ProductVariant } from '../api/client'
import { defaultAddable, variantToAddable } from '../cart/guestCart'
import { useCart } from '../cart/useCart'

/** Кнопка «В корзину». Без явного варианта берётся вариант по умолчанию. */
export default function AddToCartButton({
  product,
  variant,
}: {
  product: Product
  variant?: ProductVariant
}) {
  const cart = useCart()
  const addable = variant ? variantToAddable(product, variant) : defaultAddable(product)
  if (!addable) return null

  const inCart = cart.items.find((item) => item.variant_id === addable.variantId)?.quantity ?? 0
  const available = addable.stock - inCart

  return (
    <button type="button" disabled={available <= 0} onClick={() => cart.add(addable)}>
      {inCart > 0 ? `В корзине: ${inCart}` : 'В корзину'}
    </button>
  )
}
