import { describe, expect, it } from 'vitest'
import { vocabulary, vocabularyGroups } from './data/vocabulary'
import { vocabularyById, vocabularyPairs, vocabularyQuiz } from './vocabularyStudy'

describe('단어장 게임 출제', () => {
  it('참고 사이트의 인사 순서를 지키고 이전 ID를 다른 단어에 넘기지 않는다', () => {
    const greetings = vocabulary.filter(word => word.category === 'greetings')
    expect(greetings.map(word => word.glyph)).toEqual([
      'こんにちは', 'おはようございます', 'こんばんは', 'おやすみなさい', 'ありがとうございます', 'すみません',
      'はじめまして', 'よろしくお願いします', 'さようなら', 'また明日', 'いってきます', 'いってらっしゃい',
      'ただいま', 'おかえりなさい', 'いただきます', 'ごちそうさまでした', 'はい', 'いいえ',
    ])
    expect(greetings[0].id).toBe('vocab-greetings-2')
    expect(greetings.some(word => word.id === 'vocab-greetings-1')).toBe(false)
    expect(vocabularyById.get('vocab-greetings-1')?.glyph).toBe('おはよう')
  })

  it.each(vocabularyGroups)('%s 카테고리에서 두 게임을 출제한다', category => {
    const pool = vocabulary.filter(word => word.category === category)
    const quiz = vocabularyQuiz(pool)
    expect(quiz).toHaveLength(10)
    for (const { word, choices } of quiz) {
      expect(word.category).toBe(category)
      expect(new Set(choices).size).toBe(4)
      expect(choices).toContain(word.meaning)
    }
    const pairs = vocabularyPairs(pool)
    expect(pairs).toHaveLength(5)
    expect(new Set(pairs.map(word => word.meaning)).size).toBe(5)
    expect(new Set(pairs.map(word => word.glyph)).size).toBe(5)
  })

  it('여러 카테고리를 고르면 두 게임에서 섞어 출제한다', () => {
    const pool = vocabulary.filter(word => word.category === 'school' || word.category === 'food')
    expect(new Set(vocabularyPairs(pool).map(word => word.category))).toEqual(new Set(['school', 'food']))
    expect(new Set(vocabularyQuiz(pool).map(({ word }) => word.category))).toEqual(new Set(['school', 'food']))
  })
})
