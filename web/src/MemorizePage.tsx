import { useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { vocabularyCategories, vocabularyGroups, type VocabularyCategory } from './data/vocabulary'
import { saveAttempt, saveVocabularyAttempt, useCustomCards, useVocabularyBookmarks } from './history'
import { customCardTitles } from './customCards'
import {
  countingMemoryPool, distinctAudioCards, markMemoryCard, memoryDeck, memoryPool, memoryReading, memorySpeechText, memorySwipe, memoryTap, memoryTopics,
  parseVocabularyCategories, searchVocabulary, spokenMeaning, startMemoryRound,
  type MemorizeSettings, type MemoryItem, type MemoryPrompt, type MemorySetup, type MemoryTopic,
} from './memorize'
import { useSpeech } from './speech'
import { isAndroid, useAndroidAutoplay, useAudioOutputChange, useScreenOn } from './autoplayPlatform'
import { usePreferences } from './preferences'
import { CountingCatalog } from './CountingCatalog'
import { countingLessons } from './data/counting'
import { ExampleLine } from './ExampleLine'
import { PitchAccent } from './PitchAccent'
import type { Attempt } from './study'
import { VocabularyCategoryPicker } from './VocabularyCategoryPicker'
import { VocabularyMarkButton } from './VocabularyMarkButton'
import { vocabularyById, type VocabularyAttempt, type VocabularyMark } from './vocabularyStudy'

const isKanaTopic = (topic: MemoryTopic) => topic === 'hiragana' || topic === 'katakana'
type MemoryFeedback = 'known' | 'unknown'

function CardExample({ item, prompt, shown, showReading = shown, heading = '예문' }: {
  item: MemoryItem; prompt: MemoryPrompt; shown: boolean; showReading?: boolean; heading?: string
}) {
  const japanese = item.example.japanese && <ExampleLine text={item.example.japanese}
    highlight={item.kanaId ? item.glyph : undefined} showReading={showReading} />
  const korean = item.example.korean && <p className="muted" lang="ko">{item.example.korean}</p>
  const first = prompt === 'glyph' ? japanese : korean
  const second = prompt === 'glyph' ? korean : japanese
  if (!first && !(shown && second)) return null
  return <aside className="surface memorize-example" aria-label={heading}>
    <h2>{heading}</h2>
    {first}{shown && second}
  </aside>
}

function MemoryCard({ item, topic, prompt, feedback, priorGrade, previous, next, grade, finish, referenceOpen, mark }: {
  item: MemoryItem
  topic: MemoryTopic
  prompt: MemoryPrompt
  feedback: MemoryFeedback | null
  priorGrade?: boolean
  previous?: () => void
  next?: () => void
  grade: (known: boolean, heard: boolean, shownAt: number, answerWasShown: boolean, pronunciation: Promise<boolean>) => void
  finish: () => void
  referenceOpen: boolean
  mark: VocabularyMark
}) {
  const speech = useSpeech()
  const stopSpeech = useEffectEvent(speech.stop)
  const [preferences, updatePreferences] = usePreferences()
  const [revealed, reveal] = useState(false)
  const [heard, setHeard] = useState(false)
  const [showGlyph, setShowGlyph] = useState(false)
  const [shownAt] = useState(() => Date.now())
  const origin = useRef<{ x: number; y: number; id: number } | null>(null)
  const moved = useRef(false)
  const submitted = useRef(false)
  const cardButton = useRef<HTMLButtonElement>(null)
  const audioButton = useRef<HTMLButtonElement>(null)
  const audioPrompt = prompt === 'audio' && !showGlyph
  const ready = !audioPrompt || heard || priorGrade !== undefined
  const canGrade = ready && feedback === null
  const autoShow = preferences.showMemorizeAnswers
  const shown = revealed || autoShow || feedback !== null || priorGrade !== undefined
  const border = feedback ?? (priorGrade === undefined ? undefined : priorGrade ? 'known' : 'unknown')
  useEffect(() => {
    const firstControl = audioPrompt ? audioButton : cardButton
    firstControl.current?.focus({ preventScroll: true })
  }, [audioPrompt])
  useEffect(() => { if (referenceOpen) stopSpeech() }, [referenceOpen])

  function showAnswer() {
    if (!ready || shown) return
    reveal(true)
    cardButton.current?.focus({ preventScroll: true })
  }

  function classify(known: boolean) {
    if (!canGrade || submitted.current) return
    submitted.current = true
    grade(known, audioPrompt && heard, shownAt, shown, speech.play(memorySpeechText(item)))
  }

  function pointerStart(event: PointerEvent<HTMLButtonElement>) {
    if (!canGrade || event.button !== 0 || !event.isPrimary) return
    origin.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
    moved.current = false
    // Capture only after movement so a tap preserves native button activation.
  }

  function pointerMove(event: PointerEvent<HTMLButtonElement>) {
    const start = origin.current
    if (!start || start.id !== event.pointerId) return
    const x = event.clientX - start.x
    const y = event.clientY - start.y
    if (Math.max(Math.abs(x), Math.abs(y)) < 8) return
    moved.current = true
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId)
  }

  function clearDrag() {
    origin.current = null
  }

  function pointerEnd(event: PointerEvent<HTMLButtonElement>) {
    const start = origin.current
    if (!start || start.id !== event.pointerId) return
    const mark = memorySwipe(event.clientX - start.x, event.clientY - start.y)
    clearDrag()
    if (mark !== undefined) {
      moved.current = true
      classify(mark)
    }
  }

  const displayJapanese = shown || prompt === 'glyph' || showGlyph
  const showAudioButton = prompt !== 'meaning' || shown
  const cardText = displayJapanese
    ? item.glyph
    : prompt === 'meaning' ? item.meaning : heard ? '소리를 떠올려 보세요' : '먼저 음성을 들어 보세요'
  return (
    <div className="memorize-play">
      <div className="memorize-scroll">
        <div className="memorize-content">
          <div className="memorize-gesture" data-feedback={border}>
            {topic === 'vocabulary' && <VocabularyMarkButton wordId={item.id} mark={mark} disabled={feedback !== null} />}
            <button ref={cardButton} type="button"
              className={`surface flashcard memorize-card ${topic === 'sentences' ? 'memorize-sentence' : ''}`}
              disabled={!canGrade} aria-expanded={shown}
              onClick={event => {
                if (submitted.current || (event.detail !== 0 && moved.current)) return
                if (event.detail === 0) {
                  showAnswer()
                  return
                }
                const rect = event.currentTarget.getBoundingClientRect()
                const mark = memoryTap((event.clientX - rect.left) / rect.width)
                if (mark === undefined) showAnswer()
                else classify(mark)
              }}
              onPointerDown={pointerStart} onPointerMove={pointerMove} onPointerUp={pointerEnd}
              onPointerCancel={clearDrag}
              onLostPointerCapture={event => {
                if (event.target === event.currentTarget) clearDrag()
              }}
              onKeyDown={event => {
                if (['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(event.key)) {
                  event.preventDefault()
                  if (!event.repeat) classify(event.key === 'ArrowLeft' || event.key === 'ArrowRight')
                }
              }}>
              <span className={`memorize-face${shown ? ' memorize-answer' : ''}`} aria-live="polite">
                <strong lang={displayJapanese ? 'ja' : 'ko'}>{cardText}</strong>
                {shown && !item.kanaId && <PitchAccent glyph={item.glyph} romaji={item.romaji} reading={item.kana} />}
                {shown ? memoryReading(item) && <span className="exercise-answer">{memoryReading(item)}</span>
                  : <span className="exercise-answer">{ready ? '가운데를 눌러 정답 보기' : '오른쪽 위 버튼으로 발음 듣기'}</span>}
                {shown && !!item.alternateReadings?.length && <small lang="ja">{item.alternateReadings.join('・')}</small>}
                {shown && item.meaning && <span>{item.meaning}</span>}
              </span>
            </button>
            {showAudioButton && <button ref={audioButton} type="button" className="action memorize-audio-button"
              aria-label={speech.status === 'playing' ? '일본어 발음 재생 중' : '일본어 발음 듣기'}
              disabled={speech.status === 'playing' || feedback !== null} onClick={async () => {
                if (await speech.play(memorySpeechText(item))) setHeard(true)
              }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M11 5L6 9H3v6h3l5 4V5ZM15 9a4 4 0 0 1 0 6m2.8-8.8a8 8 0 0 1 0 11.6" />
              </svg>
            </button>}
            <span className="memorize-feedback" aria-live="polite">
              {border === 'known' ? '알아요' : border === 'unknown' ? '몰라요' : ''}
            </span>
          </div>
          {speech.error && <div className="action-row">
            <p role="alert">{speech.error}</p>
            {audioPrompt && !heard && <button type="button" className="action" onClick={() => setShowGlyph(true)}>
              글자로 보고 계속
            </button>}
          </div>}
          <CardExample item={item} prompt={prompt} shown={shown} heading={topic === 'counting' ? '단원 예문' : undefined} />
        </div>
      </div>
      <div className="memorize-controls" role="group" aria-label="암기 카드 조작">
        <button type="button" className="action" onClick={previous} disabled={!previous || feedback !== null}>← 이전 카드</button>
        <button type="button" className="action" onClick={next} disabled={!next || feedback !== null}>다음 카드 →</button>
        <button type="button" className="action" disabled={!canGrade} onClick={() => classify(false)}>몰라요</button>
        <button type="button" className="action primary" disabled={!canGrade} onClick={() => classify(true)}>알아요</button>
        <button type="button" className="action" onClick={finish}>여기서 마치기</button>
        <button type="button" className="action memorize-toggle" role="switch" aria-checked={autoShow} onClick={() => {
          if (autoShow) reveal(true)
          updatePreferences({ showMemorizeAnswers: !autoShow })
        }}>
          정답 표시 <span className="memorize-toggle-track" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

type CardAttempt = Attempt | VocabularyAttempt

function MemoryRun({ setup, reset, referenceOpen }: { setup: MemorySetup; reset: () => void; referenceOpen: boolean }) {
  const [round, setRound] = useState(() => startMemoryRound(setup.deck))
  const [sessionId] = useState(() => crypto.randomUUID())
  const [ended, end] = useState(false)
  const [unsaved, setUnsaved] = useState<CardAttempt[]>([])
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<MemoryFeedback | null>(null)
  const [shownPosition, setShownPosition] = useState(0)
  const [advanceTo, setAdvanceTo] = useState<number>()
  const bookmarks = useVocabularyBookmarks(setup.topic === 'vocabulary')
  const attempts = useRef(new Map<string, CardAttempt>())
  const timer = useRef<number | undefined>(undefined)
  const item = round.cards[shownPosition]
  const playing = !!item && !ended
  const waiting = !!round.missed.length && !ended
  const remaining = round.cards.filter((_, index) => round.grades[index] !== true)
  useEffect(() => () => {
    window.clearTimeout(timer.current)
    timer.current = undefined
  }, [])
  useEffect(() => {
    if (referenceOpen || advanceTo === undefined) return
    const advance = window.setTimeout(() => {
      setFeedback(null)
      setShownPosition(advanceTo)
      setAdvanceTo(undefined)
    })
    return () => window.clearTimeout(advance)
  }, [advanceTo, referenceOpen])

  async function persist(attempt: CardAttempt) {
    let failed = false
    try {
      if ('wordId' in attempt) await saveVocabularyAttempt(attempt)
      else await saveAttempt(attempt, { replace: true })
    } catch {
      failed = true
    }
    if (attempts.current.get(attempt.id) !== attempt) return
    setUnsaved(previous => {
      const others = previous.filter(saved => saved.id !== attempt.id)
      return failed ? [...others, attempt] : others
    })
  }

  function grade(known: boolean, heard: boolean, shownAt: number, answerWasShown: boolean, pronunciation: Promise<boolean>) {
    const now = Date.now()
    const id = `${sessionId}:${round.number}:${shownPosition}`
    const original = attempts.current.get(id)
    if (item.kanaId) {
      const attempt: Attempt = {
        ...(original && 'kanaId' in original ? original : {
          id,
          sessionId,
          kanaId: item.kanaId,
          questionType: heard ? 'audio-card' : 'glyph-card',
          skill: heard ? 'audio-to-glyph' : 'glyph-to-reading',
          source: 'self-assessment',
          responseMs: Math.min(86_400_000, Math.max(0, now - shownAt)),
          answeredAt: now,
          isRetry: round.number > 1,
        }),
        result: known ? 'known' : 'unknown',
        rating: known ? 'good' : 'again',
      }
      attempts.current.set(id, attempt)
      void persist(attempt)
    } else if (setup.topic === 'vocabulary') {
      const word = vocabularyById.get(item.id)
      if (word) {
        const attempt: VocabularyAttempt = {
          id, wordId: word.id, category: word.category, mode: 'memorize', correct: known,
          answeredAt: original?.answeredAt ?? now,
        }
        attempts.current.set(id, attempt)
        void persist(attempt)
      }
    }
    const updated = markMemoryCard(round, known, shownPosition)
    setRound(updated)
    setFeedback(known ? 'known' : 'unknown')
    const transition = window.setTimeout(async () => {
      await pronunciation
      if (timer.current !== transition) return
      timer.current = undefined
      const next = shownPosition + 1
      const justCompleted = round.position !== round.cards.length && updated.position === round.cards.length
      setAdvanceTo(justCompleted || next >= round.cards.length ? updated.position : next)
    }, answerWasShown ? 280 : 700)
    timer.current = transition
  }

  function finish() {
    window.clearTimeout(timer.current)
    timer.current = undefined
    setFeedback(null)
    setAdvanceTo(undefined)
    end(true)
  }

  async function retrySave() {
    setSaving(true)
    await Promise.all(unsaved.filter(attempt => attempts.current.get(attempt.id) === attempt).map(persist))
    setSaving(false)
  }

  return (
    <section className={playing ? 'memorize-active' : undefined}>
      <header className="page-intro">
        <h1>{memoryTopics[setup.topic]} 암기 카드</h1>
        {playing && <p role="status">
          {round.number}라운드 · {shownPosition + 1} / {round.cards.length} ·
          {' '}<span data-missed={round.missed.length > 0}>틀림 {round.missed.length}개</span>
        </p>}
      </header>
      {unsaved.length > 0 && <div className="action-row">
        <p role="alert">{unsaved.length}개의 암기 응답을 저장하지 못했어요.</p>
        <button type="button" className="action" disabled={saving} onClick={() => void retrySave()}>저장 다시 시도</button>
      </div>}
      {playing ? <MemoryCard key={`${round.number}:${shownPosition}`} item={item} topic={setup.topic}
        prompt={setup.prompt} feedback={feedback} grade={grade} finish={finish}
        referenceOpen={referenceOpen} priorGrade={round.grades[shownPosition]}
        mark={bookmarks.find(entry => entry.wordId === item.id)?.mark ?? 'none'}
        previous={shownPosition > 0 ? () => setShownPosition(shownPosition - 1) : undefined}
        next={shownPosition + 1 < round.cards.length || round.position === round.cards.length
          ? () => setShownPosition(shownPosition + 1) : undefined} /> : <div className="surface stack">
        <h2>{waiting ? `${round.number}라운드 완료` : '암기 결과'}</h2>
        <p role="status">알아요 {round.known}개 · 남은 카드 {remaining.length}개</p>
        {remaining.length > 0 && <p className="glyph-line" lang="ja">{remaining.map(card => card.glyph).join(' · ')}</p>}
        {waiting && <button type="button" className="action primary"
          onClick={() => {
            setRound(startMemoryRound(round.missed, round.number + 1, round.known))
            setShownPosition(0)
          }}>
          몰랐던 카드 {round.missed.length}개 다시 보기
        </button>}
        <div className="action-row">
          <button type="button" className="action" onClick={() => {
            end(false)
            setShownPosition(Math.min(shownPosition, round.cards.length - 1))
          }}>← 이전 카드</button>
          {waiting && <button type="button" className="action" onClick={() => end(true)}>여기서 마치기</button>}
          <button type="button" className="action" onClick={reset}>새 암기 시작</button>
          {setup.topic === 'vocabulary' && <Link className="action" to={`/games?category=${encodeURIComponent(
            (setup.vocabularyCategories ?? []).join(','),
          )}`}>이 카테고리로 게임</Link>}
        </div>
      </div>}
    </section>
  )
}

const autoplayDelays = [1, 2, 3, 5, 10]

function AutoplayCard({ item, prompt, topic, alwaysShow }: {
  item: MemoryItem
  prompt: MemoryPrompt
  topic: MemoryTopic
  alwaysShow: boolean
}) {
  const [revealed, setRevealed] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const shown = alwaysShow || revealed
  const showJapanese = shown || prompt === 'glyph'
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function reveal() {
    setRevealed(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setRevealed(false), 2000)
  }

  return <div className="memorize-content">
    <button type="button" disabled={alwaysShow} aria-expanded={shown} onClick={reveal}
      className={`surface flashcard memorize-card memorize-autoplay-card ${topic === 'sentences' ? 'memorize-sentence' : ''}`}>
      <span className="memorize-face">
        <strong lang={showJapanese ? 'ja' : 'ko'}>
          {showJapanese ? item.glyph : prompt === 'meaning' ? item.meaning : '발음을 들어 보세요'}
        </strong>
        {shown ? <>
          {!item.kanaId && <PitchAccent glyph={item.glyph} romaji={item.romaji} reading={item.kana} />}
          {memoryReading(item) && <span className="exercise-answer">{memoryReading(item)}</span>}
          {!!item.alternateReadings?.length && <small lang="ja">{item.alternateReadings.join('・')}</small>}
          {item.meaning && <span>{item.meaning}</span>}
        </> : <span className="exercise-answer">눌러서 정답 보기</span>}
      </span>
    </button>
    <CardExample item={item} prompt={prompt} shown={shown} heading={topic === 'counting' ? '단원 예문' : undefined} />
  </div>
}

function MemoryAutoplay({ setup, reset, referenceOpen }: { setup: MemorySetup; reset: () => void; referenceOpen: boolean }) {
  const [preferences, updatePreferences] = usePreferences()
  const [webIndex, setIndex] = useState(0)
  const [webPhase, setPhase] = useState<'speaking' | 'waiting' | 'paused' | 'complete'>('speaking')
  const speech = useSpeech()
  const { autoplayDelaySeconds, showAutoplayAnswers, readVocabularyMeaning, loopAutoplay } = preferences
  const background = isAndroid && preferences.backgroundAutoplay
  const readMeaning = setup.topic === 'vocabulary' || setup.topic === 'counting' ? readVocabularyMeaning : showAutoplayAnswers
  const options = useMemo(() => ({
    delayMs: autoplayDelaySeconds * 1000, rate: preferences.rate, voice: preferences.voice, readMeaning, loop: loopAutoplay,
  }), [autoplayDelaySeconds, preferences.rate, preferences.voice, readMeaning, loopAutoplay])
  const recordings = useMemo(() => setup.deck.map(card => ({
    glyph: card.glyph, spoken: memorySpeechText(card), meaning: spokenMeaning(card.meaning ?? ''),
  })), [setup.deck])
  const { state: android, control } = useAndroidAutoplay(background, recordings, options)
  const index = background ? android.index : webIndex
  const phase = background ? (android.phase === 'stopped' ? 'complete' : android.phase) : webPhase
  const error = background ? android.error : speech.error
  const item = setup.deck[index]
  const spokenText = memorySpeechText(item)
  const last = index === setup.deck.length - 1
  const play = useEffectEvent(speech.play)
  const stopSpeech = useEffectEvent(speech.stop)
  const playAnswer = useEffectEvent(async (meaning?: string) => {
    if (!readMeaning || !meaning) return
    const aloud = spokenMeaning(meaning)
    if (aloud) await speech.play(aloud, 'ko-KR')
  })
  const playing = phase === 'speaking' || phase === 'waiting'
  const pauseForReference = useRef(false)
  const audioRouteChecking = useRef(false)
  const [checkingAudioRoute, setCheckingAudioRoute] = useState(false)
  const controlReference = useEffectEvent(control)
  useScreenOn(preferences.keepAutoplayScreenOn && playing && !referenceOpen)
  useAudioOutputChange(({ change }) => {
    if (change === 'speaker') pauseForReference.current = false
    if (background) return
    if (change === 'checking' ? !playing : !audioRouteChecking.current) return
    audioRouteChecking.current = change === 'checking'
    setCheckingAudioRoute(audioRouteChecking.current)
    if (playing && change !== 'external') {
      speech.stop()
      if (change === 'speaker') setPhase('paused')
    }
  })

  useEffect(() => {
    if (background || referenceOpen || checkingAudioRoute || phase !== 'speaking') return
    let active = true
    void Promise.resolve().then(() => active && !audioRouteChecking.current && play(spokenText)).then(async played => {
      if (active && !audioRouteChecking.current && played) await playAnswer(item.meaning)
      if (active && !audioRouteChecking.current) setPhase(current => current === 'speaking' ? (played ? 'waiting' : 'paused') : current)
    })
    return () => { active = false }
  }, [background, checkingAudioRoute, index, spokenText, item.meaning, phase, referenceOpen])

  useEffect(() => {
    if (!background) {
      if (referenceOpen) stopSpeech()
    } else if (referenceOpen && playing && !pauseForReference.current) {
      pauseForReference.current = true
      controlReference('pause')
    } else if (!referenceOpen && pauseForReference.current) {
      pauseForReference.current = false
      controlReference('play')
    }
  }, [background, playing, referenceOpen])

  useEffect(() => {
    if (background || referenceOpen || checkingAudioRoute || phase !== 'waiting') return
    const timer = window.setTimeout(() => {
      if (audioRouteChecking.current) return
      if (last && !loopAutoplay) setPhase('complete')
      else {
        setIndex(last ? 0 : index + 1)
        setPhase('speaking')
      }
    }, autoplayDelaySeconds * 1000)
    return () => window.clearTimeout(timer)
  }, [autoplayDelaySeconds, background, checkingAudioRoute, index, last, loopAutoplay, phase, referenceOpen])

  function move(delta: number) {
    if (background) { control(delta < 0 ? 'previous' : 'next'); return }
    speech.stop()
    setPhase(playing ? 'speaking' : 'paused')
    setIndex(index + delta)
  }

  function togglePlayback() {
    if (background) { control(playing ? 'pause' : 'play'); return }
    if (playing) {
      speech.stop()
      setPhase('paused')
    } else {
      if (phase === 'complete') setIndex(0)
      setPhase('speaking')
    }
  }

  return <section className="memorize-active">
    <header className="page-intro">
      <h1>{memoryTopics[setup.topic]} 자동 재생</h1>
      <p role="status">{index + 1} / {setup.deck.length} · {phase === 'complete' ? '재생 완료'
        : phase === 'paused' ? '일시정지' : phase === 'speaking' ? '발음 재생 중' : '자동 재생 중'}</p>
    </header>
    <div className="memorize-play">
      <div className="memorize-scroll">
        <AutoplayCard key={item.id} item={item} prompt={setup.prompt} topic={setup.topic} alwaysShow={showAutoplayAnswers} />
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="memorize-controls" role="group" aria-label="자동 재생 조작">
        <button type="button" className="action" onClick={() => move(-1)} disabled={index === 0}>← 이전 카드</button>
        <button type="button" className="action" onClick={() => move(1)} disabled={last}>다음 카드 →</button>
        <label className="action memorize-delay">넘기는 시간
          <select value={autoplayDelaySeconds} onChange={event => updatePreferences({ autoplayDelaySeconds: Number(event.target.value) })}>
            {autoplayDelays.map(delay => <option key={delay} value={delay}>{delay}초</option>)}
          </select>
        </label>
        <button type="button" className="action primary" onClick={togglePlayback}>
          {playing ? '일시정지' : error ? '재생 다시 시도' : phase === 'complete' ? '처음부터 재생' : '재생 계속'}
        </button>
        <button type="button" className="action" onClick={reset}>여기서 마치기</button>
        <button type="button" className="action memorize-toggle" role="switch" aria-checked={showAutoplayAnswers}
          onClick={() => updatePreferences({ showAutoplayAnswers: !showAutoplayAnswers })}>
          정답 보기 <span className="memorize-toggle-track" aria-hidden="true" />
        </button>
      </div>
    </div>
  </section>
}

function VocabularyList({ prompt, start, close }: {
  prompt: MemoryPrompt
  start: (items: readonly MemoryItem[], categories: VocabularyCategory[]) => void
  close: () => void
}) {
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [preferences, updatePreferences] = usePreferences()
  const { showVocabularyJapanese: showJapanese, showVocabularyMeaning: showMeaning } = preferences
  const showDetails = showJapanese || showMeaning
  const showBoth = showJapanese && showMeaning
  const category = params.get('category')
  const query = params.get('q') ?? ''
  const [expanded, setExpanded] = useState<string>()
  const [spoken, setSpoken] = useState<string>()
  const speech = useSpeech()
  const categories = useMemo(() => parseVocabularyCategories(category), [category])
  const items = useMemo(() => searchVocabulary(categories, query), [categories, query])
  const deck = prompt === 'audio' ? distinctAudioCards(items) : items

  useEffect(() => { window.scrollTo(0, 0) }, [])

  function changeFilter(name: 'category' | 'q', value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true, state: location.state })
  }

  return <section>
    <header className="page-intro">
      <h1>기초 일본어 단어장 목록</h1>
      <button className="action" type="button" onClick={close}>← 암기 설정</button>
    </header>
    <div className="surface stack">
      <div className="form-grid vocabulary-list-filters">
        <VocabularyCategoryPicker categories={categories}
          update={selected => changeFilter('category', selected.join(','))} />
        <label>단어 검색<input type="search" className="answer-input" value={query}
          placeholder="학교, がっこう, gakkou" onChange={event => changeFilter('q', event.target.value)} /></label>
      </div>
      <div className="action-row" role="group" aria-label="목록 표시">
        <button type="button" className="action memorize-toggle" role="switch" aria-checked={showJapanese}
          onClick={() => updatePreferences({ showVocabularyJapanese: !showJapanese })}>
          일본어 표시 <span className="memorize-toggle-track" aria-hidden="true" />
        </button>
        <button type="button" className="action memorize-toggle" role="switch" aria-checked={showMeaning}
          onClick={() => updatePreferences({ showVocabularyMeaning: !showMeaning })}>
          뜻 표시 <span className="memorize-toggle-track" aria-hidden="true" />
        </button>
      </div>
      <div className="action-row vocabulary-list-actions">
        <p role="status">{items.length ? `${items.length}개 단어` : '검색 결과가 없어요.'}</p>
        <button type="button" className="action primary" disabled={!deck.length} onClick={() => start(deck, categories)}>
          이 범위로 암기 시작{deck.length > 0 ? ` (${deck.length}개)` : ''}
        </button>
      </div>
      {speech.error && <p role="alert">{speech.error}</p>}
    </div>
    <div className="stack vocabulary-list">
      {vocabularyGroups.map(key => {
        const group = items.filter(item => item.category === key)
        if (!group.length) return null
        return <section key={key} className="surface vocabulary-group" aria-labelledby={`vocabulary-${key}`}>
          <h2 id={`vocabulary-${key}`}>{vocabularyCategories[key]}</h2>
          <ul>
            {group.map((item, index) => {
              const open = expanded === item.id
              const playing = spoken === item.id && speech.status === 'playing'
              return <li key={item.id} className="vocabulary-entry">
                {showDetails ? <button type="button" className={showBoth ? 'vocabulary-summary bilingual' : 'vocabulary-summary'}
                  aria-expanded={open} onClick={() => setExpanded(open ? undefined : item.id)}>
                  {showJapanese && <strong lang="ja">{item.glyph}</strong>}
                  {showMeaning && <span>{item.meaning}</span>}
                  <span className="vocabulary-chevron" aria-hidden="true">{open ? '⌃' : '⌄'}</span>
                </button> : <div className="vocabulary-summary"><span>{index + 1}번 단어</span></div>}
                <button type="button" className="action vocabulary-audio" disabled={playing}
                  aria-label={`${showJapanese ? item.glyph : `${index + 1}번 단어`} ${playing ? '발음 재생 중' : '발음 듣기'}`}
                  onClick={() => { setSpoken(item.id); void speech.play(memorySpeechText(item)) }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
                    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M11 5L6 9H3v6h3l5 4V5ZM15 9a4 4 0 0 1 0 6m2.8-8.8a8 8 0 0 1 0 11.6" />
                  </svg>
                </button>
                {open && showDetails && <div className="vocabulary-detail">
                  {showJapanese && <>
                    {item.kana !== item.glyph && <p lang="ja">{item.kana}</p>}
                    <p>{memoryReading(item)}</p>
                    <PitchAccent glyph={item.glyph} romaji={item.romaji} />
                  </>}
                  <CardExample item={item} prompt={showJapanese ? 'glyph' : 'meaning'} shown={showBoth} showReading={showJapanese} />
                </div>}
              </li>
            })}
          </ul>
        </section>
      })}
    </div>
  </section>
}

export function MemorizePage({ referenceOpen = false }: { referenceOpen?: boolean }) {
  const [preferences, updatePreferences] = usePreferences()
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as { memorySetup?: MemorySetup; fromSetup?: boolean } | null
  const setup = state?.memorySetup
  const params = new URLSearchParams(location.search)
  const view = params.get('view')
  const showingList = view === 'vocabulary'
  const { topic, prompt, extended, category, count, vocabularyCount, countingCount, countingLesson, customOnly = false } = preferences.memorizeSetup
  const categories = parseVocabularyCategories(category)
  const isVocabulary = topic === 'vocabulary'
  const isCounting = topic === 'counting'
  const hasPersonalCards = topic === 'words' || topic === 'sentences'
  const { cards, loading: cardsLoading, error: cardsError } = useCustomCards(hasPersonalCards && !setup)
  const pool = useMemo(() => memoryPool(topic, prompt, extended, category, countingLesson, cards, customOnly),
    [topic, prompt, extended, category, countingLesson, cards, customOnly])
  const currentCount = isCounting ? countingCount ?? String(pool.length) : isVocabulary ? vocabularyCount ?? String(pool.length) : count
  const selected = currentCount === '' ? '' : Math.min(Number(currentCount), pool.length)
  const waitingForCards = hasPersonalCards && cardsLoading
  const canStart = !waitingForCards && typeof selected === 'number' && Number.isInteger(selected) && selected > 0
  const isKana = isKanaTopic(topic)

  function updateSetup(patch: Partial<MemorizeSettings>) {
    updatePreferences({ memorizeSetup: { ...preferences.memorizeSetup, ...patch } })
  }

  function updateCount(value: string) {
    updateSetup(isCounting ? { countingCount: value } : isVocabulary ? { vocabularyCount: value } : { count: value })
  }

  function start(autoplay = false) {
    if (canStart) {
      const memorySetup: MemorySetup = {
        topic, prompt, deck: memoryDeck(pool, selected, preferences.shuffleMemorizeCards), autoplay,
        vocabularyCategories: isVocabulary ? categories : undefined,
      }
      void navigate('?session=1', { state: { memorySetup } })
    }
  }

  if (setup) {
    const reset = () => void navigate(-1)
    return setup.autoplay ? <MemoryAutoplay key={location.key} setup={setup} reset={reset} referenceOpen={referenceOpen} />
      : <MemoryRun key={location.key} setup={setup} reset={reset} referenceOpen={referenceOpen} />
  }
  if (view === 'counting') {
    return <CountingCatalog
      start={(lesson, autoplay) => {
        const cards = countingMemoryPool(lesson, prompt)
        const deck = memoryDeck(cards, cards.length, preferences.shuffleMemorizeCards)
        const memorySetup: MemorySetup = { topic: 'counting', prompt, deck, autoplay }
        void navigate('?session=1', { state: { memorySetup } })
      }} />
  }
  if (showingList) {
    return <VocabularyList prompt={prompt}
      close={() => { if (state?.fromSetup) void navigate(-1); else void navigate('/memorize', { replace: true }) }}
      start={(items, selectedCategories) => {
        const deck = memoryDeck(items, items.length, preferences.shuffleMemorizeCards)
        const memorySetup: MemorySetup = { topic: 'vocabulary', prompt, deck, vocabularyCategories: selectedCategories }
        void navigate('?session=1', { state: { memorySetup } })
      }} />
  }

  return (
    <section>
      <header className="page-intro"><h1>암기 카드</h1><p>모르는 카드만 다음 라운드에 다시 나와요.</p></header>
      <form className="surface stack" onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); start() }}>
        <div className="form-grid">
          <label className="memorize-topic">암기할 내용<select value={topic} onChange={event => {
            const next = event.target.value as MemoryTopic
            updateSetup({ topic: next, prompt: isKanaTopic(next) && prompt === 'meaning' ? 'glyph' : prompt })
          }}>
            {Object.entries(memoryTopics).map(([key, title]) => <option value={key} key={key}>{title}</option>)}
          </select></label>
          {isVocabulary && <VocabularyCategoryPicker categories={categories}
            update={selected => updateSetup({ category: selected, vocabularyCount: undefined })} />}
          {isCounting && <label>조수사·숫자 단원<select value={countingLesson ?? ''}
            onChange={event => updateSetup({ countingLesson: event.target.value || undefined, countingCount: undefined })}>
            <option value="">전체 단원</option>
            <optgroup label="조수사">{countingLessons.filter(lesson => lesson.group === 'counter').map(lesson =>
              <option value={lesson.id} key={lesson.id}>{lesson.unit} · {lesson.title}</option>)}</optgroup>
            <optgroup label="숫자·시간">{countingLessons.filter(lesson => lesson.group === 'time').map(lesson =>
              <option value={lesson.id} key={lesson.id}>{lesson.unit} · {lesson.title}</option>)}</optgroup>
          </select></label>}
          {hasPersonalCards && <label>카드 범위<select value={customOnly ? 'custom' : 'all'}
            onChange={event => updateSetup({ customOnly: event.target.value === 'custom' })}>
            <option value="all">전체 카드</option>
            <option value="custom">내 카드만</option>
          </select></label>}
          <label>카드 앞면<select value={prompt} onChange={event => updateSetup({ prompt: event.target.value as MemoryPrompt })}>
            <option value="glyph">글자 보기</option>
            <option value="audio">소리 듣기</option>
            {!isKana && <option value="meaning">뜻 먼저 보기</option>}
          </select></label>
          <label>처음 나올 카드 수
            <input className="answer-input" type="number" inputMode="numeric" min={1} max={Math.max(1, pool.length)} required disabled={!pool.length || waitingForCards}
              value={selected} onChange={event => updateCount(event.target.value)} />
          </label>
          <button type="button" className="action memorize-count" disabled={!pool.length || waitingForCards} onClick={() => updateCount(String(pool.length))}>전체 {pool.length}개</button>
          <button type="button" className="action memorize-toggle" role="switch" aria-label="무작위 출제"
            aria-checked={preferences.shuffleMemorizeCards}
            onClick={() => updatePreferences({ shuffleMemorizeCards: !preferences.shuffleMemorizeCards })}>
            {preferences.shuffleMemorizeCards ? '무작위' : '순서대로'}
            <span className="memorize-toggle-track" aria-hidden="true" />
          </button>
        </div>
        {isKana && <label className="memorize-check"><input type="checkbox" checked={extended}
          onChange={event => updateSetup({ extended: event.target.checked })} />탁음·반탁음·요음 포함</label>}
        <p className="muted">
          탭은 왼쪽이 ‘몰라요’, 오른쪽이 ‘알아요’예요.
          스와이프는 위·아래가 ‘몰라요’, 좌·우가 ‘알아요’예요.
          응답하면 정답과 발음을 확인한 뒤 다음 카드로 넘어가요.
        </p>
        {(isVocabulary || isCounting) && <button type="button" className="action memorize-toggle" role="switch"
          aria-checked={preferences.readVocabularyMeaning}
          onClick={() => updatePreferences({ readVocabularyMeaning: !preferences.readVocabularyMeaning })}>
          한국어 뜻 읽기 <span className="memorize-toggle-track" aria-hidden="true" />
        </button>}
        <button type="button" className="action memorize-toggle" role="switch" aria-checked={preferences.loopAutoplay}
          onClick={() => updatePreferences({ loopAutoplay: !preferences.loopAutoplay })}>
          반복 재생 <span className="memorize-toggle-track" aria-hidden="true" />
        </button>
        <button type="button" className="action memorize-toggle" role="switch" aria-checked={preferences.keepAutoplayScreenOn}
          onClick={() => updatePreferences({ keepAutoplayScreenOn: !preferences.keepAutoplayScreenOn })}>
          자동 재생 중 화면 유지 <span className="memorize-toggle-track" aria-hidden="true" />
        </button>
        {isAndroid && <button type="button" className="action memorize-toggle" role="switch" aria-checked={preferences.backgroundAutoplay}
          onClick={() => updatePreferences({ backgroundAutoplay: !preferences.backgroundAutoplay })}>
          백그라운드 재생 <span className="memorize-toggle-track" aria-hidden="true" />
        </button>}
        <div className="form-grid">
          <button type="submit" className="action primary" disabled={!canStart}>암기 시작</button>
          <button type="button" className="action" disabled={!canStart} onClick={() => start(true)}>자동 재생 시작</button>
        </div>
        {hasPersonalCards && <>
          {cardsError && <p role="alert">{cardsError}</p>}
          {waitingForCards && <p role="status">내 카드를 불러오는 중이에요.</p>}
          {customOnly && !pool.length && !waitingForCards && !cardsError && <p>추가한 카드가 아직 없어요.</p>}
          <Link className="action" to={'/settings/cards/' + topic}>{customCardTitles[topic]}</Link>
        </>}
        {isCounting && <Link className="action" to={countingLesson ? { search: '?view=counting&lesson=' + encodeURIComponent(countingLesson) } : '?view=counting'}>조수사 읽기표</Link>}
        {isVocabulary && <button type="button" className="action" onClick={() => {
          const params = new URLSearchParams({ view: 'vocabulary', category: categories.join(',') })
          void navigate(`?${params}`, { state: { fromSetup: true } })
        }}>목록 보기</button>}
      </form>
    </section>
  )
}
