import { describe, expect, it } from 'vitest'
import { kanaById, practiceKana } from './data/extended'
import { kana } from './data/kana'
import { makeDeck, makeQuestion, matchesInput, nextQuestion } from './study'

const hira = kana.filter(entry => entry.script === 'hiragana')
const random = () => .25

describe('학습 문제', () => {
  it('기본 개수와 4지선다, 정답 유일성을 유지한다', () => {
    const deck = makeDeck(hira, hira, 'glyph-quiz', 50, random)
    expect(deck).toHaveLength(50)
    for (const question of deck) {
      expect(question.choices).toHaveLength(4)
      expect(new Set(question.choices.map(choice => choice.korean)).size).toBe(4)
      expect(question.choices.filter(choice => choice.id === question.answer.id)).toHaveLength(1)
    }
  })

  it('두 문자로 2지선다를 만들고 같은 문제를 연속 출제하지 않는다', () => {
    const pool = hira.slice(0, 2)
    const deck = makeDeck(pool, pool, 'reading-quiz', 10, random)
    expect(deck).toHaveLength(10)
    expect(deck.every(question => question.choices.length === 2)).toBe(true)
    expect(deck.every((question, index) => index === 0 || deck[index - 1].target.id !== question.target.id)).toBe(true)
    expect(makeDeck(pool.slice(0, 1), pool.slice(0, 1), 'reading-quiz', 10)).toEqual([])
    expect(makeDeck(pool.slice(0, 1), pool.slice(0, 1), 'glyph-card', 10)).toHaveLength(10)
  })

  it.each(['reading-quiz', 'listening'] as const)('%s은 동음 문자와 다른 체계를 보기에서 제외한다', mode => {
    const deck = makeDeck(practiceKana, practiceKana, mode, 80, random)
    for (const question of deck) {
      expect(question.label).toContain(question.target.script === 'hiragana' ? '히라가나' : '가타카나')
      expect(question.choices.filter(choice => choice.phoneticKey === question.target.phoneticKey)).toEqual([question.target])
      expect(question.choices.every(choice => choice.script === question.target.script)).toBe(true)
    }
    const competing = ['h-o', 'h-wo', 'h-a'].map(id => kanaById.get(id)!)
    expect(makeDeck(competing, competing, mode, 10, random).some(question => question.target.id === 'h-wo')).toBe(false)
  })

  it('양방향 문자 변환과 한글·로마자 입력을 처리한다', () => {
    for (const [source, target] of [['h-a', 'k-a'], ['k-a', 'h-a']]) {
      expect(makeQuestion(kanaById.get(source)!, kana, 'convert')?.answer.id).toBe(target)
    }
    const shi = kanaById.get('h-shi')!
    expect(matchesInput(shi, '  ＳＨＩ ', 'romaji')).toBe(true)
    expect(matchesInput(shi, '시', 'korean')).toBe(true)
    expect(matchesInput(shi, 'si', 'romaji')).toBe(false)
  })

  it('대기 중인 오답을 시도 2회 이후 꺼내고 기본 큐 소진 시 앞당긴다', () => {
    const entries = hira.slice(0, 3).map(entry => makeQuestion(entry, hira, 'glyph-card')!)
    const [a, b, c] = entries
    const first = [b, c]
    const retry = { question: { ...a, isRetry: true }, after: 3 }
    const retries = [retry]
    expect(nextQuestion(first, retries, 1)).toBe(b)
    expect(nextQuestion(first, retries, 2)).toBe(c)
    expect(nextQuestion(first, retries, 3)).toBe(retry.question)
    expect(nextQuestion([], [retry], 1)).toBe(retry.question)
  })
})
