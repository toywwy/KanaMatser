import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { similarGroups } from './data/extended'
import { kana, scripts, type Kana, type Script } from './data/kana'
import { saveAttempt } from './history'
import { makeQuestion, shuffle, type Attempt, type Skill, type StudyType } from './study'
import { VocabularyCategoryPicker } from './VocabularyCategoryPicker'
import { VocabularyGame } from './VocabularyGames'
import { parseVocabularyCategories } from './memorize'
import { usePreferences } from './preferences'

type Game = 'match' | 'memory' | 'speed' | 'similar'
const gameNames = { match: '짝 맞추기', memory: '기억력 게임', speed: '60초 스피드 퀴즈', similar: '유사 문자 연습' } as const
const memorySizes = [3, 5, 8, 10, 15] as const
type MemorySize = (typeof memorySizes)[number]

function useGameRecord(mode: Game, skill: Skill) {
  const [id] = useState(() => crypto.randomUUID())
  const index = useRef(0)
  const [started] = useState(() => Date.now())
  const start = useRef(started)
  const [failed, setFailed] = useState<Attempt[]>([])
  const [saving, setSaving] = useState(false)
  function record(target: Kana, correct: boolean) {
    const now = Date.now()
    const attempt: Attempt = {
      id: `${id}:${index.current++}`, sessionId: id, kanaId: target.id,
      questionType: mode, skill, source: 'objective', result: correct ? 'correct' : 'incorrect',
      rating: correct ? 'good' : 'again', responseMs: Math.min(86_400_000, Math.max(0, now - start.current)),
      answeredAt: now, isRetry: false,
    }
    start.current = now
    void saveAttempt(attempt).catch(() => setFailed(previous => [...previous, attempt]))
  }
  async function retry() {
    setSaving(true)
    const resumed = await Promise.all(failed.map(attempt => saveAttempt(attempt)
      .then(() => attempt.id).catch(() => '')))
    setFailed(current => current.filter(attempt => !resumed.includes(attempt.id)))
    setSaving(false)
  }
  return { record, startQuestion: () => { start.current = Date.now() }, failed: failed.length, saving, retry }
}

type Recorder = ReturnType<typeof useGameRecord>

function GameSaveNotice({ recorder }: { recorder: Recorder }) {
  return recorder.failed > 0 && <div className="surface stack">
    <p role="alert">{recorder.failed}개의 게임 결과를 저장하지 못했어요.</p>
    <button type="button" className="action" disabled={recorder.saving} onClick={() => void recorder.retry()}>다시 저장</button>
  </div>
}

function pickPairs(script: Script, count = 5) {
  const entries = shuffle(kana.filter(item => item.script === script))
  const seen = new Set<string>()
  return entries.filter(entry => {
    if (seen.has(entry.korean)) return false
    seen.add(entry.korean)
    return true
  }).slice(0, count)
}

function GameFinish({ correct, attempts, restart }: { correct: number; attempts: number; restart: () => void }) {
  return <div className="surface stack">
    <h2>게임 결과</h2>
    <p role="status">{attempts}회 시도 · {correct}회 정답</p>
    <button type="button" className="action primary" onClick={restart}>다시 하기</button>
  </div>
}

function PairGame({ script, restart }: { script: Script; restart: () => void }) {
  const [letters] = useState(() => pickPairs(script))
  const [readings] = useState(() => shuffle(letters))
  const [selected, select] = useState<Kana | null>(null)
  const [matched, setMatched] = useState<string[]>([])
  const [attempts, setAttempts] = useState(0)
  const [feedback, setFeedback] = useState('왼쪽에서 문자, 오른쪽에서 발음을 고르세요.')
  const guard = useRef(false)
  const recorder = useGameRecord('match', 'glyph-to-reading')

  function answer(choice: Kana) {
    if (!selected || matched.includes(choice.id) || guard.current) return
    guard.current = true
    const correct = selected.id === choice.id
    recorder.record(selected, correct)
    setAttempts(previous => previous + 1)
    if (correct) setMatched(previous => [...previous, choice.id])
    setFeedback(correct ? '짝을 맞췄어요.' : '짝이 달라요. 문자를 다시 골라 주세요.')
    select(null)
  }
  return (
    <div className="stack">
      {matched.length === letters.length ? <GameFinish correct={matched.length} attempts={attempts} restart={restart} /> : <>
        <p role="status">{feedback} · {matched.length}/{letters.length}쌍</p>
        <div className="form-grid match-board">
          <div className="stack">{letters.map(entry => (
            <button type="button" className="action choice" key={entry.id} aria-pressed={entry.id === selected?.id}
              disabled={matched.includes(entry.id)} onClick={() => { guard.current = false; select(entry) }}>
              <span lang="ja">{entry.glyph}</span>{matched.includes(entry.id) && <small>완료</small>}
            </button>
          ))}</div>
          <div className="stack">{readings.map(entry => (
            <button type="button" className="action choice" key={entry.id}
              disabled={matched.includes(entry.id) || !selected} onClick={() => answer(entry)}>
              {entry.korean}{matched.includes(entry.id) && <small>완료</small>}
            </button>
          ))}</div>
        </div>
      </>}
      <GameSaveNotice recorder={recorder} />
    </div>
  )
}

function MemoryGame({ script, count, restart }: { script: Script; count: MemorySize; restart: () => void }) {
  const [cards] = useState(() => shuffle(pickPairs(script, count).flatMap(entry => [
    { entry, kind: 'glyph' as const, value: entry.glyph },
    { entry, kind: 'reading' as const, value: entry.korean },
  ])))
  const [open, setOpen] = useState<number[]>([])
  const [matched, setMatched] = useState<number[]>([])
  const [attempts, setAttempts] = useState(0)
  const [feedback, setFeedback] = useState('카드를 뒤집어 문자와 발음의 짝을 찾으세요.')
  const timer = useRef<number | undefined>(undefined)
  const lock = useRef(false)
  const recorder = useGameRecord('memory', 'glyph-to-reading')
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function flip(index: number) {
    if (lock.current || open.includes(index) || matched.includes(index)) return
    const first = open[0]
    setOpen([...open, index])
    if (first === undefined) return
    lock.current = true
    const a = cards[first]
    const b = cards[index]
    const correct = a.entry.id === b.entry.id
    recorder.record(a.kind === 'glyph' ? a.entry : b.entry, correct)
    setAttempts(previous => previous + 1)
    setFeedback(correct ? '짝을 찾았어요.' : '서로 다른 카드예요.')
    if (correct) setMatched(previous => [...previous, first, index])
    timer.current = window.setTimeout(() => {
      setOpen([])
      lock.current = false
    }, correct ? 300 : 950)
  }
  return <div className="stack">
    {matched.length === cards.length ? <GameFinish correct={matched.length / 2} attempts={attempts} restart={restart} /> : <>
      <p role="status">{feedback} · {matched.length / 2}/{cards.length / 2}쌍</p>
      <div className="memory-grid">{cards.map(({ entry, kind, value }, index) => {
        const visible = open.includes(index) || matched.includes(index)
        return <button key={`${entry.id}-${kind}`} type="button" className="action choice memory-card" disabled={matched.includes(index) || open.length > 1}
          aria-label={visible ? `카드 ${index + 1}: ${value}` : `닫힌 카드 ${index + 1}`} onClick={() => flip(index)}>
          <span lang={visible && kind === 'glyph' ? 'ja' : 'ko'}>{visible ? value : '?'}</span>
          {matched.includes(index) && <small>완료</small>}
        </button>
      })}</div>
    </>}
    <GameSaveNotice recorder={recorder} />
  </div>
}

function questionFrom(pool: Kana[], previous: string | undefined, mode: 'glyph-quiz' | 'reading-quiz') {
  const target = shuffle(pool.filter(entry => entry.id !== previous))[0]
  return makeQuestion(target, pool, mode)!
}

const expired = (deadline: number) => Date.now() >= deadline

function QuizGame({ pool, mode, restart }: { pool: Kana[]; mode: 'speed' | 'similar'; restart: () => void }) {
  const timed = mode === 'speed'
  const quizMode = timed ? 'glyph-quiz' : 'reading-quiz'
  const [question, setQuestion] = useState(() => questionFrom(pool, undefined, quizMode))
  const [deadline] = useState(() => Date.now() + 60000)
  const [seconds, setSeconds] = useState(60)
  const [attempts, setAttempts] = useState(0)
  const [correct, setCorrect] = useState(0)
  const [feedback, setFeedback] = useState('')
  const [choice, setChoice] = useState<string>()
  const [finished, setFinished] = useState(false)
  const answered = useRef(false)
  const recorder = useGameRecord(mode, timed ? 'glyph-to-reading' : 'reading-to-glyph')

  useEffect(() => {
    if (!timed) return
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setSeconds(remaining)
      if (remaining === 0) {
        setFinished(true)
        window.clearInterval(interval)
      }
    }, 150)
    return () => window.clearInterval(interval)
  }, [deadline, timed])

  function answer(id: string) {
    if (answered.current || finished || (timed && expired(deadline))) return
    answered.current = true
    const hit = id === question.answer.id
    recorder.record(question.target, hit)
    setChoice(id)
    setAttempts(previous => previous + 1)
    if (hit) setCorrect(previous => previous + 1)
    setFeedback(hit ? '정답이에요.' : `정답은 ${timed ? question.answer.korean : question.answer.glyph}이에요.`)
  }

  function next() {
    if (!answered.current || finished) return
    if ((!timed && attempts >= 10) || (timed && expired(deadline))) {
      setFinished(true)
      return
    }
    answered.current = false
    recorder.startQuestion()
    setChoice(undefined)
    setFeedback('')
    setQuestion(questionFrom(pool, question.target.id, quizMode))
  }

  return <div className="stack">
    {finished ? <GameFinish correct={correct} attempts={attempts} restart={restart} /> : <>
      <p className="muted">{timed ? `남은 시간 ${seconds}초` : `${Math.min(attempts + Number(choice === undefined), 10)} / 10문제`} · 정답 {correct}회</p>
      <div className="surface exercise-prompt"><strong lang={timed ? 'ja' : 'ko'}>{timed ? question.target.glyph : question.target.korean}</strong></div>
      <div className="choice-grid">{question.choices.map(entry => <button type="button" key={entry.id}
        className={`action choice ${choice && entry.id === question.answer.id ? 'choice-correct' : choice === entry.id ? 'choice-incorrect' : ''}`}
        disabled={!!choice} onClick={() => answer(entry.id)}><span lang={timed ? 'ko' : 'ja'}>{timed ? entry.korean : entry.glyph}</span></button>)}</div>
      {feedback && <div className="surface stack"><p role="status">{feedback}</p><button className="action primary" type="button" onClick={next}>다음</button></div>}
    </>}
    <GameSaveNotice recorder={recorder} />
  </div>
}

export function GamesPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [preferences, updatePreferences] = usePreferences()
  const [script, setScript] = useState<Script>('hiragana')
  const [memorySize, setMemorySize] = useState<MemorySize>(5)
  const [group, setGroup] = useState(0)
  const [round, setRound] = useState(0)
  const params = new URLSearchParams(location.search)
  const requested = params.get('game')
  const game = requested && Object.hasOwn(gameNames, requested) ? requested as Game : null
  const vocabularyMode = requested === 'vocabulary-meaning' ? 'meaning' : requested === 'vocabulary-match' ? 'match' : null
  const activeCategories = parseVocabularyCategories(params.get('category'))
  const vocabularyCategories = params.has('category') ? activeCategories
    : preferences.vocabularyGameCategories ?? parseVocabularyCategories(preferences.memorizeSetup.category)
  const vocabularyTitle = vocabularyMode === 'meaning' ? '단어 뜻 맞히기' : '단어 짝 맞추기'
  const restart = () => setRound(previous => previous + 1)
  const quizPool = game === 'similar' ? similarGroups[group] : kana.filter(entry => entry.script === script)
  function closeGame() {
    if (location.state?.fromGameMenu) void navigate(-1)
    else void navigate('/games', { replace: true })
  }
  if (vocabularyMode) return <section>
    <header className="page-intro"><h1>{vocabularyTitle}</h1><p>플레이한 단어의 카테고리에 결과가 저장돼요.</p></header>
    <div className="stack">
      <VocabularyGame key={location.key} mode={vocabularyMode} categories={activeCategories} />
      <button type="button" className="action" onClick={closeGame}>게임 목록으로</button>
    </div>
  </section>
  return (
    <section>
      <header className="page-intro"><h1>{game ? gameNames[game] : '게임'}</h1><p>{game ? '게임 결과는 학습 기록에 저장됩니다.' : '짧은 게임으로 배운 문자를 복습하세요.'}</p></header>
      {game === null ? <div className="stack">
        <section className="surface stack">
          <h2>단어장 게임</h2>
          <VocabularyCategoryPicker categories={vocabularyCategories}
            update={selected => {
              updatePreferences({ vocabularyGameCategories: selected })
              if (params.has('category')) void navigate('/games', { replace: true })
            }} />
          <div className="form-grid game-menu">
            {([['vocabulary-meaning', '단어 뜻 맞히기'], ['vocabulary-match', '단어 짝 맞추기']] as const).map(([mode, label]) => {
              const query = new URLSearchParams({ game: mode,
                category: vocabularyCategories.join(',') })
              return <Link key={label} className="action" to={`?${query}`} state={{ fromGameMenu: true }}>{label}</Link>
            })}
          </div>
        </section>
        <div className="surface form-grid">
          <h2 className="memorize-topic">가나 게임</h2>
          <label>문자 체계<select value={script} onChange={event => setScript(event.target.value as Script)}>
            {Object.entries(scripts).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select></label>
          <label>유사 문자 그룹<select lang="ja" value={group} onChange={event => setGroup(Number(event.target.value))}>
            {similarGroups.map((set, index) => <option key={set[0].id} value={index}>{set.map(entry => entry.glyph).join(' / ')}</option>)}
          </select></label>
          <label>기억력 게임 글자 수
            <select value={memorySize} onChange={event => setMemorySize(Number(event.target.value) as MemorySize)}>
              {memorySizes.map(size => <option key={size} value={size}>{size}자 · 카드 {size * 2}장</option>)}
            </select>
          </label>
        </div>
        <div className="form-grid game-menu">
          {(Object.entries(gameNames) as [Game, string][]).map(([key, label]) =>
            <Link className="action" key={key} to={`?game=${key}`} state={{ fromGameMenu: true }}>{label}</Link>)}
          <Link className="action" to="/study" state={{ mode: 'convert' satisfies StudyType }}>문자 변환</Link>
          <Link className="action" to="/study" state={{ mode: 'input' satisfies StudyType }}>발음 직접 입력</Link>
        </div>
      </div> : <div className="stack">
        {game === 'match' ? <PairGame key={round} script={script} restart={restart} />
          : game === 'memory' ? <MemoryGame key={round} script={script} count={memorySize} restart={restart} />
          : <QuizGame key={`${game}:${round}`} pool={quizPool} mode={game} restart={restart} />}
        <button type="button" className="action" onClick={closeGame}>게임 목록으로</button>
      </div>}
    </section>
  )
}
