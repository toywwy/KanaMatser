import { practiceKana, words } from './data/extended'
import type { CustomCard } from './customCards'
import { exampleForKana, sentenceExamples, wordExamples } from './data/memorizeExamples'
import { vocabulary, vocabularyCategories, type StudyExample, type VocabularyCategory } from './data/vocabulary'
import { pitchAccentFor, pitchMoras } from './pitchModel'
import { countingLessons } from './data/counting'
import { shuffle } from './study'

export const memoryTopics = {
  hiragana: '히라가나',
  katakana: '가타카나',
  vocabulary: '기초 일본어 단어장',
  counting: '조수사',
  words: '일본어 단어',
  sentences: '일본어 문장',
} as const

export type MemoryTopic = keyof typeof memoryTopics
export type MemoryPrompt = 'glyph' | 'audio' | 'meaning'
type VocabularySelection = VocabularyCategory | 'all' | readonly VocabularyCategory[]

export interface MemorizeSettings {
  topic: MemoryTopic
  prompt: MemoryPrompt
  extended: boolean
  category: VocabularySelection
  count: string
  vocabularyCount?: string
  countingCount?: string
  countingLesson?: string
  customOnly?: boolean
}

export interface MemoryItem {
  id: string
  glyph: string
  korean: string
  romaji: string
  meaning?: string
  kana?: string
  alternateReadings?: string[]
  example: StudyExample
  kanaId?: string
  phoneticKey?: string
}

export interface MemorySetup {
  topic: MemoryTopic
  prompt: MemoryPrompt
  deck: MemoryItem[]
  autoplay?: boolean
  vocabularyCategories?: VocabularyCategory[]
}

const sentences = [
  ['おはようございます。', '오하요오 고자이마스', '좋은 아침입니다.', 'ohayou gozaimasu'],
  ['こんにちは。', '콘니치와', '안녕하세요.', 'konnichiwa'],
  ['ありがとうございます。', '아리가토오 고자이마스', '감사합니다.', 'arigatou gozaimasu'],
  ['すみません。', '스미마센', '실례합니다.', 'sumimasen'],
  ['またあした。', '마타 아시타', '내일 또 봐요.', 'mata ashita'],
  ['これはなんですか。', '코레와 난데스카', '이것은 무엇인가요?', 'kore wa nan desu ka'],
  ['ねこがいます。', '네코가 이마스', '고양이가 있어요.', 'neko ga imasu'],
  ['みずをください。', '미즈오 쿠다사이', '물을 주세요.', 'mizu o kudasai'],
  ['パンをたべます。', '팡오 타베마스', '빵을 먹어요.', 'pan o tabemasu'],
  ['コーヒーをのみます。', '코오히이오 노미마스', '커피를 마셔요.', 'koohii o nomimasu'],
  ['えきはどこですか。', '에키와 도코데스카', '역은 어디인가요?', 'eki wa doko desu ka'],
  ['バスでいきます。', '바스데 이키마스', '버스로 가요.', 'basu de ikimasu'],
] as const

export function distinctAudioCards<T extends MemoryItem>(items: readonly T[]) {
  const used = new Set<string>()
  return items.filter(({ romaji }) => {
    if (used.has(romaji)) return false
    used.add(romaji)
    return true
  })
}

function searchKey(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/gu,
    char => String.fromCodePoint(char.codePointAt(0)! - 0x60)).replace(/\s+/gu, '')
}

export function parseVocabularyCategories(value: string | readonly string[] | null) {
  const keys = typeof value === 'string' ? value.split(',') : value ?? []
  return [...new Set(keys.filter((key): key is VocabularyCategory => Object.hasOwn(vocabularyCategories, key)))]
}

function vocabularyFor(selection: VocabularySelection) {
  const categories = parseVocabularyCategories(selection)
  return categories.length ? vocabulary.filter(item => categories.includes(item.category)) : vocabulary
}

export function searchVocabulary(category: VocabularySelection, query: string) {
  const key = searchKey(query)
  return vocabularyFor(category).filter(item => {
    if (!key) return true
    const kanaReading = pitchAccentFor(item.glyph, item.romaji)?.map(group => group.reading).join('') ?? ''
    return [item.glyph, item.kana, item.korean, item.romaji, item.meaning, kanaReading]
      .some(value => searchKey(value).includes(key))
  })
}

const countingKanaReadings = new Map(practiceKana.filter(entry => entry.script === 'hiragana').map(entry => [entry.glyph, entry]))

function attachFinal(text: string, final: number, fallback: string) {
  const syllable = (text.charCodeAt(text.length - 1) || 0) - 0xac00
  if (syllable < 0 || syllable > 11171 || syllable % 28 !== 0) return text + fallback
  return text.slice(0, -1) + String.fromCharCode(0xac00 + syllable + final)
}

function countingPronunciation(reading: string) {
  const moras = pitchMoras(reading.replace(/[ァ-ヶ]/gu, char => String.fromCharCode(char.charCodeAt(0) - 0x60)))
  let korean = ''
  let romaji = ''
  for (const [index, mora] of moras.entries()) {
    const next = countingKanaReadings.get(moras[index + 1])?.romaji ?? ''
    if (mora === 'っ') {
      korean = attachFinal(korean, 19, '쓰')
      romaji += next.startsWith('ch') ? 't' : next.charAt(0)
    } else if (mora === 'ん') {
      korean = attachFinal(korean, 4, '은')
      romaji += /^[aeiouy]/u.test(next) ? "n'" : 'n'
    } else {
      const entry = countingKanaReadings.get(mora)
      if (!entry) continue
      korean += mora === 'う' && romaji.endsWith('o') ? '오' : entry.korean
      romaji += entry.romaji
    }
  }
  return { korean, romaji }
}

const countingCardsByLesson = new Map(countingLessons.map(lesson => [lesson.id, lesson.forms.map(form => {
  const [kana, ...alternateReadings] = form.readings
  return {
    id: 'counting-' + lesson.id + '-' + form.glyph, glyph: form.glyph, kana, alternateReadings,
    ...countingPronunciation(kana), meaning: form.meaning, example: lesson.example,
  }
})]))

const allCountingCards = Array.from(countingCardsByLesson.values()).flat()

export function countingMemoryPool(lesson: string | undefined, prompt: MemoryPrompt): MemoryItem[] {
  const cards = countingCardsByLesson.get(lesson ?? '') ?? allCountingCards
  return prompt === 'audio' ? distinctAudioCards(cards) : cards
}

export function memoryPool(
  topic: MemoryTopic, prompt: MemoryPrompt, includeExtended: boolean, category: VocabularySelection = 'all', countingLesson?: string,
  customCards: readonly CustomCard[] = [], customOnly = false,
): MemoryItem[] {
  if (topic === 'counting') return countingMemoryPool(countingLesson, prompt)
  if (topic === 'vocabulary') {
    const items = vocabularyFor(category)
    return prompt === 'audio' ? distinctAudioCards(items) : items
  }
  if (topic === 'words' || topic === 'sentences') {
    const ownCards = customCards.filter(card => card.kind === topic)
    if (customOnly) return ownCards
    const examples = topic === 'words' ? wordExamples : sentenceExamples
    const included = (topic === 'words' ? words : sentences).map(([glyph, korean, meaning, romaji], index) => ({
      id: `${topic}-${index}`, glyph, korean, romaji, meaning, example: examples[glyph],
    }))
    return [...included, ...ownCards]
  }

  const seenSounds = new Set<string>()
  return practiceKana.filter(item => item.script === topic && (includeExtended || item.category === 'basic'))
    .filter(item => {
      if (prompt !== 'audio') return true
      if (seenSounds.has(item.phoneticKey)) return false
      seenSounds.add(item.phoneticKey)
      return true
    })
    .map(entry => ({ ...entry, kanaId: entry.id, example: exampleForKana(entry) }))
}

export const memoryReading = (item: Pick<MemoryItem, 'korean' | 'romaji'>) => item.korean && item.romaji ? `${item.korean}(${item.romaji})` : item.korean || item.romaji
export const memorySpeechText = (item: Pick<MemoryItem, 'kana' | 'glyph'>) => item.kana || item.glyph
export const spokenMeaning = (meaning: string) => meaning.replace(/\([^()]*\)|（[^（）]*）/gu, ' ')
  .replace(/\s+/gu, ' ').replace(/\s+([,.!?·])/gu, '$1').trim()
export const memoryDeck = (pool: readonly MemoryItem[], count: number, randomized = true) =>
  (randomized ? shuffle(pool) : pool).slice(0, count)

export interface MemoryRound {
  number: number
  cards: MemoryItem[]
  position: number
  missed: MemoryItem[]
  known: number
  grades: boolean[]
}

export function startMemoryRound(cards: MemoryItem[], number = 1, known = 0): MemoryRound {
  return { cards, number, position: 0, missed: [], known, grades: [] }
}

export function markMemoryCard(round: MemoryRound, known: boolean, index = round.position): MemoryRound {
  if (!round.cards[index]) return round
  const grades = [...round.grades]
  grades[index] = known
  const unanswered = round.cards.findIndex((_, position) => grades[position] === undefined)
  return {
    ...round,
    position: unanswered === -1 ? round.cards.length : unanswered,
    missed: round.cards.filter((_, position) => grades[position] === false),
    known: round.known + Number(known) - Number(round.grades[index] === true),
    grades,
  }
}

export function memorySwipe(x: number, y: number): boolean | undefined {
  const horizontal = Math.abs(x)
  const vertical = Math.abs(y)
  if (Math.max(horizontal, vertical) < 54) return undefined
  return horizontal >= vertical
}

export function memoryTap(position: number): boolean | undefined {
  if (position >= 0 && position < 1 / 3) return false
  if (position >= 2 / 3 && position <= 1) return true
  return undefined
}
