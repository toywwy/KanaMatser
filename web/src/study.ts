import { kanaById } from './data/extended'
import { scripts, type Kana, type Script } from './data/kana'

export const modes = {
  'glyph-card': '모양 → 발음 카드',
  'reading-card': '발음 → 모양 카드',
  'glyph-quiz': '모양 → 발음 객관식',
  'reading-quiz': '발음 → 모양 객관식',
  listening: '듣기 → 모양',
  input: '발음 직접 입력',
  convert: '히라가나·가타카나 변환',
} as const

export type Mode = keyof typeof modes
export type Skill = 'glyph-to-reading' | 'reading-to-glyph' | 'audio-to-glyph'
export type Rating = 'again' | 'hard' | 'good' | 'easy'
export type Result = 'known' | 'unknown' | 'correct' | 'incorrect'
export type InputKind = 'korean' | 'romaji'
export type StudyType = Mode | 'match' | 'memory' | 'speed' | 'similar' | 'audio-card'

export interface Attempt {
  id: string
  sessionId: string
  kanaId: string
  questionType: StudyType
  skill: Skill
  source: 'self-assessment' | 'objective'
  result: Result
  rating: Rating
  responseMs: number
  answeredAt: number
  isRetry: boolean
}

export interface Question {
  target: Kana
  choices: Kana[]
  answer: Kana
  label?: string
  isRetry: boolean
}

export const card = (mode: Mode) => mode === 'glyph-card' || mode === 'reading-card'
export const chosenGlyph = (mode: Mode) => mode === 'reading-quiz' || mode === 'listening' || mode === 'convert'
export function skillFor(mode: Mode): Skill {
  if (mode === 'listening') return 'audio-to-glyph'
  return mode.startsWith('reading') || mode === 'convert' ? 'reading-to-glyph' : 'glyph-to-reading'
}
export const isSuccess = (result: Result) => result === 'correct' || result === 'known'

export function shuffle<T>(items: readonly T[], random = Math.random) {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    ;[copy[index], copy[other]] = [copy[other], copy[index]]
  }
  return copy
}

function distinctBy<T>(items: readonly T[], key: (item: T) => string) {
  const unique = new Map<string, T>()
  for (const item of items) {
    const id = key(item)
    if (!unique.has(id)) unique.set(id, item)
  }
  return [...unique.values()]
}

const counterpart = (target: Kana) => kanaById.get(`${target.script === 'hiragana' ? 'k' : 'h'}-${target.kanaKey}`)
const answerScript = (script: Script) => `${scripts[script]}로 고르세요.`

export function makeQuestion(target: Kana, pool: readonly Kana[], mode: Mode, random = Math.random): Question | null {
  const base = { target, answer: target, choices: [], isRetry: false }
  if (mode === 'input' || mode === 'glyph-card') return base
  if (mode === 'reading-card') {
    const hasHomonym = pool.some(item => item.script === target.script && item.id !== target.id
      && item.korean === target.korean)
    return { ...base, label: hasHomonym ? `${scripts[target.script]} · ${target.romaji}` : scripts[target.script] }
  }

  const sameScript = pool.filter(item => item.script === target.script && item.id !== target.id)
  if (mode === 'convert') {
    const answer = counterpart(target)
    if (!answer) return null
    const candidates = sameScript.flatMap(item => counterpart(item) ?? [])
    return candidates.length
      ? { ...base, answer, label: answerScript(answer.script), choices: shuffle([answer, ...shuffle(candidates, random).slice(0, 3)], random) }
      : null
  }

  const reading = mode === 'glyph-quiz'
  const auditory = mode === 'listening'
  const candidates = reading
    ? pool.filter(item => item.korean !== target.korean)
    : sameScript.filter(item => item.phoneticKey !== target.phoneticKey && (auditory || item.korean !== target.korean))
  const distinct = distinctBy(shuffle(candidates, random), item => reading ? item.korean : item.glyph).slice(0, 3)
  return distinct.length
    ? { ...base, choices: shuffle([target, ...distinct], random), label: reading ? undefined : answerScript(target.script) }
    : null
}

export function makeDeck(targets: readonly Kana[], pool: readonly Kana[], mode: Mode, count: number, random = Math.random) {
  const fromReading = mode === 'reading-quiz' || mode === 'listening'
  const seenReadings = new Map<Script, Set<string>>()
  const seenSounds = new Map<Script, Set<string>>()
  const valid = targets.filter(target => {
    if (!fromReading) return makeQuestion(target, pool, mode, random) !== null
    const readings = seenReadings.get(target.script) ?? new Set<string>()
    const sounds = seenSounds.get(target.script) ?? new Set<string>()
    if (sounds.has(target.phoneticKey) || (mode === 'reading-quiz' && readings.has(target.korean))) return false
    if (!makeQuestion(target, pool, mode, random)) return false
    readings.add(target.korean)
    sounds.add(target.phoneticKey)
    seenReadings.set(target.script, readings)
    seenSounds.set(target.script, sounds)
    return true
  })
  const questions: Question[] = []
  while (valid.length && questions.length < count) {
    const round = shuffle(valid, random)
    if (round.length > 1 && round[0].id === questions.at(-1)?.target.id) {
      round.push(round.shift()!)
    }
    for (const target of round.slice(0, count - questions.length)) {
      questions.push(makeQuestion(target, pool, mode, random)!)
    }
  }
  return questions
}

export function matchesInput(target: Kana, value: string, kind: InputKind) {
  const expected = kind === 'korean' ? target.korean : target.romaji
  return value.normalize('NFKC').trim().toLowerCase() === expected
}

export interface Retry<T extends Question = Question> {
  question: T
  after: number
}

export function nextQuestion<T extends Question>(first: T[], retries: Retry<T>[], answered: number) {
  const eligible = retries.findIndex(retry => retry.after <= answered)
  const index = eligible < 0 && !first.length && retries.length ? 0 : eligible
  if (index >= 0) return retries.splice(index, 1)[0].question
  return first.shift()
}
