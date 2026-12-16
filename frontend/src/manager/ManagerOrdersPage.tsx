import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api, toApiError, type Order, type OrderStatus } from '../api/client'
import { ordersQuery } from '../api/orders'
import Pagination from '../components/Pagination'
import { formatDate, formatPrice } from '../lib/format'
import { statusLabels, transitionLabels } from '../lib/statuses'
import ConfirmDialog from './ConfirmDialog'

const statuses = Object.keys(statusLabels) as OrderStatus[]

function isStatus(value: string | null): value is OrderStatus {
  return value !== null && (statuses as string[]).includes(value)
}

function OrderRow({
  order,
  onAction,
}: {
  order: Order
  onAction: (status: OrderStatus, button: HTMLButtonElement) => void
}) {
  return (
    <tr>
      <td>
        <Link to={`/orders/${order.id}`}>№{order.id}</Link>
      </td>
      <td>{formatDate(order.created_at)}</td>
      <td>{order.full_name}</td>
      <td>{formatPrice(order.total)}</td>
      <td>{order.status_display}</td>
      <td className="actions">
        {/* Кнопки строятся по allowed_transitions: автомат статусов не дублируется на клиенте */}
        {order.allowed_transitions.map((status) => (
          <button
            key={status}
            type="button"
            className={status === 'cancelled' ? 'secondary' : undefined}
            onClick={(event) => onAction(status, event.currentTarget)}
          >
            {transitionLabels[status]}
          </button>
        ))}
      </td>
    </tr>
  )
}

export default function ManagerOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const statusParam = searchParams.get('status')
  const status = isStatus(statusParam) ? statusParam : undefined
  const page = Math.max(1, Number(searchParams.get('page')) || 1)
  const { data, isPending, isError, error, isPlaceholderData } = useQuery(
    ordersQuery({ status, page }),
  )

  const [pending, setPending] = useState<{ id: number; status: OrderStatus } | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)

  const change = useMutation({
    mutationFn: async ({
      id,
      status: next,
      comment,
    }: {
      id: number
      status: OrderStatus
      comment: string
    }) => {
      const { data, error, response } = await api.POST('/api/orders/{id}/status/', {
        params: { path: { id } },
        body: { status: next, comment },
      })
      if (error) throw toApiError(response, error)
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['orders'] }),
  })

  function openAction(id: number, status: OrderStatus, button: HTMLButtonElement) {
    triggerRef.current = button
    setPending({ id, status })
  }

  return (
    <section className="details">
      <h1>Заказы магазина</h1>
      <label>
        Статус{' '}
        <select
          value={status ?? ''}
          onChange={(event) =>
            setSearchParams(event.target.value ? { status: event.target.value } : {})
          }
        >
          <option value="">Все</option>
          {statuses.map((value) => (
            <option key={value} value={value}>
              {statusLabels[value]}
            </option>
          ))}
        </select>
      </label>
      {change.error && (
        <p className="error" role="alert">
          {change.error.message}
        </p>
      )}
      {isPending ? (
        <p className="muted">Загрузка…</p>
      ) : isError ? (
        <p className="error">{error.message}</p>
      ) : data.results.length === 0 ? (
        <p className="muted">Заказов нет.</p>
      ) : (
        <>
          <table className={isPlaceholderData ? 'table stale' : 'table'}>
            <tbody>
              {data.results.map((order) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  onAction={(next, button) => openAction(order.id, next, button)}
                />
              ))}
            </tbody>
          </table>
          <Pagination count={data.count} basePath="/manager/orders" />
        </>
      )}
      {pending && (
        <ConfirmDialog
          title={transitionLabels[pending.status]}
          confirmLabel={transitionLabels[pending.status]}
          requireComment={pending.status === 'cancelled'}
          triggerRef={triggerRef}
          onCancel={() => setPending(null)}
          onConfirm={(comment) => {
            change.mutate({ id: pending.id, status: pending.status, comment })
            setPending(null)
          }}
        />
      )}
    </section>
  )
}
