import data from './kana.json'

export const scripts = { hiragana: '히라가나', katakana: '가타카나' } as const
export const rowOrder = ['a', 'k', 's', 't', 'n', 'h', 'm', 'y', 'r', 'w', 'moraic-n'] as const
export const vowels = ['a', 'i', 'u', 'e', 'o'] as const

export type Script = keyof typeof scripts
export type Row = (typeof rowOrder)[number]
export type Column = 0 | 1 | 2 | 3 | 4
export type KanaCategory = 'basic' | 'dakuten' | 'handakuten' | 'yoon' | 'sokuon' | 'long-vowel'

export interface Kana {
  id: string
  script: Script
  glyph: string
  kanaKey: string
  rowId: Row
  column: Column
  order: number
  category: KanaCategory
  romaji: string
  korean: string
  phoneticKey: string
  audioPath?: string
  similarIds?: string[]
  note?: string
}

// The data tests validate the JSON fields that use literal unions.
export const kana = data as readonly Kana[]
