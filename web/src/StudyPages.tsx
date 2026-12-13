import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { categories, kanaById, practiceKana } from './data/extended'
import { rowOrder, type Kana, type Row, type Script } from './data/kana'
import { saveAttempt } from './history'
import { useSpeech } from './speech'
import {
  card, chosenGlyph, isSuccess, makeDeck, matchesInput, modes, nextQuestion, skillFor,
  type Attempt, type InputKind, type Mode, type Question, type Result, type Retry,
} from './study'

interface Setup {
  mode: Mode | 'mixed'
  input: InputKind
  first: (Question & { mode: Mode })[]
}

interface ReviewSetup {
  mode?: Setup['mode']
  ids?: string[]
}

interface Summary {
  attempts: Attempt[]
  unsaved: Attempt[]
  seconds: number
  skipped: number
  total: number
  setup: Setup
}

const studyModes = { ...modes, mixed: '종합 학습' } as const
const rotation: Mode[] = ['glyph-quiz', 'reading-quiz', 'glyph-card', 'reading-card', 'listening']

export function StudySetup() {
  const location = useLocation()
  const navigate = useNavigate()
  const suggested = location.state as ReviewSetup | null
  const [mode, setMode] = useState<Setup['mode']>(suggested?.mode ?? 'glyph-quiz')
  const [script, setScript] = useState<Script | 'mixed'>(suggested?.ids ? 'mixed' : 'hiragana')
  const [rows, setRows] = useState<Row[]>([...rowOrder])
  const [category, setCategory] = useState<'all' | Kana['category']>(suggested?.ids ? 'all' : 'basic')
  const [input, setInput] = useState<InputKind>('korean')
  const [count, setCount] = useState(20)
  const [error, setError] = useState('')
  const pool = practiceKana.filter(item => (script === 'mixed' || item.script === script)
    && rows.includes(item.rowId) && (category === 'all' || category === item.category))
  const focus = suggested?.ids ? new Set(suggested.ids) : undefined
  const targets = focus ? pool.filter(entry => focus.has(entry.id)) : pool

  function start(event: FormEvent) {
    event.preventDefault()
    const available = (mode === 'mixed' ? rotation : [mode]).map(entry => ({
      mode: entry, deck: makeDeck(targets, pool, entry, count),
    })).filter(item => item.deck.length)
    const first = available.length ? Array.from({ length: count }, (_, index) => {
      const item = available[index % available.length]
      return { ...item.deck[Math.floor(index / available.length)], mode: item.mode }
    }) : []
    if (!first.length) {
      setError('이 방식으로 출제할 문자가 부족해요. 문자 체계나 행 범위를 넓혀 주세요.')
      return
    }
    navigate(mode !== 'mixed' && card(mode) ? '/study/flashcard' : '/study/quiz', { state: { first, mode, input } satisfies Setup })
  }

  return (
    <section>
      <header className="page-intro"><h1>학습</h1><p>학습 방식과 연습할 문자 범위를 고르세요.</p></header>
      <form className="stack" onSubmit={start} onChange={() => setError('')}>
        <div className="surface stack">
          {focus && <p>{focus.size}자의 복습 목록에서 출제합니다.</p>}
          <div className="form-grid">
            <label>학습 방식<select value={mode} onChange={event => setMode(event.target.value as Setup['mode'])}>
              {Object.entries(studyModes).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
            </select></label>
            <label>문자 체계<select value={script} onChange={event => setScript(event.target.value as typeof script)}>
              <option value="hiragana">히라가나</option><option value="katakana">가타카나</option><option value="mixed">혼합</option>
            </select></label>
            <label>문자 종류<select value={category} onChange={event => setCategory(event.target.value as typeof category)}>
              <option value="all">기본·확장 전체</option>
              {Object.entries(categories).filter(([key]) => key !== 'sokuon' && key !== 'long-vowel')
                .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
            <label>기본 문제 수<select value={count} onChange={event => setCount(Number(event.target.value))}>
              {[10, 20, 30, 50].map(size => <option value={size} key={size}>{size}문제</option>)}
            </select></label>
            {mode === 'input' && <label>입력 방식<select value={input} onChange={event => setInput(event.target.value as InputKind)}>
              <option value="korean">한글로 입력</option><option value="romaji">로마자로 입력</option>
            </select></label>}
          </div>
        </div>
        <fieldset className="surface">
          <legend>행 선택</legend>
          <div className="action-row">
            <button className="action" type="button" onClick={() => { setRows([...rowOrder]); setError('') }}>전체 선택</button>
            <button className="action" type="button" onClick={() => { setRows([]); setError('') }}>전체 해제</button>
          </div>
          <div className="row-select">
            {rowOrder.map(row => <label key={row}><input type="checkbox" checked={rows.includes(row)}
              onChange={event => setRows(previous => event.target.checked ? [...previous, row] : previous.filter(item => item !== row))} />
            {row === 'moraic-n' ? 'ん' : `${row}행`}</label>)}
          </div>
        </fieldset>
        <p className="muted">{targets.length}자 선택됨 · 틀리거나 모르는 문자는 추가로 복습할 수 있어요.</p>
        {error && <p role="alert">{error}</p>}
        <button className="action primary" type="submit">학습 시작</button>
      </form>
    </section>
  )
}

function Exercise({ question, mode, input, submit, advance, skip }: {
  question: Question
  mode: Mode
  input: InputKind
  submit: (result: Result) => void
  advance: () => void
  skip: () => void
}) {
  const [revealed, setRevealed] = useState(false)
  const [result, setResult] = useState<Result>()
  const [selected, setSelected] = useState<string>()
  const [played, setPlayed] = useState(false)
  const [value, setValue] = useState('')
  const start = useRef<number | null>(null)
  const suppressClick = useRef(false)
  const [offset, setOffset] = useState(0)
  const speech = useSpeech()
  const isCard = card(mode)
  const listening = mode === 'listening'
  const showsReading = mode === 'reading-card' || mode === 'reading-quiz'
  const prompt = showsReading ? question.target.korean : question.target.glyph

  function grade(next: Result, answerId?: string) {
    if (result || (isCard && !revealed)) return
    setSelected(answerId)
    setResult(next)
    submit(next)
  }

  function beginSwipe(event: PointerEvent<HTMLButtonElement>) {
    if (!revealed || result || !event.isPrimary) return
    start.current = event.clientX
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveSwipe(event: PointerEvent<HTMLButtonElement>) {
    if (start.current !== null) setOffset(Math.max(-120, Math.min(120, event.clientX - start.current)))
  }

  function endSwipe(event: PointerEvent<HTMLButtonElement>) {
    if (start.current === null) return
    const delta = event.clientX - start.current
    start.current = null
    setOffset(0)
    if (Math.abs(delta) < 60) return
    suppressClick.current = true
    grade(delta > 0 ? 'known' : 'unknown')
  }

  return (
    <div className="stack">
      {question.label && <p className="muted exercise-label">{question.label}</p>}
      {listening ? (
        <div className="surface stack exercise-audio">
          <button className="action primary" type="button" disabled={speech.status === 'playing'}
            onClick={async () => { if (await speech.play(question.target.glyph)) setPlayed(true) }}>
            {speech.status === 'playing' ? '재생 중…' : played ? '다시 듣기' : '일본어 발음 듣기'}
          </button>
          {speech.error && <><p role="alert">{speech.error}</p><button type="button" className="action" onClick={skip}>이 문제 건너뛰기</button></>}
        </div>
      ) : isCard ? (
        <button type="button" className="surface flashcard exercise-prompt"
          style={{ transform: `translateX(${offset}px)` }}
          onClick={() => {
            if (suppressClick.current) { suppressClick.current = false; return }
            setRevealed(true)
          }}
          onPointerDown={beginSwipe} onPointerMove={moveSwipe} onPointerUp={endSwipe}
          onPointerCancel={() => { start.current = null; setOffset(0) }}
          onKeyDown={event => {
            if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
            if (!revealed || result) return
            event.preventDefault()
            grade(event.key === 'ArrowRight' ? 'known' : 'unknown')
          }}>
          <strong lang={showsReading ? 'ko' : 'ja'}>{prompt}</strong>
          <span className="exercise-answer" lang={revealed && showsReading ? 'ja' : 'ko'}>
            {revealed ? (showsReading ? question.target.glyph : `${question.target.korean} · ${question.target.romaji}`) : '눌러서 정답 보기'}
          </span>
        </button>
      ) : <div className="surface exercise-prompt"><strong lang={showsReading ? 'ko' : 'ja'}>{prompt}</strong></div>}

      {isCard && revealed && !result && <div className="form-grid">
        <button className="action" type="button" onClick={() => grade('unknown')}>← 몰랐어요</button>
        <button className="action primary" type="button" onClick={() => grade('known')}>알았어요 →</button>
      </div>}

      {mode === 'input' && <form className="stack" onSubmit={event => {
        event.preventDefault()
        grade(matchesInput(question.target, value, input) ? 'correct' : 'incorrect')
      }}>
        <label>발음을 {input === 'korean' ? '한글' : '로마자'}로 입력
          <input className="answer-input" value={value} onChange={event => setValue(event.target.value)} disabled={!!result}
            autoComplete="off" autoCapitalize="none" lang={input === 'korean' ? 'ko' : 'en'} />
        </label>
        {!result && <button className="action primary" type="submit" disabled={!value.trim()}>정답 확인</button>}
      </form>}

      {question.choices.length > 0 && (!listening || played) && <div className="choice-grid">
        {question.choices.map(choice => <button type="button" key={choice.id}
          className={`action choice ${result && choice.id === question.answer.id ? 'choice-correct' : result && selected === choice.id ? 'choice-incorrect' : ''}`}
          disabled={!!result || (listening && (!played || speech.status === 'playing'))}
          onClick={() => grade(choice.id === question.answer.id ? 'correct' : 'incorrect', choice.id)}>
          <span lang={chosenGlyph(mode) ? 'ja' : 'ko'}>{chosenGlyph(mode) ? choice.glyph : choice.korean}</span>
          {result && choice.id === question.answer.id ? <small>정답</small> : result && selected === choice.id ? <small>내 선택</small> : null}
        </button>)}
      </div>}
      {result && <div className="surface stack">
        <p role="status"><strong>{isCard ? (isSuccess(result) ? '알았어요' : '복습에 추가했어요')
          : isSuccess(result) ? '정답이에요' : '틀렸어요'}</strong>
        {' · '}<span lang="ja">{question.answer.glyph}</span> {question.answer.korean} ({question.answer.romaji})</p>
        <button type="button" className="action primary" onClick={advance}>다음</button>
      </div>}
    </div>
  )
}

function Session({ setup }: { setup: Setup }) {
  const navigate = useNavigate()
  const [question, setQuestion] = useState<Setup['first'][number]>(setup.first[0])
  const [position, setPosition] = useState(1)
  const [finishing, setFinishing] = useState(false)
  const finishingRef = useRef(false)
  const active = useRef(false)
  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  const [clock] = useState(() => ({ id: crypto.randomUUID(), start: Date.now() }))
  const run = useRef<{
    id: string; started: number; shown: number; first: Setup['first'];
    retries: Retry<Setup['first'][number]>[];
    attempts: Attempt[]; pending: Promise<Attempt | null>[]; skipped: number; locked: boolean
  }>({
    id: clock.id, started: clock.start, shown: clock.start, first: setup.first.slice(1),
    retries: [], attempts: [], pending: [], skipped: 0, locked: false,
  })

  function record(result: Result) {
    const state = run.current
    if (state.locked || finishingRef.current) return
    state.locked = true
    const now = Date.now()
    const attempt: Attempt = {
      id: `${state.id}:${position}`, sessionId: state.id, kanaId: question.target.id, questionType: question.mode,
      skill: skillFor(question.mode), result, source: card(question.mode) ? 'self-assessment' : 'objective',
      rating: isSuccess(result) ? 'good' : 'again',
      responseMs: Math.min(86_400_000, Math.max(0, now - state.shown)), answeredAt: now, isRetry: question.isRetry,
    }
    state.attempts.push(attempt)
    state.pending.push(saveAttempt(attempt).then(() => null).catch(() => attempt))
    if (!isSuccess(result) && !question.isRetry) {
      state.retries.push({
        question: { ...question, isRetry: true },
        after: state.attempts.length + 2 + Math.floor(Math.random() * 3),
      })
    }
  }

  async function finish() {
    if (finishingRef.current) return
    finishingRef.current = true
    setFinishing(true)
    const state = run.current
    const unsaved = (await Promise.all(state.pending)).filter((attempt): attempt is Attempt => attempt !== null)
    if (!active.current) return
    navigate('/study/result', { replace: true, state: {
      attempts: state.attempts, unsaved, seconds: Math.round((Date.now() - state.started) / 1000),
      skipped: state.skipped, total: setup.first.length, setup,
    } satisfies Summary })
  }

  function advance(skipped = false) {
    const state = run.current
    if (finishingRef.current || (!skipped && !state.locked) || (skipped && state.locked)) return
    if (skipped) state.skipped++
    const next = nextQuestion(state.first, state.retries, state.attempts.length)
    if (!next) { void finish(); return }
    state.locked = false
    state.shown = Date.now()
    setPosition(previous => previous + 1)
    setQuestion(next)
  }

  return (
    <section>
      <header className="page-intro">
        <h1>{studyModes[setup.mode]}</h1>
        <p>{position}번째 문제 · {question.isRetry ? '추가 복습' : `기본 ${setup.first.length}문제`}{setup.mode === 'mixed' && ` · ${modes[question.mode]}`}</p>
      </header>
      <Exercise key={position} question={question} mode={question.mode} input={setup.input} submit={record}
        advance={() => advance()} skip={() => advance(true)} />
      <button className="action end-session" type="button" disabled={finishing} onClick={() => void finish()}>
        {finishing ? '저장 중…' : '여기까지 학습하기'}
      </button>
    </section>
  )
}

export function StudySession() {
  const location = useLocation()
  const setup = location.state as Setup | null
  return setup?.first?.length ? <Session key={location.key} setup={setup} /> : <Navigate to="/study" replace />
}

export function StudyResult() {
  const location = useLocation()
  const summary = location.state as Summary | null
  const [unsaved, setUnsaved] = useState(summary?.unsaved ?? [])
  const [saving, setSaving] = useState(false)
  if (!summary) return <Navigate to="/study" replace />
  const initial = summary.attempts.filter(attempt => !attempt.isRetry)
  const objective = initial.filter(attempt => attempt.source === 'objective')
  const self = initial.filter(attempt => attempt.source === 'self-assessment')
  const rate = (attempts: Attempt[]) => attempts.length
    ? `${Math.round(attempts.filter(attempt => isSuccess(attempt.result)).length / attempts.length * 100)}%` : '—'
  const missed = [...new Set(summary.attempts.filter(attempt => !isSuccess(attempt.result)).map(attempt => attempt.kanaId))]

  async function retrySave() {
    setSaving(true)
    setUnsaved((await Promise.all(unsaved.map(attempt => saveAttempt(attempt).then(() => null).catch(() => attempt))))
      .filter((attempt): attempt is Attempt => attempt !== null))
    setSaving(false)
  }

  return (
    <section>
      <header className="page-intro"><h1>학습 결과</h1><p>{studyModes[summary.setup.mode]}</p></header>
      <dl className="summary-grid">
        <div><dt>총 시도</dt><dd>{summary.attempts.length}회</dd></div>
        {(summary.setup.mode === 'mixed' || !card(summary.setup.mode)) &&
          <div><dt>첫 시도 정답률</dt><dd>{rate(objective)}</dd></div>}
        {(summary.setup.mode === 'mixed' || card(summary.setup.mode)) &&
          <div><dt>첫 시도에서 알고 있었음</dt><dd>{rate(self)}</dd></div>}
        <div><dt>추가 복습</dt><dd>{summary.attempts.length - initial.length}회</dd></div>
        <div><dt>소요 시간</dt><dd>{Math.floor(summary.seconds / 60)}분 {summary.seconds % 60}초</dd></div>
      </dl>
      <div className="surface stack result-notes">
        <p>기본 문제 {summary.total}개 중 {initial.length}개 응답{summary.skipped ? ` · 건너뜀 ${summary.skipped}회` : ''}</p>
        {missed.length > 0 && <p>다시 볼 문자 <strong lang="ja">{missed.map(id => kanaById.get(id)?.glyph).join(' · ')}</strong></p>}
        {unsaved.length > 0 && <><p role="alert">{unsaved.length}개의 시도를 저장하지 못했어요.</p>
          <button className="action" type="button" disabled={saving} onClick={() => void retrySave()}>저장 다시 시도</button></>}
        <div className="action-row">
          <Link className="action primary" to="/study" state={{ mode: summary.setup.mode }}>다시 학습하기</Link>
          {missed.length > 0 && <Link className="action" to="/study" state={{ mode: summary.setup.mode, ids: missed }}>틀린 문자 복습</Link>}
        </div>
      </div>
    </section>
  )
}
