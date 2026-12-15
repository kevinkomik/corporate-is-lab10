import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { orderingOptions } from '../lib/catalogParams'

const INPUT_DELAY = 300

/**
 * Текстовое поле фильтра: значение живёт в состоянии компонента, а в адрес
 * попадает через задержку после последнего нажатия клавиши. Таймер стоит
 * в обработчике, а не в эффекте: эффект зависит от searchParams и зациклился бы.
 */
function useDebouncedParam(name: string) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [value, setValue] = useState(() => searchParams.get(name) ?? '')
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  function commit(next: string) {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev)
        if (next) params.set(name, next)
        else params.delete(name)
        params.delete('page')
        return params
      },
      // набор текста не засоряет историю браузера: одна запись на всё поле
      { replace: true },
    )
  }

  function handleChange(next: string) {
    setValue(next)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => commit(next.trim()), INPUT_DELAY)
  }

  return [value, handleChange] as const
}

export default function Filters() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [query, setQuery] = useDebouncedParam('q')
  const [priceMin, setPriceMin] = useDebouncedParam('price_min')
  const [priceMax, setPriceMax] = useDebouncedParam('price_max')

  function update(name: string, value: string) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (value) next.set(name, value)
      else next.delete(name)
      next.delete('page')
      return next
    })
  }

  return (
    <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
      <label>
        Поиск
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <label>
        Цена от
        <input
          type="number"
          min={0}
          value={priceMin}
          onChange={(e) => setPriceMin(e.target.value)}
        />
      </label>
      <label>
        до
        <input
          type="number"
          min={0}
          value={priceMax}
          onChange={(e) => setPriceMax(e.target.value)}
        />
      </label>
      <label className="inline">
        <input
          type="checkbox"
          checked={searchParams.get('in_stock') === 'true'}
          onChange={(e) => update('in_stock', e.target.checked ? 'true' : '')}
        />
        В наличии
      </label>
      <label className="inline">
        <input
          type="checkbox"
          checked={searchParams.get('on_sale') === 'true'}
          onChange={(e) => update('on_sale', e.target.checked ? 'true' : '')}
        />
        Со скидкой
      </label>
      <label>
        Сортировка
        <select
          value={searchParams.get('ordering') ?? ''}
          onChange={(e) => update('ordering', e.target.value)}
        >
          {orderingOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </form>
  )
}
