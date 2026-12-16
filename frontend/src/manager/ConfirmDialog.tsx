import { useEffect, useRef, useState, type RefObject } from 'react'

/**
 * Модальное окно подтверждения действия менеджера.
 * Фокус переходит в окно, Escape закрывает, после закрытия фокус возвращается на кнопку.
 */
export default function ConfirmDialog({
  title,
  confirmLabel,
  requireComment = false,
  triggerRef,
  onConfirm,
  onCancel,
}: {
  title: string
  confirmLabel: string
  requireComment?: boolean
  triggerRef: RefObject<HTMLButtonElement | null>
  onConfirm: (comment: string) => void
  onCancel: () => void
}) {
  const [comment, setComment] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    const trigger = triggerRef.current
    return () => trigger?.focus()
  }, [triggerRef])

  const invalid = requireComment && comment.trim() === ''

  return (
    <div
      className="modal-backdrop"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        <label>
          Комментарий{requireComment ? ' (обязательно)' : ''}
          <textarea
            ref={inputRef}
            rows={3}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        </label>
        <div className="actions">
          <button type="button" disabled={invalid} onClick={() => onConfirm(comment.trim())}>
            {confirmLabel}
          </button>
          <button type="button" className="secondary" onClick={onCancel}>
            Отмена
          </button>
        </div>
      </div>
    </div>
  )
}
