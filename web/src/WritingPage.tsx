import { useRef, useState, type PointerEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { allKana, categories, kanaById, words } from './data/extended'
import { scripts, type Kana, type Script } from './data/kana'
import strokeData from './data/strokes.json'
import { useSpeech } from './speech'
import { PitchAccent } from './PitchAccent'

const strokes: Record<string, string[]> = strokeData
const size = 109
type Point = [number, number]
type Mode = 'trace' | 'free'

export const canWrite = (glyph: string) => [...glyph].every(char => !!strokes[char])
const hasStandaloneReading = (entry: Kana) => entry.category !== 'sokuon' && entry.category !== 'long-vowel'

function strokeGuide(glyph: string) {
  const letters = [...glyph]
  return letters.flatMap((letter, column) => (strokes[letter] ?? []).map(path => {
    const start = path.match(/^M\s*([\d.]+)[,\s]+([\d.]+)/i)
    const scale = 1 / letters.length
    const x = size * column * scale
    const y = (size - size * scale) / 2
    return { path, transform: `translate(${x},${y}) scale(${scale})`,
      labelX: x + Number(start?.[1] ?? 0) * scale - 3, labelY: y + Number(start?.[2] ?? 0) * scale - 2 }
  }))
}

function Worksheet({ entry, mode }: { entry: Kana; mode: Mode }) {
  const [ink, setInk] = useState<Point[][]>([])
  const [draft, setDraft] = useState<Point[]>([])
  const [reveal, setReveal] = useState(false)
  const [playback, setPlayback] = useState(0)
  const current = useRef<{ id: number; points: Point[] } | null>(null)
  const paths = strokeGuide(entry.glyph)
  const guided = mode === 'trace' || reveal
  const ambiguous = allKana.some(item => item.id !== entry.id && item.script === entry.script && item.korean === entry.korean)

  function point(event: PointerEvent<SVGSVGElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect()
    return [
      Math.min(size, Math.max(0, size * (event.clientX - rect.left) / rect.width)),
      Math.min(size, Math.max(0, size * (event.clientY - rect.top) / rect.height)),
    ]
  }
  function start(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary || event.button !== 0) return
    const first = point(event)
    current.current = { id: event.pointerId, points: [first] }
    setDraft([first])
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    if (current.current?.id !== event.pointerId) return
    const points = current.current.points
    const next = point(event)
    const last = points.at(-1)!
    if (Math.hypot(next[0] - last[0], next[1] - last[1]) < .35) return
    points.push(next)
    setDraft([...points])
  }
  function end(event: PointerEvent<SVGSVGElement>) {
    const active = current.current
    if (!active || active.id !== event.pointerId) return
    current.current = null
    setDraft([])
    if (event.type === 'pointerup') setInk(previous => [...previous, active.points])
  }
  function drawing(points: Point[], index: number) {
    return points.length === 1
      ? <circle key={index} cx={points[0][0]} cy={points[0][1]} r="1.6" />
      : <polyline key={index} points={points.map(pair => pair.join(',')).join(' ')} />
  }

  return <div className="stack">
    <div className="write-caption">
      {mode === 'trace' ? <strong lang="ja">{entry.glyph}</strong> : <strong>{entry.korean}</strong>}
      <p className="muted">{mode === 'trace' ? `${entry.korean} · ${paths.length}획` : `${scripts[entry.script]}${ambiguous ? ` · 로마자 ${entry.romaji}` : ''}로 써 보세요.`}</p>
    </div>
    <svg className="writing-pad" viewBox="0 0 109 109" role="img" aria-label={guided ? '획순 가이드와 필기 영역' : '자유 필기 영역'}
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <path className="writing-grid" d="M54.5 0v109M0 54.5h109" />
      {guided && <g className="guide-strokes">
        {paths.map(({ path, transform, labelX, labelY }, index) => <g key={index}>
          <path d={path} transform={transform} />
          <text x={Math.max(3, labelX)} y={Math.max(5, labelY)}>{index + 1}</text>
        </g>)}
      </g>}
      {guided && playback > 0 && <g key={playback} className="animated-strokes">
        {paths.map(({ path, transform }, index) => <path key={index} d={path} transform={transform}
          pathLength="1" style={{ animationDelay: `${index * 440}ms` }} />)}
      </g>}
      <g className="user-ink">{[...ink, draft].filter(points => points.length > 0).map(drawing)}</g>
    </svg>
    <div className="action-row">
      {mode === 'trace' || reveal ? <button className="action" type="button" onClick={() => setPlayback(previous => previous + 1)}>획순 재생</button>
        : <button className="action primary" type="button" onClick={() => setReveal(true)}>정답 겹쳐 보기</button>}
      <button className="action" type="button" disabled={!ink.length} onClick={() => setInk(previous => previous.slice(0, -1))}>되돌리기</button>
      <button className="action" type="button" disabled={!ink.length} onClick={() => setInk([])}>전체 지우기</button>
    </div>
    {reveal && <p role="status">정답 <strong lang="ja">{entry.glyph}</strong> · {paths.length}획. 내가 쓴 글자와 비교해 보세요.</p>}
  </div>
}

export function WritingPage() {
  const [params, replace] = useSearchParams()
  const [mode, setMode] = useState<Mode>('trace')
  const requested = kanaById.get(params.get('kana') ?? '')
  const options = allKana.filter(item => item.script === (requested?.script ?? 'hiragana') && canWrite(item.glyph))
  const available = mode === 'free' ? options.filter(hasStandaloneReading) : options
  const selected = available.find(entry => entry.id === requested?.id) ?? available[0]
  function choose(entry: Kana) {
    replace({ kana: entry.id }, { replace: true })
  }
  function chooseScript(script: Script) {
    const other = allKana.find(item => item.script === script && item.kanaKey === selected.kanaKey && canWrite(item.glyph))
    const fallback = allKana.find(item => item.script === script && canWrite(item.glyph))!
    choose(other ?? fallback)
  }

  return (
    <section>
      <header className="page-intro"><h1>쓰기 연습</h1><p>획순을 따라 쓰거나, 발음을 보고 직접 써 보세요.</p></header>
      <div className="surface form-grid writing-options">
        <label>연습 방식<select value={mode} onChange={event => setMode(event.target.value as Mode)}>
          <option value="trace">따라 쓰기</option><option value="free">직접 쓰기</option>
        </select></label>
        <label>문자 체계<select value={selected.script} onChange={event => chooseScript(event.target.value as Script)}>
          {Object.entries(scripts).map(([key, title]) => <option value={key} key={key}>{title}</option>)}
        </select></label>
        {mode === 'trace' ? <label>연습 문자<select value={selected.id} onChange={event => choose(kanaById.get(event.target.value)!)}>
          {Object.entries(categories).map(([category, label]) => options.some(entry => entry.category === category) &&
            <optgroup key={category} label={label}>{options.filter(entry => entry.category === category).map(entry =>
              <option lang="ja" key={entry.id} value={entry.id}>{entry.glyph}</option>)}</optgroup>)}
        </select></label> : <button className="action" type="button" onClick={() => {
          const targets = available.filter(entry => entry.id !== selected.id)
          choose(targets[Math.floor(Math.random() * targets.length)])
        }}>새 문자</button>}
      </div>
      <Worksheet key={`${selected.id}:${mode}`} entry={selected} mode={mode} />
      <p className="pronunciation-note">획순 데이터 © Ulrich Apel 및 KanjiVG 기여자 · CC BY-SA 3.0</p>
    </section>
  )
}

export function WordsPage() {
  const [index, setIndex] = useState(0)
  const [open, setOpen] = useState(false)
  const speech = useSpeech()
  const [word, reading, meaning, romaji] = words[index]
  function next(delta: number) {
    speech.stop()
    setIndex(previous => (previous + delta + words.length) % words.length)
    setOpen(false)
  }
  return (
    <section>
      <header className="page-intro"><h1>단어 읽기</h1><p>{index + 1} / {words.length} · 소리 내어 읽은 뒤 발음과 뜻을 확인하세요.</p></header>
      <div className="stack">
        <button type="button" className="surface flashcard exercise-prompt" onClick={() => setOpen(previous => !previous)} aria-expanded={open}>
          <strong lang="ja">{word}</strong>
          {open && <PitchAccent glyph={word} romaji={romaji} />}
          <span className="exercise-answer">{open ? `${reading} · ${meaning}` : '눌러서 발음과 뜻 보기'}</span>
        </button>
        <button className="action primary" type="button" disabled={speech.status === 'playing'} onClick={() => void speech.play(word)}>
          {speech.status === 'playing' ? '재생 중…' : '발음 듣기'}
        </button>
        {speech.error && <p role="alert">{speech.error}</p>}
        <div className="form-grid">
          <button className="action" type="button" onClick={() => next(-1)}>이전 단어</button>
          <button className="action" type="button" onClick={() => next(1)}>다음 단어</button>
        </div>
      </div>
    </section>
  )
}
