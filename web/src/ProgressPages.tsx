import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { kanaById, practiceKana } from './data/extended'
import { vocabularyCategories, vocabularyGroups, type VocabularyCategory } from './data/vocabulary'
import {
  clearHistory, exportHistory, importHistory, progressKey, skills, skillTitles, todayAttempts, useClock, useHistory,
  type SkillProgress,
} from './history'
import { usePreferences } from './preferences'
import { customCardTitles } from './customCards'
import { useJapaneseVoices, useSpeech } from './speech'
import { isSuccess, type Attempt, type Mode, type Skill } from './study'
import { distinctAudioCards, memoryDeck, type MemorySetup } from './memorize'
import {
  markedVocabulary, vocabularyMarkLabels, vocabularyScores, type VocabularyAttempt, type VocabularyBookmark, type VocabularyMode,
} from './vocabularyStudy'

const reviewModes: Record<Skill, Mode> = {
  'glyph-to-reading': 'glyph-quiz',
  'reading-to-glyph': 'reading-quiz',
  'audio-to-glyph': 'listening',
}

function GlyphLine({ ids }: { ids: string[] }) {
  return <p className="glyph-line" lang="ja">{ids.map(id => kanaById.get(id)?.glyph).filter(Boolean).join(' · ')}</p>
}

function ReviewSection({ title, entries, empty }: { title: string; entries: SkillProgress[]; empty: string }) {
  return (
    <section className="surface stack">
      <h2>{title}</h2>
      {entries.length === 0 && <p className="muted">{empty}</p>}
      {skills.map(skill => {
        const ids = entries.filter(entry => entry.skill === skill).map(entry => entry.kanaId)
        if (!ids.length) return null
        return (
          <div className="review-group" key={skill}>
            <div><strong>{skillTitles[skill]} · {ids.length}자</strong><GlyphLine ids={ids.slice(0, 18)} /></div>
            <Link className="action" to="/study" state={{ ids, mode: reviewModes[skill] }}>연습 시작</Link>
          </div>
        )
      })}
    </section>
  )
}

export function ReviewPage() {
  const history = useHistory()
  const now = useClock()
  const due = history.progress.filter(entry => entry.nextReviewAt <= now)
    .sort((a, b) => a.nextReviewAt - b.nextReviewAt || a.mastery - b.mastery)
  const session = [...history.attempts].sort((a, b) => b.answeredAt - a.answeredAt)[0]?.sessionId
  const missed = [...new Set(history.attempts
    .filter(attempt => attempt.sessionId === session && !isSuccess(attempt.result)).map(attempt => attempt.kanaId))]
  const weak = history.progress.filter(entry => entry.incorrectCount > 0 && entry.mastery <= 2)
    .sort((a, b) => b.incorrectCount - a.incorrectCount || a.mastery - b.mastery)
  const seen = new Set(history.progress.map(entry => entry.kanaId))
  const fresh = practiceKana.filter(entry => !seen.has(entry.id)).slice(0, 12).map(entry => entry.id)
  const mistakes = new Map<string, number>()
  for (const attempt of history.attempts) {
    if (!isSuccess(attempt.result)) mistakes.set(attempt.kanaId, (mistakes.get(attempt.kanaId) ?? 0) + 1)
  }
  const mistakeIds = [...mistakes.keys()].sort((a, b) => mistakes.get(b)! - mistakes.get(a)!)

  return (
    <section>
      <header className="page-intro"><h1>복습</h1><p>복습할 때가 된 문자와 자주 헷갈린 문자를 연습하세요.</p></header>
      {history.error && <p role="alert">{history.error}</p>}
      {history.loading ? <p role="status">학습 기록을 읽는 중…</p> : <div className="stack">
        <ReviewSection title="오늘의 복습" entries={due} empty="지금 복습할 문자가 없어요." />
        <section className="surface stack">
          <h2>최근 학습 오답</h2>
          {missed.length ? <><GlyphLine ids={missed} /><Link className="action" to="/study" state={{ ids: missed }}>다시 연습</Link></>
            : <p className="muted">최근 학습에 오답이 없어요.</p>}
        </section>
        <ReviewSection title="취약 문자" entries={weak} empty="반복 연습이 필요한 문자가 생기면 여기에 보여요." />
        {mistakeIds.length > 0 && <details className="surface">
          <summary>오답 노트 · {mistakeIds.length}자</summary>
          <ul className="mistake-list">{mistakeIds.map(id => <li key={id}>
            <span lang="ja">{kanaById.get(id)?.glyph}</span> <span className="muted">{mistakes.get(id)}회</span>
          </li>)}</ul>
          <Link className="action" to="/study" state={{ ids: mistakeIds }}>오답 문자 연습</Link>
        </details>}
        {fresh.length > 0 && <section className="surface stack"><h2>새 문자</h2>
          <GlyphLine ids={fresh} /><Link className="action" to="/study" state={{ ids: fresh }}>새 문자 연습</Link>
        </section>}
        <Link className="action primary" to="/study">자유 학습</Link>
      </div>}
    </section>
  )
}

function rate(attempts: Attempt[]) {
  return attempts.length ? `${Math.round(attempts.filter(attempt => isSuccess(attempt.result)).length / attempts.length * 100)}%` : '—'
}

export function DailyGoal({ attempts }: { attempts: readonly { answeredAt: number }[] }) {
  const [preferences] = usePreferences()
  const current = todayAttempts(attempts, useClock())
  return (
    <div className="goal surface">
      <div><strong>오늘의 목표</strong><span>{current} / {preferences.goal}회</span></div>
      <progress value={Math.min(current, preferences.goal)} max={preferences.goal} aria-label="오늘의 학습 목표" />
    </div>
  )
}

const scoreModes: { mode: VocabularyMode; title: string }[] = [
  { mode: 'memorize', title: '암기' }, { mode: 'meaning', title: '뜻 맞히기' }, { mode: 'match', title: '짝 맞추기' },
]

function VocabularyStatistics({ attempts, marks }: { attempts: VocabularyAttempt[]; marks: VocabularyBookmark[] }) {
  const scores = vocabularyScores(attempts)
  return <section className="surface stack" aria-labelledby="vocabulary-stats-title">
    <h2 id="vocabulary-stats-title">카테고리별 단어장 기록</h2>
    {attempts.length === 0 && <p className="muted">암기에서 응답하거나 단어장 게임을 하면 여기에 기록돼요.</p>}
    <table className="vocabulary-stats" aria-labelledby="vocabulary-stats-title">
      <thead><tr><th scope="col">카테고리</th>{scoreModes.map(({ mode, title }) => <th scope="col" key={mode}>{title}</th>)}</tr></thead>
      <tbody>{vocabularyGroups.map(category => {
        const count = markedVocabulary(category, marks).length
        return <tr key={category}>
        <th scope="row"><Link className="category-stats-link" to={`?category=${category}`}>
          {vocabularyCategories[category]}{count > 0 && <small>{count}개 표시</small>}
        </Link></th>
        {scoreModes.map(({ mode }) => {
          const score = scores.get(`${category}:${mode}`)
          return <td key={mode}>{score ? <>
            <strong>{mode === 'memorize' ? `${score.correct}/${score.total}` : `${Math.round(score.correct / score.total * 100)}%`}</strong>
            <small>{mode === 'memorize' ? '알아요' : `${score.total}회`}</small>
          </> : '—'}</td>
        })}
        </tr>
      })}</tbody>
    </table>
  </section>
}

function MarkedVocabulary({ category, marks }: { category: VocabularyCategory; marks: VocabularyBookmark[] }) {
  const [params, setParams] = useSearchParams()
  const [preferences] = usePreferences()
  const navigate = useNavigate()
  const requested = params.get('mark')
  const filter = requested === 'star' || requested === 'triangle' ? requested : undefined
  const entries = markedVocabulary(category, marks, filter)
  useEffect(() => { window.scrollTo(0, 0) }, [category])

  function start() {
    const words = entries.map(({ word }) => word)
    const requestedPrompt = preferences.memorizeSetup.prompt
    const prompt = requestedPrompt === 'audio' && distinctAudioCards(words).length !== words.length ? 'glyph' : requestedPrompt
    const memorySetup: MemorySetup = {
      topic: 'vocabulary', prompt, deck: memoryDeck(words, words.length, preferences.shuffleMemorizeCards),
      vocabularyCategories: [category],
    }
    void navigate('/memorize?session=1', { state: { memorySetup } })
  }

  return <section className="surface stack" aria-labelledby="marked-vocabulary-title">
    <div className="dialog-heading">
      <h2 id="marked-vocabulary-title">{vocabularyCategories[category]}</h2>
      <Link className="action" to="/stats">카테고리 통계</Link>
    </div>
    <div className="marked-filters" role="group" aria-label="표시 종류">
      {(['all', 'star', 'triangle'] as const).map(mark => <button key={mark} type="button" className="action" data-mark={mark}
        aria-pressed={(filter ?? 'all') === mark}
        onClick={() => setParams(mark === 'all' ? { category } : { category, mark }, { replace: true })}>
        {mark === 'all' ? '전체 표시' : `${vocabularyMarkLabels[mark].symbol} ${vocabularyMarkLabels[mark].text}`}
      </button>)}
    </div>
    {entries.length > 0 ? <>
      <button className="action primary" type="button" onClick={start}>이 단어만 다시 암기 ({entries.length}개)</button>
      <ul className="marked-word-list">
        {entries.map(({ word, mark }) => <li key={word.id}>
          <span className="word-mark" data-mark={mark} role="img"
            aria-label={vocabularyMarkLabels[mark].text}>{vocabularyMarkLabels[mark].symbol}</span>
          <strong lang="ja">{word.glyph}</strong><span>{word.meaning}</span>
        </li>)}
      </ul>
    </> : <p role="status" className="muted">이 조건에 표시한 단어가 없어요.</p>}
  </section>
}

export function StatsPage() {
  const history = useHistory()
  const [params] = useSearchParams()
  const [tab, setTab] = useState<'vocabulary' | 'kana'>('vocabulary')
  const selectedCategory = params.get('category')
  const category = selectedCategory && Object.hasOwn(vocabularyCategories, selectedCategory)
    ? selectedCategory as VocabularyCategory : undefined
  const [filter, setFilter] = useState<Skill>('glyph-to-reading')
  const objective = history.attempts.filter(attempt => attempt.source === 'objective')
  const self = history.attempts.filter(attempt => attempt.source === 'self-assessment')
  const found = new Map(history.progress.map(item => [item.key, item]))
  const studied = [...new Set(history.progress.map(item => item.kanaId))]
  const mastered = studied.filter(id => skills.every(skill => found.get(progressKey(id, skill))?.mastery === 5))
  const selected = history.progress.filter(item => item.skill === filter)
    .sort((a, b) => b.mastery - a.mastery || b.attempts - a.attempts)
  const groups = [
    ['짝 맞추기', 'match'], ['기억력', 'memory'], ['스피드', 'speed'], ['유사 문자', 'similar'], ['문자 변환', 'convert'],
  ] as const
  const speedScores = new Map<string, number>()
  for (const attempt of objective) {
    if (attempt.questionType === 'speed') {
      speedScores.set(attempt.sessionId, (speedScores.get(attempt.sessionId) ?? 0) + Number(isSuccess(attempt.result)))
    }
  }

  return (
    <section>
      <header className="page-intro"><h1>통계</h1><p>내 기기에 기록된 결과입니다.</p></header>
      {history.error && <p role="alert">{history.error}</p>}
      {history.loading ? <p role="status">학습 기록을 읽는 중…</p> : <div className="stack">
        <DailyGoal attempts={[...history.attempts, ...history.vocabularyAttempts]} />
        <div className="form-grid" role="group" aria-label="통계 범위">
          <button type="button" className="action" aria-pressed={tab === 'vocabulary'} onClick={() => setTab('vocabulary')}>단어장</button>
          <button type="button" className="action" aria-pressed={tab === 'kana'} onClick={() => setTab('kana')}>가나</button>
        </div>
        {tab === 'vocabulary' ? (category ? <MarkedVocabulary category={category} marks={history.vocabularyBookmarks} />
          : <VocabularyStatistics attempts={history.vocabularyAttempts} marks={history.vocabularyBookmarks} />) : <>
        <dl className="summary-grid">
          <div><dt>학습한 문자</dt><dd>{studied.length}자</dd></div>
          <div><dt>암기 완료</dt><dd>{mastered.length}자</dd></div>
          <div><dt>객관식·게임 정답률</dt><dd>{rate(objective)}</dd></div>
          <div><dt>카드에서 알고 있었음</dt><dd>{rate(self)}</dd></div>
        </dl>
        <section className="surface stack">
          <h2>문자별 숙련도</h2>
          <label>학습 능력<select value={filter} onChange={event => setFilter(event.target.value as Skill)}>
            {skills.map(skill => <option value={skill} key={skill}>{skillTitles[skill]}</option>)}
          </select></label>
          {selected.length ? <ul className="mastery-list">
            {selected.map(entry => <li key={entry.key}>
              <span lang="ja">{kanaById.get(entry.kanaId)?.glyph}</span>
              <progress value={entry.mastery} max={5} aria-label={`숙련도 ${entry.mastery}/5`} />
              <small>{entry.mastery}/5 · {entry.attempts}회</small>
            </li>)}
          </ul> : <p className="muted">이 학습 방식의 기록이 아직 없어요.</p>}
        </section>
        <section className="surface stack">
          <h2>게임 기록</h2>
          {speedScores.size > 0 && <p>60초 스피드 최고 기록 <strong>{Math.max(...speedScores.values())}개 정답</strong></p>}
          <dl className="plain-list">{groups.map(([label, mode]) => {
            const attempts = objective.filter(attempt => attempt.questionType === mode)
            return <div key={mode}><dt>{label}</dt><dd>{attempts.length}회 · {rate(attempts)}</dd></div>
          })}</dl>
        </section>
        </>}
      </div>}
    </section>
  )
}

export function SettingsPage() {
  const [preferences, update] = usePreferences()
  const voices = useJapaneseVoices()
  const speech = useSpeech()
  const [notice, setNotice] = useState('')
  const [backup, setBackup] = useState('')
  const [busy, setBusy] = useState(false)
  const confirm = useRef<HTMLDialogElement>(null)

  async function action(task: () => Promise<string>) {
    setBusy(true)
    try { setNotice(await task()) }
    catch (error) { setNotice(error instanceof Error ? error.message : '학습 기록을 처리할 수 없어요.') }
    finally { setBusy(false) }
  }

  return (
    <section>
      <header className="page-intro"><h1>설정</h1><p>화면, 일본어 음성, 내 기기의 학습 기록을 관리하세요.</p></header>
      <div className="stack">
        <section className="surface stack">
          <h2>화면과 학습</h2>
          <div className="form-grid">
            <label>화면 테마<select value={preferences.theme} onChange={event => update({ theme: event.target.value as typeof preferences.theme })}>
              <option value="light">밝게</option><option value="dark">어둡게</option><option value="system">기기 설정 따르기</option>
            </select></label>
            <label>발음 표기<select value={preferences.reading} onChange={event => update({ reading: event.target.value as typeof preferences.reading })}>
              <option value="korean">한글</option><option value="romaji">로마자</option><option value="both">둘 다</option>
            </select></label>
            <label>일본어 글꼴<select value={preferences.font} onChange={event => update({ font: event.target.value as typeof preferences.font })}>
              <option value="print">인쇄체</option><option value="school">교과서체 (Klee One)</option>
            </select></label>
            <label>하루 목표<select value={preferences.goal} onChange={event => update({ goal: Number(event.target.value) })}>
              {[10, 20, 30, 50, 100].map(goal => <option value={goal} key={goal}>{goal}회</option>)}
            </select></label>
          </div>
          <p className="kana-font-sample" lang="ja">さ き そ · シ ツ</p>
        </section>
        <section className="surface stack">
          <h2>일본어 음성</h2>
          <div className="form-grid">
            <label>음성<select value={voices.some(voice => voice.key === preferences.voice) ? preferences.voice : ''}
              onChange={event => update({ voice: event.target.value })}>
              <option value="">기본 일본어 음성</option>
              {voices.map((voice, index) => <option value={voice.key} key={`${voice.key}-${index}`}>{voice.name}</option>)}
            </select></label>
            <label>재생 속도<select value={preferences.rate} onChange={event => update({ rate: Number(event.target.value) })}>
              {[0.65, 0.85, 1, 1.2].map(rate => <option value={rate} key={rate}>{rate}배</option>)}
            </select></label>
          </div>
          <button className="action" type="button" disabled={speech.status === 'playing'} onClick={() => void speech.play('こんにちは')}>
            {speech.status === 'playing' ? '재생 중…' : '일본어 음성 시험'}
          </button>
          {speech.error && <p role="alert">{speech.error}</p>}
        </section>
        <section className="surface stack">
          <h2>내 암기 카드</h2>
          <div className="action-row">
            <Link className="action" to="/settings/cards/words">{customCardTitles.words}</Link>
            <Link className="action" to="/settings/cards/sentences">{customCardTitles.sentences}</Link>
          </div>
        </section>
        <section className="surface stack">
          <h2>백업과 학습 기록</h2>
          <p>학습 기록과 직접 추가한 카드를 JSON으로 옮길 수 있어요.</p>
          <div className="action-row">
            <button className="action" type="button" disabled={busy} onClick={() => void action(async () => {
              const data = await exportHistory()
              setBackup(data)
              const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
              const anchor = document.createElement('a')
              anchor.href = url
              anchor.download = 'kana-master-backup.json'
              anchor.click()
              window.setTimeout(() => URL.revokeObjectURL(url), 30000)
              return '백업 JSON을 준비했어요.'
            })}>JSON 내보내기</button>
            <label className="action file-picker">JSON 파일 가져오기<input type="file" accept=".json,application/json" disabled={busy}
              onChange={event => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void action(async () => `${await importHistory(await file.text())}개 항목을 가져왔어요.`)
              }} /></label>
            <button className="action danger" type="button" disabled={busy} onClick={() => confirm.current?.showModal()}>학습 기록 초기화</button>
          </div>
          <label>백업 JSON 복사 또는 붙여넣기<textarea rows={3} value={backup} onChange={event => setBackup(event.target.value)} /></label>
          <div className="action-row">
            <button className="action" type="button" disabled={!backup || busy} onClick={() => void action(async () => {
              await navigator.clipboard.writeText(backup)
              return '백업 JSON을 복사했어요.'
            })}>복사</button>
            <button className="action" type="button" disabled={!backup.trim() || busy} onClick={() => void action(async () =>
              `${await importHistory(backup)}개 항목을 가져왔어요.`)}>붙여넣은 기록 가져오기</button>
          </div>
          {notice && <p role="status">{notice}</p>}
        </section>
      </div>
      <p className="pronunciation-note">높낮이 데이터 · Kanjium (Uros O.) 및 위키낱말사전 기여자 · CC BY-SA 4.0</p>
      <dialog className="kana-dialog" ref={confirm} aria-labelledby="clear-title">
        <form method="dialog" className="stack">
          <h2 id="clear-title">학습 기록을 지울까요?</h2>
          <p>이 기기의 모든 응답과 숙련도가 지워집니다.</p>
          <div className="action-row">
            <button className="action" value="cancel">취소</button>
            <button className="action danger" value="erase" onClick={() => void action(async () => {
              await clearHistory()
              return '학습 기록을 초기화했어요.'
            })}>모든 학습 기록 삭제</button>
          </div>
        </form>
      </dialog>
    </section>
  )
}
