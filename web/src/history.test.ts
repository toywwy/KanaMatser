import 'fake-indexeddb/auto'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  advance, clearHistory, exportHistory, importHistory, parseBackup, progressKey, saveAttempt, saveVocabularyAttempt,
  setVocabularyMark, todayAttempts,
} from './history'
import type { Attempt } from './study'
import { markedVocabulary, vocabularyScores, type VocabularyAttempt, type VocabularyBookmark } from './vocabularyStudy'

const day = 86_400_000
const time = new Date(2026, 11, 9, 11).getTime()
const a: Attempt = {
  id: 'test:1', sessionId: 'test', kanaId: 'h-a', questionType: 'glyph-quiz', skill: 'glyph-to-reading',
  source: 'objective', result: 'correct', rating: 'good', responseMs: 900, answeredAt: time, isRetry: false,
}
const olderWrong: Attempt = { ...a, id: 'test:0', answeredAt: time - day, result: 'incorrect', rating: 'again' }

async function storedProgress() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open('kana-master')
    opening.onsuccess = () => resolve(opening.result)
    opening.onerror = () => reject(opening.error)
  })
  try {
    return await new Promise((resolve, reject) => {
      const query = db.transaction('progress').objectStore('progress').get(progressKey(a.kanaId, a.skill))
      query.onsuccess = () => resolve(query.result)
      query.onerror = () => reject(query.error)
    })
  } finally {
    db.close()
  }
}

describe('기존 학습 기록 마이그레이션', () => {
  beforeAll(() => new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open('kana-master', 1)
    opening.onupgradeneeded = () => {
      const attempts = opening.result.createObjectStore('attempts', { keyPath: 'id' })
      const progress = opening.result.createObjectStore('progress', { keyPath: 'key' })
      attempts.add(a)
      attempts.add(olderWrong)
      progress.put(advance(olderWrong, advance(a)))
    }
    opening.onsuccess = () => { opening.result.close(); resolve() }
    opening.onerror = () => reject(opening.error)
  }))

  it('기존 응답을 보존하고 뒤틀린 숙련도와 복습 일정을 다시 계산한다', async () => {
    expect(parseBackup(await exportHistory())).toEqual([olderWrong, a])
    expect(await storedProgress()).toEqual(advance(a, advance(olderWrong)))
  })
})

describe('복습 정책', () => {
  it('1 → 3 → 7 → 14 → 30일로 늘리고 30일에서 멈춘다', () => {
    let previous
    for (const days of [1, 3, 7, 14, 30, 30]) {
      previous = advance(a, previous)
      expect(previous.nextReviewAt).toBe(time + days * day)
    }
    expect(previous?.mastery).toBe(5)
  })

  it('오답은 즉시 복습하고 간격과 숙련도를 초기화한다', () => {
    const first = advance(a)
    const wrong = advance({ ...a, result: 'incorrect', rating: 'again', responseMs: 1900 }, first)
    expect(wrong).toMatchObject({ mastery: 1, intervalStep: -1, consecutiveSuccess: 0, averageResponseMs: 1400, nextReviewAt: time })
    expect(advance(a, wrong).nextReviewAt).toBe(time + day)
    expect(advance({ ...a, rating: 'hard' }).nextReviewAt).toBe(time + 600_000)
    expect(advance({ ...a, rating: 'easy' }).nextReviewAt).toBe(time + 3 * day)
  })

  it('일일 목표에 현재 기기의 날짜 경계를 적용한다', () => {
    expect(todayAttempts([a, { ...a, answeredAt: time - day }, { ...a, answeredAt: time + 10 }], time)).toBe(1)
  })
})

describe('학습 기록 저장 및 복원', () => {
  beforeEach(clearHistory)

  it('동일한 시도가 동시에 제출돼도 한 번만 저장한다', async () => {
    await Promise.all([saveAttempt(a), saveAttempt(a)])
    expect(parseBackup(await exportHistory())).toEqual([a])
  })

  it('과거 오답을 나중에 저장해도 연속 정답과 복습 날짜를 응답 순서로 계산한다', async () => {
    const latest = { ...a, id: 'test:2', answeredAt: time + 100 }
    await Promise.all([saveAttempt(latest), saveAttempt(a), saveAttempt(olderWrong), saveAttempt(a)])
    expect(await storedProgress()).toEqual(advance(latest, advance(a, advance(olderWrong))))
  })

  it('응답 시각이 같아도 저장과 백업 복원이 같은 복습 결과를 만든다', async () => {
    const wrong = { ...olderWrong, answeredAt: time }
    await saveAttempt(a)
    await saveAttempt(wrong)
    expect(await storedProgress()).toEqual(advance(a, advance(wrong)))
    await importHistory(await exportHistory())
    expect(await storedProgress()).toEqual(advance(a, advance(wrong)))
  })

  it('이전 카드의 오답을 정정하면 원래 응답을 바꾸고 복습 일정을 다시 계산한다', async () => {
    await saveAttempt(olderWrong)
    await saveAttempt(a)
    const corrected = { ...olderWrong, result: 'correct', rating: 'good' } as const
    await saveAttempt(corrected, { replace: true })
    expect(parseBackup(await exportHistory())).toEqual([corrected, a])
    expect(await storedProgress()).toEqual(advance(a, advance(corrected)))
  })

  it('백업을 병합하고 반복 복원 시 중복을 제외한 뒤 초기화한다', async () => {
    await saveAttempt(a)
    const backup = JSON.stringify({ version: 1, attempts: [a, { ...a, id: 'test:2', skill: 'audio-to-glyph' }] })
    expect(await importHistory(backup)).toBe(1)
    expect(await importHistory(backup)).toBe(0)
    expect(parseBackup(await exportHistory())).toHaveLength(2)
    await clearHistory()
    expect(parseBackup(await exportHistory())).toEqual([])
  })

  it('단어장 응답 정정, 카테고리별 게임 집계, 백업과 초기화가 동작한다', async () => {
    const card: VocabularyAttempt = {
      id: 'vocab:card', wordId: 'vocab-school-1', category: 'school', mode: 'memorize', correct: false, answeredAt: time,
    }
    await saveAttempt(a)
    await saveVocabularyAttempt(card)
    await saveVocabularyAttempt({ ...card, correct: true })
    await saveVocabularyAttempt({ ...card, id: 'vocab:meaning', mode: 'meaning' })
    await saveVocabularyAttempt({ ...card, id: 'vocab:match', wordId: 'vocab-food-1', category: 'food', mode: 'match', correct: true })
    const backup = await exportHistory()
    const scores = vocabularyScores(JSON.parse(backup).vocabularyAttempts as VocabularyAttempt[])
    expect(scores.get('school:memorize')).toEqual({ total: 1, correct: 1 })
    expect(scores.get('school:meaning')).toEqual({ total: 1, correct: 0 })
    expect(scores.get('food:match')).toEqual({ total: 1, correct: 1 })
    expect(parseBackup(backup)).toEqual([a])
    await clearHistory()
    expect(JSON.parse(await exportHistory()).vocabularyAttempts).toBeUndefined()
    expect(await importHistory(backup)).toBe(4)
    expect(await importHistory(backup)).toBe(0)
    expect(await exportHistory()).toBe(backup)
  })

  it('단어 표시를 종류와 카테고리로 찾고 오래된 백업이 제거한 표시를 되살리지 않는다', async () => {
    await setVocabularyMark('vocab-school-1', 'star')
    await setVocabularyMark('vocab-school-2', 'triangle')
    await setVocabularyMark('vocab-food-1', 'triangle')
    const backup = await exportHistory()
    const marks = JSON.parse(backup).vocabularyBookmarks as VocabularyBookmark[]
    expect(markedVocabulary('school', marks).map(({ word }) => word.glyph)).toEqual(['学校', '教室'])
    expect(markedVocabulary('school', marks, 'star').map(({ word }) => word.glyph)).toEqual(['学校'])
    expect(markedVocabulary('school', marks, 'triangle').map(({ word }) => word.glyph)).toEqual(['教室'])
    await setVocabularyMark('vocab-school-1', 'none')
    expect(await importHistory(backup)).toBe(0)
    const latest = JSON.parse(await exportHistory()).vocabularyBookmarks as VocabularyBookmark[]
    expect(markedVocabulary('school', latest, 'star')).toEqual([])
    await clearHistory()
    expect(JSON.parse(await exportHistory()).vocabularyBookmarks).toBeUndefined()
    expect(await importHistory(backup)).toBe(3)
  })

  it('형식 또는 값이 손상된 백업을 적용하기 전에 거부한다', async () => {
    await saveAttempt(a)
    expect(() => parseBackup('{bad')).toThrow()
    expect(() => parseBackup(JSON.stringify({ version: 2, attempts: [a] }))).toThrow()
    await expect(importHistory(JSON.stringify({ version: 1, attempts: [a, { ...a, kanaId: 'lost' }] }))).rejects.toThrow()
    expect(parseBackup(await exportHistory())).toEqual([a])
  })
})
