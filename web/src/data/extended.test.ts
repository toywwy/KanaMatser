import { describe, expect, it } from 'vitest'
import { allKana, extendedKana, practiceKana, similarGroups, words, yoonChartGroups } from './extended'
import strokeData from './strokes.json'

describe('확장 가나와 획순', () => {
  it('기본 92자를 보존하며 신규 119자와 중복 없는 ID를 사용한다', () => {
    expect(extendedKana).toHaveLength(119)
    expect(allKana).toHaveLength(211)
    expect(new Set(allKana.map(entry => entry.id)).size).toBe(211)
    expect(new Set(allKana.map(entry => entry.glyph)).size).toBe(211)
  })

  it('탁음·반탁음·요음·촉음의 대응쌍과 장음 기호를 갖는다', () => {
    for (const entry of extendedKana) {
      const pairs = extendedKana.filter(other => other.kanaKey === entry.kanaKey && other.script !== entry.script)
      expect(pairs).toHaveLength(entry.category === 'long-vowel' ? 0 : 1)
    }
    expect(extendedKana.find(entry => entry.category === 'long-vowel')?.glyph).toBe('ー')
    expect(practiceKana.some(entry => ['っ', 'ッ', 'ー'].includes(entry.glyph))).toBe(false)
  })

  it.each([
    ['hiragana', ['きしちにひみり', 'ぎじび', 'ぴ'], ['ゃ', 'ゅ', 'ょ']],
    ['katakana', ['キシチニヒミリ', 'ギジビ', 'ピ'], ['ャ', 'ュ', 'ョ']],
  ] as const)('%s 요음을 소리별 순서로 나누고 한 행에 세 글자를 놓는다', (script, stems, endings) => {
    const groups = yoonChartGroups(script)
    expect(groups.map(group => group.label)).toEqual(['청음', '탁음', '반탁음'])
    expect(groups.map(group => group.rows.map(row => row.stem).join(''))).toEqual(stems)
    const rows = groups.flatMap(group => group.rows)
    for (const { stem, characters } of rows) {
      expect(characters.map(entry => entry.glyph)).toEqual(endings.map(ending => stem + ending))
    }
    expect(new Set(rows.flatMap(row => row.characters))).toEqual(
      new Set(extendedKana.filter(entry => entry.script === script && entry.category === 'yoon')),
    )
  })

  it('쓰기 가이드에서 모든 문자를 다루고 단어와 유사 문자 그룹을 검증한다', () => {
    const paths: Record<string, string[]> = strokeData
    for (const entry of allKana) {
      for (const char of entry.glyph) {
        expect(paths[char]?.length, char).toBeGreaterThan(0)
        expect(paths[char].every(path => path.startsWith('M'))).toBe(true)
      }
    }
    expect(similarGroups.every(group => group.length >= 2 && group.every(entry => entry.script === group[0].script))).toBe(true)
    expect(words).toHaveLength(12)
  })
})
