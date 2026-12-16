import { useEffect, useRef, type ReactNode } from 'react'

export function ReferenceDialog({ label, close, children }: { label: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  return <dialog className="kana-dialog kana-reference" ref={dialog} aria-label={label}
    onClose={event => { if (event.target === event.currentTarget) close() }}>
    <div className="kana-reference-actions">
      <button className="action" type="button" onClick={() => dialog.current?.close()}>닫기</button>
    </div>
    {children}
  </dialog>
}
