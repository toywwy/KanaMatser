import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { blankCustomCard, customCardTitles, type CustomCard, type CustomCardDraft, type CustomCardKind } from './customCards'
import { ExampleLine } from './ExampleLine'
import { deleteCustomCard, saveCustomCard, useCustomCards } from './history'
import { memoryReading, memorySpeechText } from './memorize'
import { useSpeech } from './speech'

const fields = [
  ['glyph', '일본어 표기', 500, 'ja'],
  ['kana', '가나 읽기', 500, 'ja'],
  ['korean', '한글 발음 (선택)', 500, 'ko'],
  ['romaji', '로마자 (선택)', 500, 'en'],
] as const

export function CustomCardsPage({ kind }: { kind: CustomCardKind }) {
  const title = customCardTitles[kind]
  const { cards, loading, error: loadError } = useCustomCards()
  const speech = useSpeech()
  const [form, setForm] = useState<{ id?: string; draft: CustomCardDraft }>()
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState<CustomCard>()
  const confirm = useRef<HTMLDialogElement>(null)
  const firstField = useRef<HTMLInputElement>(null)
  const normalizedQuery = query.trim().normalize('NFKC').toLowerCase()
  const items = cards.filter(card => card.kind === kind && (!normalizedQuery || [
    card.glyph, card.kana, card.meaning, card.korean, card.romaji,
  ].some(value => value.normalize('NFKC').toLowerCase().includes(normalizedQuery)))).reverse()
  const editing = !!form

  useEffect(() => {
    if (editing) firstField.current?.focus()
  }, [editing])

  function edit(card?: CustomCard) {
    speech.stop()
    setNotice('')
    setError('')
    setForm({ id: card?.id, draft: card ?? blankCustomCard })
  }

  function update(patch: Partial<CustomCardDraft>) {
    setForm(previous => previous && { ...previous, draft: { ...previous.draft, ...patch } })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form || busy) return
    setBusy(true)
    setError('')
    try {
      await saveCustomCard(kind, form.draft, form.id)
      speech.stop()
      setNotice(form.id ? '카드를 수정했어요.' : '카드를 추가했어요.')
      setQuery('')
      setForm(undefined)
      window.scrollTo(0, 0)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '카드를 저장할 수 없어요.')
    } finally { setBusy(false) }
  }

  async function remove() {
    if (!deleting || busy) return
    setBusy(true)
    setError('')
    try {
      await deleteCustomCard(deleting.id)
      confirm.current?.close()
      setNotice('카드를 삭제했어요.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '카드를 삭제할 수 없어요.')
    } finally { setBusy(false) }
  }

  return <section aria-labelledby="own-cards-title">
    <header className="page-intro">
      <Link className="text-link" to="/settings">← 설정</Link>
      <h1 id="own-cards-title">{title}</h1>
      <p>직접 추가한 카드를 암기와 자동 재생에서 연습할 수 있어요.</p>
    </header>
    {notice && <p className="managed-notice" role="status">{notice}</p>}
    {loadError && <p role="alert">{loadError}</p>}
    {form ? <form className="surface stack managed-editor" onSubmit={event => void submit(event)}>
      <h2>{form.id ? '카드 편집' : '새 카드'}</h2>
      <div className="form-grid">
        {fields.map(([field, label, length, lang]) => <label key={field}>
          {label}{field === 'kana' && <small>한자가 있으면 입력해 주세요.</small>}
          <input className="answer-input" ref={field === 'glyph' ? firstField : undefined}
            value={form.draft[field]} onChange={event => update({ [field]: event.target.value })}
            lang={lang} required={field === 'glyph'} maxLength={length} />
        </label>)}
      </div>
      <label>한국어 뜻<textarea required rows={2} maxLength={1000} value={form.draft.meaning}
        onChange={event => update({ meaning: event.target.value })} /></label>
      <label>일본어 예문 (선택)<textarea lang="ja" rows={2} maxLength={1000} value={form.draft.example.japanese}
        onChange={event => update({ example: { ...form.draft.example, japanese: event.target.value } })} /></label>
      <label>예문 한국어 번역 (선택)<textarea rows={2} maxLength={1000} value={form.draft.example.korean}
        onChange={event => update({ example: { ...form.draft.example, korean: event.target.value } })} /></label>
      <section className="surface stack managed-preview" aria-label="카드 미리보기">
        <h3>미리보기</h3>
        {form.draft.glyph.trim() && <strong lang="ja">{form.draft.glyph}</strong>}
        {form.draft.kana.trim() && form.draft.glyph !== form.draft.kana && <p lang="ja">{form.draft.kana}</p>}
        {memoryReading(form.draft) && <p className="muted">{memoryReading(form.draft)}</p>}
        <p>{form.draft.meaning}</p>
        {form.draft.example.japanese && <ExampleLine text={form.draft.example.japanese} showReading />}
        {form.draft.example.korean && <p className="muted">{form.draft.example.korean}</p>}
        <button type="button" className="action" disabled={!form.draft.glyph.trim() ||
          (/\p{Script=Han}/u.test(form.draft.glyph) && !form.draft.kana.trim())}
          onClick={() => void speech.play(memorySpeechText(form.draft).trim())}>발음 미리 듣기</button>
      </section>
      {error && <p role="alert">{error}</p>}
      {speech.error && <p role="alert">{speech.error}</p>}
      <div className="action-row">
        <button type="submit" className="action primary" disabled={busy}>저장</button>
        <button type="button" className="action" disabled={busy}
          onClick={() => { speech.stop(); setError(''); setForm(undefined) }}>취소</button>
      </div>
    </form> : <>
      <div className="managed-toolbar">
        <label>카드 검색<input className="answer-input" type="search" value={query}
          onChange={event => setQuery(event.target.value)} /></label>
        <button className="action primary" type="button" onClick={() => edit()}>＋ 추가</button>
      </div>
      {loading && <p role="status">내 카드를 불러오는 중이에요.</p>}
      {!loading && !loadError && !items.length && <p>{normalizedQuery ? '검색 결과가 없어요.' : '추가한 카드가 아직 없어요.'}</p>}
      {speech.error && <p role="alert">{speech.error}</p>}
      <ul className="stack managed-cards">
        {items.map(card => <li className="surface stack" key={card.id}>
          <div>
            <strong lang="ja">{card.glyph}</strong>{card.kana && card.kana !== card.glyph && <p lang="ja" className="muted">{card.kana}</p>}
            <p>{card.meaning}</p>
          </div>
          <div className="action-row">
            <button className="action" type="button" aria-label={card.glyph + ' 발음 듣기'}
              onClick={() => void speech.play(memorySpeechText(card))}>듣기</button>
            <button className="action" type="button" aria-label={card.glyph + ' 편집'} onClick={() => edit(card)}>편집</button>
            <button className="action danger" type="button" aria-label={card.glyph + ' 삭제'} onClick={() => {
              speech.stop()
              setError('')
              setDeleting(card)
              confirm.current?.showModal()
            }}>삭제</button>
          </div>
        </li>)}
      </ul>
    </>}
    <dialog className="kana-dialog" ref={confirm} aria-labelledby="managed-delete-title"
      onClose={() => { setDeleting(undefined); setError('') }}>
      <div className="stack">
        <h2 id="managed-delete-title">이 카드를 삭제할까요?</h2>
        <p lang="ja">{deleting?.glyph}</p>
        {error && <p role="alert">{error}</p>}
        <div className="action-row">
          <button type="button" className="action" disabled={busy} onClick={() => confirm.current?.close()}>취소</button>
          <button type="button" className="action danger" disabled={busy} onClick={() => void remove()}>카드 삭제</button>
        </div>
      </div>
    </dialog>
  </section>
}
