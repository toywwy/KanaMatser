import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { saveVocabularyAttempt } from './history'
import { searchVocabulary } from './memorize'
import { shuffle } from './study'
import { vocabularyPairs, vocabularyQuiz, type VocabularyAttempt, type VocabularyWord } from './vocabularyStudy'
import type { VocabularyCategory } from './data/vocabulary'

type Mode = 'meaning' | 'match'
type RecordAnswer = (word: VocabularyWord, correct: boolean) => void

function GameResult({ correct, attempts, restart }: { correct: number; attempts: number; restart: () => void }) {
  return <div className="surface stack">
    <h2>게임 결과</h2>
    <p role="status">{attempts}회 시도 · {correct}회 정답</p>
    <button type="button" className="action primary" onClick={restart}>다시 하기</button>
    <Link className="action" to="/stats">카테고리별 통계 보기</Link>
  </div>
}

function MeaningGame({ pool, record, restart }: { pool: VocabularyWord[]; record: RecordAnswer; restart: () => void }) {
  const [questions] = useState(() => vocabularyQuiz(pool))
  const [position, setPosition] = useState(0)
  const [choice, setChoice] = useState<string>()
  const [correct, setCorrect] = useState(0)
  const recorded = useRef(false)
  const question = questions[position]

  if (!question) return <GameResult attempts={questions.length} correct={correct} restart={restart} />

  function answer(meaning: string) {
    if (recorded.current) return
    recorded.current = true
    const hit = meaning === question.word.meaning
    record(question.word, hit)
    setChoice(meaning)
    if (hit) setCorrect(previous => previous + 1)
  }

  return <div className="stack">
    <p className="muted">{position + 1} / {questions.length}문제 · 정답 {correct}개</p>
    <div className="surface exercise-prompt"><strong lang="ja">{question.word.glyph}</strong></div>
    <div className="choice-grid">{question.choices.map(meaning => <button key={meaning} type="button"
      className={`action choice ${choice === undefined ? '' : meaning === question.word.meaning ? 'choice-correct'
        : meaning === choice ? 'choice-incorrect' : ''}`}
      disabled={choice !== undefined} onClick={() => answer(meaning)}>{meaning}</button>)}</div>
    {choice !== undefined && <div className="surface stack">
      <p role="status">{choice === question.word.meaning ? '정답이에요.' : `정답은 ‘${question.word.meaning}’이에요.`}</p>
      <button type="button" className="action primary" onClick={() => {
        if (!recorded.current) return
        recorded.current = false
        setPosition(position + 1)
        setChoice(undefined)
      }}>{position + 1 === questions.length ? '결과 보기' : '다음'}</button>
    </div>}
  </div>
}

function MatchingGame({ pool, record, restart }: { pool: VocabularyWord[]; record: RecordAnswer; restart: () => void }) {
  const [cards] = useState(() => shuffle(vocabularyPairs(pool).flatMap(word => [
    { word, lang: 'ja', value: word.glyph }, { word, lang: 'ko', value: word.meaning },
  ])))
  const [open, setOpen] = useState<number[]>([])
  const [matched, setMatched] = useState<number[]>([])
  const [attempts, setAttempts] = useState(0)
  const [feedback, setFeedback] = useState('카드를 뒤집어 일본어와 뜻의 짝을 찾아 보세요.')
  const timer = useRef<number | undefined>(undefined)
  const locked = useRef(false)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function flip(index: number) {
    if (locked.current || open.includes(index) || matched.includes(index)) return
    setOpen([...open, index])
    const first = open[0]
    if (first === undefined) return
    locked.current = true
    const correct = cards[first].word.id === cards[index].word.id
    record(cards[first].word, correct)
    setAttempts(previous => previous + 1)
    setFeedback(correct ? '짝을 찾았어요.' : '서로 다른 카드예요.')
    if (correct) setMatched(previous => [...previous, first, index])
    timer.current = window.setTimeout(() => {
      setOpen([])
      locked.current = false
    }, correct ? 300 : 950)
  }

  if (matched.length === cards.length) return <GameResult attempts={attempts} correct={matched.length / 2} restart={restart} />
  return <div className="stack">
    <p role="status">{feedback} · {matched.length / 2}/{cards.length / 2}쌍</p>
    <div className="memory-grid vocabulary-match-grid">{cards.map(({ word, lang, value }, index) => {
      const visible = open.includes(index) || matched.includes(index)
      return <button type="button" className="action choice memory-card" key={`${word.id}-${lang}`}
        disabled={matched.includes(index) || open.length > 1}
        aria-label={visible ? `카드 ${index + 1} ${value}` : `닫힌 카드 ${index + 1}`}
        onClick={() => flip(index)}>
        <span lang={visible ? lang : undefined}>{visible ? value : '?'}</span>
        {matched.includes(index) && <small>완료</small>}
      </button>
    })}</div>
  </div>
}

export function VocabularyGame({ mode, categories }: { mode: Mode; categories: VocabularyCategory[] }) {
  const pool = useMemo(() => searchVocabulary(categories, ''), [categories])
  const [round, setRound] = useState(0)
  const [failed, setFailed] = useState<VocabularyAttempt[]>([])
  const [saving, setSaving] = useState(false)
  const restart = () => setRound(previous => previous + 1)

  function record(word: VocabularyWord, correct: boolean) {
    const attempt = { id: crypto.randomUUID(), wordId: word.id, category: word.category, mode, correct, answeredAt: Date.now() }
    void saveVocabularyAttempt(attempt).catch(() => setFailed(previous => [...previous, attempt]))
  }

  async function retry() {
    setSaving(true)
    const results = await Promise.allSettled(failed.map(saveVocabularyAttempt))
    const saved = new Set(failed.filter((_, index) => results[index].status === 'fulfilled').map(attempt => attempt.id))
    setFailed(previous => previous.filter(attempt => !saved.has(attempt.id)))
    setSaving(false)
  }

  return <>
    {mode === 'meaning' ? <MeaningGame key={round} pool={pool} record={record} restart={restart} />
      : <MatchingGame key={round} pool={pool} record={record} restart={restart} />}
    {failed.length > 0 && <div className="surface stack">
      <p role="alert">{failed.length}개의 게임 결과를 저장하지 못했어요.</p>
      <button type="button" className="action" disabled={saving} onClick={() => void retry()}>다시 저장</button>
    </div>}
  </>
}
