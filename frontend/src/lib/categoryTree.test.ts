import { expect, test } from 'vitest'
import { categories } from '../test/fixtures'
import { buildCategoryTree, categoryChain } from './categoryTree'

test('дочерние категории вкладываются в родительские', () => {
  const tree = buildCategoryTree(categories)
  expect(tree.map((node) => node.slug)).toEqual(['books', 'electronics'])
  expect(tree[0].children.map((node) => node.slug)).toEqual(['programming'])
})

test('цепочка родителей строится от корня к категории', () => {
  expect(categoryChain(categories, 'programming').map((node) => node.slug)).toEqual([
    'books',
    'programming',
  ])
  expect(categoryChain(categories, 'electronics').map((node) => node.slug)).toEqual(['electronics'])
})

test('неизвестная категория даёт пустую цепочку', () => {
  expect(categoryChain(categories, 'nope')).toEqual([])
})
