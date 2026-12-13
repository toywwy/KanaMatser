import { describe, expect, it } from 'vitest'
import { kana, rowOrder } from './kana'

const expected = {
  hiragana: 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん',
  katakana: 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン',
}

describe('기본 가나 데이터', () => {
  it('전체 92자의 ID와 글자가 각각 고유하다', () => {
    expect(kana).toHaveLength(92)
    expect(new Set(kana.map(entry => entry.id)).size).toBe(92)
    expect(new Set(kana.map(entry => entry.glyph)).size).toBe(92)
  })

  it.each(['hiragana', 'katakana'] as const)('%s의 46자가 명세의 행과 열에 놓인다', script => {
    const entries = kana.filter(entry => entry.script === script)
    expect(entries).toHaveLength(46)
    expect(entries.map(entry => entry.glyph).join('')).toBe(expected[script])
    expect(entries.map(entry => entry.order)).toEqual(Array.from({ length: 46 }, (_, index) => index))
    expect([...new Set(entries.map(entry => entry.rowId))]).toEqual(rowOrder)

    const sparseRows = { y: [0, 2, 4], w: [0, 4], 'moraic-n': [0] } as const
    for (const row of rowOrder) {
      const columns = entries.filter(entry => entry.rowId === row).map(entry => entry.column)
      const expectedColumns = row === 'y' || row === 'w' || row === 'moraic-n'
        ? sparseRows[row]
        : [0, 1, 2, 3, 4]
      expect(columns).toEqual(expectedColumns)
    }
  })

  it('모든 문자가 필수 표기와 체계별 대응쌍을 갖는다', () => {
    const ids = new Set(kana.map(entry => entry.id))
    for (const entry of kana) {
      expect(entry.category).toBe('basic')
      expect(entry.id).toBe(`${entry.script === 'hiragana' ? 'h' : 'k'}-${entry.kanaKey}`)
      expect(entry.kanaKey).toMatch(/^[a-z]+$/)
      expect(entry.romaji).toBe(entry.kanaKey)
      expect(entry.korean).toMatch(/^[가-힣]+$/)
      expect(entry.phoneticKey).toBe(entry.kanaKey === 'wo' ? 'o' : entry.kanaKey)
      expect(entry.audioPath).toBeUndefined()
      expect((entry.similarIds ?? []).every(id => ids.has(id))).toBe(true)

      const pair = kana.filter(other => other.kanaKey === entry.kanaKey && other.script !== entry.script)
      expect(pair).toHaveLength(1)
      expect(pair[0]).toMatchObject({
        rowId: entry.rowId,
        column: entry.column,
        order: entry.order,
        korean: entry.korean,
        phoneticKey: entry.phoneticKey,
      })
    }
  })
})
