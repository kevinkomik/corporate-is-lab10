import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Suspense, lazy } from 'react'
import { useParams } from 'react-router'
import { productQuery } from '../api/queries'
import { meQuery } from '../auth/session'
import AddToCartButton from '../components/AddToCartButton'
import Breadcrumbs from '../components/Breadcrumbs'
import Reviews from '../components/Reviews'
import { formatPrice } from '../lib/format'

// Форма отзыва тянет Zod и React Hook Form: грузим её отдельным файлом,
// чтобы они не попадали в основной (каталог и карточка товара)
const ReviewForm = lazy(() => import('../components/ReviewForm'))

export default function ProductPage() {
  const { slug } = useParams() as { slug: string }
  const { data: product } = useSuspenseQuery(productQuery(slug))
  const { data: me } = useQuery(meQuery())

  return (
    <article className="details">
      <Breadcrumbs category={product.category} />
      <h1>{product.name}</h1>
      <img className="product-image" src={product.image ?? '/no-image.svg'} alt={product.name} />
      <p className="muted">Артикул {product.sku}</p>
      <p className="price">
        {formatPrice(product.price)}
        {product.old_price && <s className="old-price">{formatPrice(product.old_price)}</s>}
      </p>
      <p className={product.in_stock ? 'muted' : 'error'}>
        {product.in_stock ? `В наличии: ${product.stock} шт.` : 'Нет в наличии'}
      </p>

      <div className="variants">
        {product.variants.map((variant) => (
          <div key={variant.id} className="variant-row">
            <span className="name">{variant.name}</span>
            <span>{formatPrice(variant.price)}</span>
            <span className="muted">{variant.in_stock ? `${variant.stock} шт.` : 'нет'}</span>
            {variant.is_active && <AddToCartButton product={product} variant={variant} />}
          </div>
        ))}
      </div>

      <p>{product.description}</p>
      <h2>Отзывы ({product.reviews_count})</h2>
      <Reviews slug={slug} />
      {me && (
        <Suspense fallback={<p className="muted">Форма отзыва загружается…</p>}>
          <ReviewForm slug={slug} />
        </Suspense>
      )}
    </article>
  )
}
