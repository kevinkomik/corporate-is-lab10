import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef, useState } from 'react'
import { expect, test, vi } from 'vitest'
import ConfirmDialog from './ConfirmDialog'

function Harness({ requireComment = true }: { requireComment?: boolean }) {
  const [open, setOpen] = useState(true)
  const triggerRef = useRef<HTMLButtonElement>(null)

  return (
    <>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        Отменить
      </button>
      {open && (
        <ConfirmDialog
          title="Отменить заказ"
          confirmLabel="Отменить"
          requireComment={requireComment}
          triggerRef={triggerRef}
          onConfirm={() => setOpen(false)}
          onCancel={() => setOpen(false)}
        />
      )}
    </>
  )
}

test('фокус переходит в окно, Escape закрывает, фокус возвращается на кнопку', async () => {
  render(<Harness />)

  const comment = screen.getByLabelText(/Комментарий/)
  expect(comment).toHaveFocus()

  await userEvent.keyboard('{Escape}')

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Отменить' })).toHaveFocus()
})

test('без причины кнопка подтверждения заблокирована', async () => {
  const onConfirm = vi.fn()
  render(
    <ConfirmDialog
      title="Отменить заказ"
      confirmLabel="Отменить"
      requireComment
      triggerRef={{ current: null }}
      onConfirm={onConfirm}
      onCancel={() => {}}
    />,
  )

  const confirm = screen.getByRole('button', { name: 'Отменить' })
  expect(confirm).toBeDisabled()

  await userEvent.type(screen.getByLabelText(/Комментарий/), 'Нет на складе')
  expect(confirm).toBeEnabled()

  await userEvent.click(confirm)
  expect(onConfirm).toHaveBeenCalledWith('Нет на складе')
})
