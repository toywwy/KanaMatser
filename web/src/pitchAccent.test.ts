import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { vocabulary } from './data/vocabulary'
import { words } from './data/extended'
import { memoryPool } from './memorize'
import { pitchAccentFor, pitchContour, pitchMoras } from './pitchModel'
import { PitchAccent } from './PitchAccent'

describe('일본어 높낮이', () => {
  it('모든 기본 단어장 항목에 히라가나 읽기가 있고 높낮이가 없는 한자 카드도 읽기를 표시한다', () => {
    expect(vocabulary).toHaveLength(216)
    for (const word of vocabulary) {
      expect(word.kana).toMatch(/^[\p{Script=Hiragana}ー]+$/u)
    }
    for (const glyph of ['男の人', '女の人', 'また明日']) {
      const word = vocabulary.find(item => item.glyph === glyph)!
      const rendered = renderToStaticMarkup(createElement(PitchAccent, { glyph, romaji: word.romaji, reading: word.kana }))
      expect(rendered).toContain(`lang="ja">${word.kana}</span>`)
      expect(rendered).not.toContain('data-tone')
    }
  })
  it('모든 단어와 문장 카드의 높낮이 그림에 히라가나를 쓰고 박과 내림을 유지한다', () => {
    const cards = [...vocabulary, ...memoryPool('words', 'glyph', false), ...memoryPool('sentences', 'glyph', false)]
    expect(cards).toHaveLength(240)
    for (const { glyph, romaji, kana } of cards) {
      const groups = pitchAccentFor(glyph, romaji)
      const html = renderToStaticMarkup(createElement(PitchAccent, { glyph, romaji, reading: kana }))
      const patterns = Array.from(html.matchAll(/class="pitch-pattern" role="img"/gu))
      const rendered = Array.from(html.matchAll(/data-tone="(high|low)" data-connect="(true|false)" lang="ja" aria-hidden="true">([^<]+)/gu),
        ([, tone, connects, mora]) => ({ tone, connects, mora }))
      const expected = (groups ?? []).flatMap(({ reading, drops }) => pitchContour(reading, drops[0]))
      expect(patterns, glyph).toHaveLength(groups?.length ?? 0)
      expect(rendered, glyph).toHaveLength(expected.length)
      for (const [index, unit] of rendered.entries()) {
        expect(unit.mora, glyph).toMatch(/^[ぁ-ゖー]+$/u)
        expect(unit.mora, glyph).toBe(expected[index].mora.replace(/[ァ-ヶ]/gu, char => String.fromCharCode(char.charCodeAt(0) - 0x60)))
        expect(unit.tone, glyph).toBe(expected[index].high ? 'high' : 'low')
        expect(unit.connects, glyph).toBe(String(expected[index].connects))
      }
    }
    const san = renderToStaticMarkup(createElement(PitchAccent, { glyph: '三', romaji: 'san', reading: 'さん' }))
    expect(san).toContain('aria-label="さ 높음, ん 낮음"')
    expect(san).not.toContain('pitch-reading')
  })

  it('요음은 앞 글자와 함께, 촉음과 장음 부호는 한 박씩 표시한다', () => {
    expect(pitchMoras('がっこう')).toEqual(['が', 'っ', 'こ', 'う'])
    expect(pitchMoras('きょう')).toEqual(['きょ', 'う'])
    expect(pitchMoras('コーヒー')).toEqual(['コ', 'ー', 'ヒ', 'ー'])
  })

  it('평판, 첫 박 내림, 단어 중간 내림, 단어 끝 내림을 구분한다', () => {
    expect(pitchAccentFor('学校', 'gakkou')).toEqual([{ reading: 'がっこう', drops: [0] }])
    expect(pitchContour('がっこう', 0).map(unit => unit.high)).toEqual([false, true, true, true])
    expect(pitchContour('あめ', 1).map(unit => unit.high)).toEqual([true, false])
    expect(pitchContour('はなす', 2).map(unit => unit.high)).toEqual([false, true, false])
    expect(pitchContour('はし', 2).at(-1)).toEqual({ mora: 'し', high: true, connects: true })
    expect(pitchContour('はし', 0).at(-1)?.connects).toBe(false)
  })

  it('같은 가나 읽기도 표기가 다르면 각각 확인된 높낮이를 사용한다', () => {
    expect(pitchAccentFor('箸', 'hashi')).toEqual([{ reading: 'はし', drops: [1] }])
    expect(pitchAccentFor('橋', 'hashi')).toEqual([{ reading: 'はし', drops: [2] }])
    expect(pitchAccentFor('四', 'yon')?.[0].reading).toBe('よん')
    expect(pitchAccentFor('四', 'shi')).toBeUndefined()
    expect(pitchAccentFor('あ', 'a')).toBeUndefined()
    expect(pitchAccentFor('いってらっしゃい', 'itterasshai')?.[0].drops).toEqual([6])
    expect(pitchAccentFor('ただいま', 'tadaima')?.[0].drops).toEqual([4, 0])
    expect(pitchAccentFor('いくら', 'ikura')?.[0].drops).toEqual([1])
    expect(pitchAccentFor('よろしくお願いします', 'yoroshiku onegaishimasu')?.map(group => group.drops[0])).toEqual([0, 0, 2])
  })

  it('수록 사전 값이 실제 카드와 모라 수에 맞는다', () => {
    const cards = [...vocabulary, ...words.map(([glyph,,,romaji]) => ({ glyph, romaji }))]
    const missing = new Set<string>()
    const verified = new Set<string>()
    for (const { glyph, romaji } of cards) {
      const accent = pitchAccentFor(glyph, romaji)
      if (!accent) {
        missing.add(glyph)
        continue
      }
      for (const { reading, drops } of accent) {
        expect(drops.length).toBeGreaterThan(0)
        expect(drops.every(drop => Number.isInteger(drop) && drop >= 0 && drop <= pitchMoras(reading).length)).toBe(true)
      }
      verified.add(`${glyph}|${romaji}`)
    }
    expect(verified.size).toBe(221)
    expect([...missing]).toEqual(['また明日', 'いいえ', '男の人', '女の人'])
  })

  it('문장 카드는 표현 전체의 발음이 확인된 경우만 표시한다', () => {
    const phrases = memoryPool('sentences', 'glyph', false)
    const verified = phrases.filter(phrase => pitchAccentFor(phrase.glyph, phrase.romaji))
    expect(verified.map(phrase => phrase.glyph)).toEqual([
      'おはようございます。', 'こんにちは。', 'ありがとうございます。', 'すみません。',
    ])
    expect(pitchAccentFor('ありがとうございます。', 'arigatou gozaimasu')?.[0].drops).toEqual([2])
    expect(pitchAccentFor('おはようございます。', 'ohayou gozaimasu')?.[0].drops).toEqual([8])
  })
})
