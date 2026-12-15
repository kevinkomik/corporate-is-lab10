import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { productsQuery } from '../api/queries'

/**
 * Товары одной категории.
 *
 * Общую стоимость здесь не считаем: `price` приходит строкой ("1390.00"), а деньги
 * по правилам проекта считает сервер. Компонент показывает количество товаров —
 * сумму категории должен отдавать отдельный адрес API.
 */
export default function CategoryProducts({ category }: { category: string }) {
  const { data, isPending, isError } = useQuery(productsQuery({ category }))

  if (isPending) return <p className="muted">Товары загружаются…</p>
  if (isError) return <p className="error">Не удалось загрузить товары</p>
  if (data.results.length === 0) return <p className="muted">В категории пока нет товаров.</p>

  return (
    <section>
      <ul>
        {data.results.map((product) => (
          <li key={product.slug}>
            <Link to={`/products/${product.slug}`}>{product.name}</Link>
          </li>
        ))}
      </ul>
      <p className="muted">Товаров в категории: {data.count}</p>
    </section>
  )
}
