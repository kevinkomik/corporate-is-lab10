import { Link, useSearchParams } from 'react-router'

export default function Pagination({
  count,
  basePath = '/',
  pageSize = 20,
}: {
  count: number
  basePath?: string
  pageSize?: number
}) {
  const [searchParams] = useSearchParams()
  const page = Number(searchParams.get('page') ?? '1')
  const pages = Math.ceil(count / pageSize)
  if (pages <= 1) return null

  function hrefFor(target: number) {
    const next = new URLSearchParams(searchParams)
    if (target === 1) next.delete('page')
    else next.set('page', String(target))
    const search = next.toString()
    return search ? `${basePath}?${search}` : basePath
  }

  return (
    <nav className="pagination" aria-label="Страницы">
      {Array.from({ length: pages }, (_, index) => index + 1).map((target) => (
        <Link
          key={target}
          to={hrefFor(target)}
          className={target === page ? 'active' : undefined}
          aria-current={target === page ? 'page' : undefined}
        >
          {target}
        </Link>
      ))}
    </nav>
  )
}
