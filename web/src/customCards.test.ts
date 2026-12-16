import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { blankCustomCard, normalizeCustomCard } from './customCards'
import { clearHistory, deleteCustomCard, exportHistory, importHistory, readCustomCards, saveCustomCard } from './history'
import { memoryPool, memoryReading, memorySpeechText } from './memorize'

const word = { ...blankCustomCard, glyph: ' 明日 ', kana: ' あした ', meaning: '내일' }
const sentence = { ...blankCustomCard, glyph: 'またね。', meaning: '또 봐.' }

beforeEach(async () => {
  await clearHistory()
  for (const card of await readCustomCards()) await deleteCustomCard(card.id)
})

describe('내 일본어 카드', () => {
  it('단어와 문장을 분리하고 뜻·듣기·글자 연습에 올바른 읽기를 제공한다', async () => {
    const wordId = await saveCustomCard('words', word)
    const sentenceId = await saveCustomCard('sentences', sentence)
    const cards = await readCustomCards()
    for (const prompt of ['glyph', 'meaning', 'audio'] as const) {
      const ownWords = memoryPool('words', prompt, false, 'all', undefined, cards, true)
      const ownSentences = memoryPool('sentences', prompt, false, 'all', undefined, cards, true)
      expect(ownWords.map(card => card.id)).toEqual([wordId])
      expect(ownSentences.map(card => card.id)).toEqual([sentenceId])
      expect(memorySpeechText(ownWords[0])).toBe('あした')
      expect(memorySpeechText(ownSentences[0])).toBe('またね。')
      expect(memoryReading(ownWords[0])).toBe('')
      expect(memoryPool('words', prompt, false, 'all', undefined, cards)).toHaveLength(13)
    }
  })

  it('저장한 카드의 수정과 삭제를 반영하고 한자의 읽기를 검증한다', async () => {
    const id = await saveCustomCard('words', word)
    const created = (await readCustomCards())[0]
    await saveCustomCard('words', { ...word, korean: '아시타', romaji: 'ashita', meaning: '다음 날' }, id)
    const modified = (await readCustomCards())[0]
    expect(modified).toMatchObject({ id, createdAt: created.createdAt, meaning: '다음 날' })
    expect(modified.updatedAt).toBeGreaterThan(created.updatedAt)
    expect(memoryReading(modified)).toBe('아시타(ashita)')
    await expect(saveCustomCard('words', { ...word, kana: '' })).rejects.toThrow('가나 읽기')
    expect(() => normalizeCustomCard({ ...word, kana: 'ashita' })).toThrow()
    await deleteCustomCard(id)
    expect(await readCustomCards()).toEqual([])
    await expect(saveCustomCard('words', word, id)).rejects.toThrow('편집할 카드')
  })

  it('이전 JSON을 읽고 새 백업에서 카드와 예문을 중복 없이 복원한다', async () => {
    expect(await importHistory(JSON.stringify({ version: 1, attempts: [] }))).toBe(0)
    const id = await saveCustomCard('words', { ...word, example: { japanese: '明日は休みです。', korean: '내일은 쉬는 날이에요.' } })
    const saved = (await readCustomCards())[0]
    const backup = await exportHistory()
    await clearHistory()
    expect(await readCustomCards()).toEqual([saved])
    await deleteCustomCard(id)
    expect(await importHistory(backup)).toBe(1)
    expect(await importHistory(backup)).toBe(0)
    expect(await readCustomCards()).toEqual([saved])
    await saveCustomCard('words', { ...word, meaning: '최근에 고친 뜻' }, id)
    expect(await importHistory(backup)).toBe(0)
    expect((await readCustomCards())[0].meaning).toBe('최근에 고친 뜻')
  })

  it('읽기가 잘못된 백업을 일부만 복원하지 않는다', async () => {
    const id = await saveCustomCard('words', word)
    const wordWithMeaning = (await readCustomCards())[0]
    await deleteCustomCard(id)
    const badCard = { ...wordWithMeaning, id: 'custom-' + crypto.randomUUID(), kana: '' }
    await expect(importHistory(JSON.stringify({ version: 1, attempts: [], customCards: [wordWithMeaning, badCard] }))).rejects.toThrow()
    expect(await readCustomCards()).toEqual([])
  })
})
