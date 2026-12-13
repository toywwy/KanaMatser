import { retiredVocabulary, vocabulary } from './data/vocabulary'
import { shuffle } from './study'

export type VocabularyWord = (typeof vocabulary)[number]
export type VocabularyMode = 'memorize' | 'meaning' | 'match'
export type VocabularyMark = 'none' | 'star' | 'triangle'

export const vocabularyMarkLabels: Record<VocabularyMark, { symbol: string; text: string }> = {
  none: { symbol: '○', text: '표시 없음' },
  star: { symbol: '★', text: '중요' },
  triangle: { symbol: '△', text: '헷갈림' },
}

export interface VocabularyBookmark {
  wordId: string
  mark: VocabularyMark
  updatedAt: number
}

export interface VocabularyAttempt {
  id: string
  wordId: string
  category: VocabularyWord['category']
  mode: VocabularyMode
  correct: boolean
  answeredAt: number
}

export const vocabularyById = new Map([...vocabulary, ...retiredVocabulary].map(word => [word.id, word]))

export function markedVocabulary(category: VocabularyWord['category'], marks: readonly VocabularyBookmark[],
  filter?: Exclude<VocabularyMark, 'none'>,
) {
  return marks.flatMap(({ wordId, mark }) => {
    const word = vocabularyById.get(wordId)
    return word?.category === category && mark !== 'none' && (!filter || mark === filter) ? [{ word, mark }] : []
  }).sort((a, b) => a.word.id.localeCompare(b.word.id, 'en', { numeric: true }))
}

export function vocabularyQuiz(pool: VocabularyWord[], count = 10) {
  return pickWords(pool, count).map(word => {
    const choices = new Set([word.meaning])
    for (const candidate of shuffle(pool)) {
      if (candidate.glyph !== word.glyph) choices.add(candidate.meaning)
      if (choices.size === 4) break
    }
    return { word, choices: shuffle([...choices]) }
  }).filter(question => question.choices.length > 1)
}

function pickWords(pool: VocabularyWord[], count: number) {
  const categoryCounts = new Map<VocabularyWord['category'], number>()
  const wordsByTurn = shuffle(pool).map(word => {
    const turn = categoryCounts.get(word.category) ?? 0
    categoryCounts.set(word.category, turn + 1)
    return { word, turn }
  }).sort((left, right) => left.turn - right.turn)
  const glyphs = new Set<string>()
  const meanings = new Set<string>()
  const words: VocabularyWord[] = []
  for (const { word } of wordsByTurn) {
    if (glyphs.has(word.glyph) || meanings.has(word.meaning)) continue
    glyphs.add(word.glyph)
    meanings.add(word.meaning)
    words.push(word)
    if (words.length === count) break
  }
  return words
}

export const vocabularyPairs = (pool: VocabularyWord[], count = 5) => pickWords(pool, count)

export function vocabularyScores(attempts: readonly VocabularyAttempt[]) {
  const scores = new Map<string, { total: number; correct: number }>()
  for (const attempt of attempts) {
    const key = `${attempt.category}:${attempt.mode}`
    const score = scores.get(key) ?? { total: 0, correct: 0 }
    score.total++
    score.correct += Number(attempt.correct)
    scores.set(key, score)
  }
  return scores
}
