import { useEffect, useId, useRef, useState } from 'react'
import { setVocabularyMark } from './history'
import { vocabularyMarkLabels, type VocabularyMark } from './vocabularyStudy'

function MarkMenu({ wordId, mark, close }: { wordId: string; mark: VocabularyMark; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => { dialog.current?.showModal() }, [])

  async function choose(next: VocabularyMark) {
    if (next === mark) {
      dialog.current?.close()
      return
    }
    setSaving(true)
    setError(false)
    try {
      await setVocabularyMark(wordId, next)
      dialog.current?.close()
    } catch {
      setError(true)
      setSaving(false)
    }
  }

  return <dialog className="kana-dialog mark-menu" ref={dialog} aria-labelledby={titleId} onClose={close}>
    <div className="dialog-heading">
      <h2 id={titleId}>단어 표시</h2>
      <button className="action" type="button" onClick={() => dialog.current?.close()}>닫기</button>
    </div>
    {error && <p role="alert">표시를 저장하지 못했어요. 다시 선택해 주세요.</p>}
    <div className="mark-options" role="group" aria-label="단어 표시 선택">
      {(['none', 'star', 'triangle'] as const).map(option => (
        <button className="action" type="button" key={option} data-mark={option}
          aria-pressed={mark === option} disabled={saving}
          onClick={() => void choose(option)}>
          <span aria-hidden="true">{vocabularyMarkLabels[option].symbol}</span>
          {vocabularyMarkLabels[option].text}
        </button>
      ))}
    </div>
  </dialog>
}

export function VocabularyMarkButton({ wordId, mark, disabled }: { wordId: string; mark: VocabularyMark; disabled: boolean }) {
  const [open, setOpen] = useState(false)
  const { symbol, text } = vocabularyMarkLabels[mark]
  return <>
    <button className="action memorize-mark-button" type="button" data-mark={mark} disabled={disabled}
      aria-haspopup="dialog" aria-label={`단어 표시 변경, 현재 ${text}`} onClick={() => setOpen(true)}>
      <span aria-hidden="true">{symbol}</span>
    </button>
    {open && <MarkMenu wordId={wordId} mark={mark} close={() => setOpen(false)} />}
  </>
}
