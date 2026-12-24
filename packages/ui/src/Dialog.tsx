import { useEffect, useId, useRef, type ReactNode } from 'react'

/** Mount to open, unmount to close. The browser handles focus trapping and Escape. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    // Otherwise the first text field takes focus and a phone covers the dialog with its keyboard.
    if (window.matchMedia?.('(pointer: coarse)').matches) dialog?.focus()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="ui-dialog"
      tabIndex={-1}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="ui-dialog-body">
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </dialog>
  )
}
