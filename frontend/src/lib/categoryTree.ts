import type { Category } from '../api/client'

export type CategoryNode = Category & { children: CategoryNode[] }

export function buildCategoryTree(categories: Category[]): CategoryNode[] {
  const nodes = new Map<string, CategoryNode>(
    categories.map((category) => [category.slug, { ...category, children: [] }]),
  )
  const roots: CategoryNode[] = []
  for (const node of nodes.values()) {
    const parent = node.parent ? nodes.get(node.parent) : undefined
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

/** Цепочка категорий от корня до указанной — для хлебных крошек. */
export function categoryChain(categories: Category[], slug: string): Category[] {
  const bySlug = new Map(categories.map((category) => [category.slug, category]))
  const chain: Category[] = []
  const seen = new Set<string>()
  let current = bySlug.get(slug)
  while (current && !seen.has(current.slug)) {
    seen.add(current.slug)
    chain.unshift(current)
    current = current.parent ? bySlug.get(current.parent) : undefined
  }
  return chain
}
