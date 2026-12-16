import type { StudyExample } from './data/vocabulary'

export type CustomCardKind = 'words' | 'sentences'

export const customCardTitles = {
  words: '일본어 단어 관리',
  sentences: '일본어 문장 관리',
} as const satisfies Record<CustomCardKind, string>

export interface CustomCardDraft {
  glyph: string
  kana: string
  meaning: string
  korean: string
  romaji: string
  example: StudyExample
}

export interface CustomCard extends CustomCardDraft {
  id: string
  kind: CustomCardKind
  createdAt: number
  updatedAt: number
}

export const blankCustomCard: CustomCardDraft = {
  glyph: '', kana: '', meaning: '', korean: '', romaji: '', example: { japanese: '', korean: '' },
}

export function normalizeCustomCard(draft: CustomCardDraft): CustomCardDraft {
  const clean = {
    glyph: draft.glyph.trim(),
    kana: draft.kana.trim(),
    meaning: draft.meaning.trim(),
    korean: draft.korean.trim(),
    romaji: draft.romaji.trim(),
    example: { japanese: draft.example.japanese.trim(), korean: draft.example.korean.trim() },
  }
  if (!clean.glyph || !clean.meaning) throw Error('일본어 표기와 한국어 뜻을 입력해 주세요.')
  if (!clean.kana && /\p{Script=Han}/u.test(clean.glyph)) throw Error('한자가 있는 카드에는 가나 읽기를 입력해 주세요.')
  if (clean.kana && !/^[\p{Script=Hiragana}\p{Script=Katakana}\p{M}ー・。、！？!?.,…「」『』（）()〜～\s]+$/u.test(clean.kana)) {
    throw Error('읽기에는 히라가나·가타카나와 문장 부호를 사용할 수 있어요.')
  }
  if ([clean.glyph, clean.kana, clean.korean, clean.romaji].some(value => value.length > 500) ||
    [clean.meaning, clean.example.japanese, clean.example.korean].some(value => value.length > 1000)) {
    throw Error('표기와 읽기는 500자, 뜻과 예문은 1,000자까지 입력할 수 있어요.')
  }
  return clean
}

export function validCustomCard(value: unknown): value is CustomCard {
  if (!value || typeof value !== 'object') return false
  const card = value as Partial<CustomCard>
  if (typeof card.id !== 'string' || !/^custom-[a-f0-9-]{36}$/u.test(card.id) ||
    (card.kind !== 'words' && card.kind !== 'sentences') ||
    typeof card.createdAt !== 'number' || !Number.isSafeInteger(card.createdAt) || card.createdAt < 0 ||
    typeof card.updatedAt !== 'number' || !Number.isSafeInteger(card.updatedAt) || card.updatedAt < card.createdAt ||
    [card.glyph, card.kana, card.meaning, card.korean, card.romaji, card.example?.japanese, card.example?.korean]
      .some(field => typeof field !== 'string')) return false
  try {
    normalizeCustomCard(card as CustomCard)
    return true
  } catch {
    return false
  }
}
