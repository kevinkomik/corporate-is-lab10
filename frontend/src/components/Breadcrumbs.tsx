import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import type { Category } from '../api/client'
import { categoriesQuery } from '../api/queries'
import { categoryChain } from '../lib/categoryTree'

/** Хлебные крошки по цепочке родителей категории. Список категорий уже в кэше меню. */
export default function Breadcrumbs({ category }: { category: Category }) {
  const { data } = useQuery(categoriesQuery())
  if (!data) return null

  const chain = categoryChain(data, category.slug)
  if (chain.length === 0) return null

  return (
    <nav aria-label="Хлебные крошки">
      <ol className="breadcrumbs">
        <li>
          <Link to="/">Каталог</Link>
        </li>
        {chain.map((node) => (
          <li key={node.slug}>
            {node.slug === category.slug ? (
              <span aria-current="page">{node.name}</span>
            ) : (
              <Link to={`/?category=${encodeURIComponent(node.slug)}`}>{node.name}</Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
