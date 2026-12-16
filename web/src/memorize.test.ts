import { describe, expect, it } from 'vitest'
import { countingLessons } from './data/counting'
import { retiredVocabulary, vocabulary, vocabularyCategories, type VocabularyCategory } from './data/vocabulary'
import {
  countingMemoryPool, distinctAudioCards, markMemoryCard, memoryDeck, memoryPool, memoryReading, memorySpeechText, memorySwipe, memoryTap,
  parseVocabularyCategories, searchVocabulary, spokenMeaning, startMemoryRound,
} from './memorize'

describe('암기 카드', () => {
  it('조수사 도감 28개 단원의 392개 읽기를 암기 카드로 제공한다', () => {
    expect(countingLessons.filter(lesson => lesson.group === 'counter')).toHaveLength(17)
    expect(countingLessons.filter(lesson => lesson.group === 'time')).toHaveLength(11)
    const deck = countingMemoryPool(undefined, 'glyph')
    expect(deck).toHaveLength(392)
    expect(new Set(deck.map(card => card.id)).size).toBe(deck.length)
    for (const lesson of countingLessons) {
      const cards = countingMemoryPool(lesson.id, 'meaning')
      expect(cards.map(card => [card.glyph, memorySpeechText(card), card.meaning])).toEqual(
        lesson.forms.map(form => [form.glyph, form.readings[0], form.meaning]),
      )
      expect(cards.every(card => card.korean && card.romaji && card.example.japanese && card.example.korean)).toBe(true)
    }
    const people = countingMemoryPool('nin', 'glyph')
    expect(people[0]).toMatchObject({ glyph: '一人', kana: 'ひとり', romaji: 'hitori', meaning: '한 명' })
    expect(people[6].alternateReadings).toEqual(['しちにん'])
    expect(countingMemoryPool('hon', 'glyph')[0]).toMatchObject({ glyph: '一本', korean: '잇폰', romaji: 'ippon' })
    expect(countingMemoryPool('kai-floor', 'glyph')[2]).toMatchObject({ glyph: '三階', kana: 'さんがい', meaning: '3층' })
    expect(countingMemoryPool('date', 'glyph')[19]).toMatchObject({ glyph: '20日', kana: 'はつか' })
    expect(countingMemoryPool('duration', 'glyph')[3]).toMatchObject({ glyph: '一日', kana: 'いちにち' })
    const audio = countingMemoryPool(undefined, 'audio')
    expect(audio.length).toBeLessThan(deck.length)
    expect(new Set(audio.map(card => card.romaji)).size).toBe(audio.length)
  })

  it('한국어 뜻을 재생할 때만 괄호 속 설명을 제외한다', () => {
    const word = searchVocabulary('greetings', 'こんにちは')[0]
    expect(word.meaning).toBe('안녕하세요 (낮 인사)')
    expect(spokenMeaning(word.meaning)).toBe('안녕하세요')
    expect(spokenMeaning('안녕（인사）, 잘 가요 (작별)')).toBe('안녕, 잘 가요')
    expect(spokenMeaning('(설명)')).toBe('')
    expect(spokenMeaning('남자, 남성')).toBe('남자, 남성')
    for (const word of vocabulary) expect(spokenMeaning(word.meaning)).not.toMatch(/[()（）]/u)
  })
  it('기초 단어장 전체의 발음에 저장된 읽기를 사용한다', () => {
    for (const card of vocabulary) {
      expect(card.kana.trim(), card.id).not.toBe('')
      expect(memorySpeechText(card), card.id).toBe(card.kana)
    }
    const word = memoryPool('vocabulary', 'audio', false, 'people').find(item => item.glyph === '私')!
    expect(memoryReading(word)).toBe('와타시(watashi)')
    expect(memorySpeechText(word)).toBe('わたし')
    expect(memorySpeechText(searchVocabulary('home', '箸')[0])).toBe('はし')
    expect(memorySpeechText(searchVocabulary('time', '明日')[0])).toBe('あした')
  })
  it('저장된 읽기가 없으면 일본어 원래 표기를 재생한다', () => {
    const [retired] = retiredVocabulary.filter(card => !card.kana)
    expect(memorySpeechText(retired)).toBe(retired.glyph)
    const [kana] = memoryPool('katakana', 'glyph', false)
    expect(memorySpeechText(kana)).toBe(kana.glyph)
  })
  it('숫자·수량 18개를 카드에 적힌 가나 읽기로 재생한다', () => {
    const cards = memoryPool('vocabulary', 'glyph', false, 'numbers')
    expect(cards.map(memorySpeechText)).toEqual([
      'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう', 'じゅう',
      'ひゃく', 'せん', 'まん', 'ひとつ', 'ふたつ', 'みっつ', 'よっつ', 'いくつ',
    ])
    expect(cards.map(card => card.glyph)).toEqual([
      '一', '二', '三', '四', '五', '六', '七', '八', '九', '十',
      '百', '千', '万', '一つ', '二つ', '三つ', '四つ', 'いくつ',
    ])
  })
  it('기본 가나를 중복 없이 요청한 수만큼 뽑고 음성의 동음 표기를 피한다', () => {
    const pool = memoryPool('hiragana', 'glyph', false)
    expect(pool).toHaveLength(46)
    expect(new Set(memoryDeck(pool, 27).map(card => card.id)).size).toBe(27)
    const katakana = memoryPool('katakana', 'audio', true)
    expect(katakana.length).toBeGreaterThan(46)
    expect(new Set(katakana.map(card => card.phoneticKey)).size).toBe(katakana.length)
  })

  it('단어·문장 카드의 뜻과 한글·로마자 발음 및 파(pa) 표기를 제공한다', () => {
    const words = memoryPool('words', 'glyph', false)
    const sentences = memoryPool('sentences', 'audio', false)
    expect(words).toHaveLength(12)
    expect(sentences).toHaveLength(12)
    expect([...words, ...sentences].every(card => card.meaning && card.romaji && card.korean)).toBe(true)
    expect(memoryPool('words', 'meaning', false)).toEqual(words)
    expect(memoryPool('sentences', 'meaning', false)).toEqual(sentences)
    const pa = memoryPool('hiragana', 'glyph', true).find(card => card.glyph === 'ぱ')!
    expect(memoryReading(pa)).toBe('파(pa)')
  })

  it('기초 단어장 216개를 12개 카테고리로 나누고 선택한 장에서만 출제한다', () => {
    const chapters = Object.keys(vocabularyCategories) as VocabularyCategory[]
    const full = memoryPool('vocabulary', 'glyph', false)
    expect(chapters).toHaveLength(12)
    expect(full).toHaveLength(216)
    expect(new Set(full.map(item => item.id)).size).toBe(216)
    for (const chapter of chapters) {
      const selected = memoryPool('vocabulary', 'glyph', false, chapter)
      expect(selected).toEqual(vocabulary.filter(item => item.category === chapter))
      expect(selected).toHaveLength(18)
    }
    const audio = memoryPool('vocabulary', 'audio', false)
    expect(new Set(audio.map(item => item.romaji)).size).toBe(audio.length)
    expect(audio.length).toBeLessThanOrEqual(full.length)
    expect(memoryPool('vocabulary', 'glyph', false, 'school')[0].example).toEqual({
      japanese: '{毎日|まいにち}、{学校|がっこう}に{行|い}きます。',
      korean: '매일 학교에 가요.',
    })
    const meaning = memoryPool('vocabulary', 'meaning', false, 'school')
    expect(meaning).toEqual(memoryPool('vocabulary', 'glyph', false, 'school'))
    expect(meaning[0]).toMatchObject({ glyph: '学校', meaning: '학교' })
  })

  it('모든 카드에 일본어 예문과 한국어 번역이 있고 가나가 예문에 나온다', () => {
    for (const topic of ['hiragana', 'katakana', 'words', 'sentences', 'vocabulary'] as const) {
      for (const item of memoryPool(topic, 'glyph', true)) {
        expect(item.example.japanese).toMatch(/[ぁ-んァ-ヶ一-龯]/)
        expect(item.example.korean).toMatch(/[가-힣]/)
        expect(item.example.japanese.replace(/\{[^{}|]+\|[^{}|]+\}/g, '')).not.toMatch(/[{}|]/)
        if (item.kanaId) expect(item.example.japanese).toContain(item.glyph)
      }
    }
  })

  it('목록에서 전체를 보여주고 표기, 뜻, 가나 읽기와 로마자로 검색한다', () => {
    expect(searchVocabulary('all', '　')).toHaveLength(216)
    expect(searchVocabulary('school', '')).toHaveLength(18)
    for (const query of ['学校', '학교', 'がっこう', 'ガッコウ', ' ＧＡＫＫＯＵ ']) {
      expect(searchVocabulary('school', query).map(item => item.glyph)).toContain('学校')
    }
    expect(searchVocabulary('people', 'gakkou')).toEqual([])
    expect(searchVocabulary('greetings', 'またあした').map(item => item.glyph)).toEqual(['また明日'])
    expect(searchVocabulary('all', 'zz-no-such-word')).toEqual([])
  })

  it('검색 후 듣기 카드에 같은 발음이 중복되지 않고 선택한 표기는 유지한다', () => {
    const filtered = searchVocabulary('all', '買う')
    expect(distinctAudioCards(filtered).map(item => item.glyph)).toContain('買う')
    const allAudio = distinctAudioCards(searchVocabulary('all', ''))
    expect(allAudio).toEqual(memoryPool('vocabulary', 'audio', false))
  })

  it('선택한 카테고리를 합치고 기존 단일 카테고리와 전체 설정을 읽는다', () => {
    const categories = parseVocabularyCategories('school,food,food,invalid')
    expect(categories).toEqual(['school', 'food'])
    expect(parseVocabularyCategories('school')).toEqual(['school'])
    expect(parseVocabularyCategories('all')).toEqual([])
    expect(memoryPool('vocabulary', 'glyph', false, categories)).toHaveLength(36)
    expect(searchVocabulary(categories, '')).toHaveLength(36)
    expect(searchVocabulary(categories, 'gakkou')).toEqual(searchVocabulary('school', 'gakkou'))
    expect(memoryPool('vocabulary', 'glyph', false, [])).toHaveLength(216)
  })

  it('첫 라운드에서 몰랐던 카드만 반복하고 완료된 카드에는 응답을 더하지 않는다', () => {
    const cards = memoryPool('hiragana', 'glyph', false).slice(0, 3)
    const end = [false, true, false].reduce(markMemoryCard, startMemoryRound(cards))
    expect(end.position).toBe(3)
    expect(end.missed).toEqual([cards[0], cards[2]])
    expect(markMemoryCard(end, false)).toBe(end)
    const retry = [true, false].reduce(markMemoryCard, startMemoryRound(end.missed, 2, end.known))
    expect(retry.known).toBe(2)
    expect(retry.missed).toEqual([cards[2]])
    expect(retry.number).toBe(2)
  })

  it('위아래 스와이프는 몰라요, 좌우 스와이프는 알아요로 처리한다', () => {
    expect(memorySwipe(-70, 2)).toBe(true)
    expect(memorySwipe(5, -70)).toBe(false)
    expect(memorySwipe(70, -7)).toBe(true)
    expect(memorySwipe(-5, 70)).toBe(false)
    expect(memorySwipe(20, 40)).toBeUndefined()
  })

  it('이전 응답을 고치면 중복 집계 없이 오답 목록을 갱신한다', () => {
    const cards = memoryPool('hiragana', 'glyph', false).slice(0, 3)
    const start = startMemoryRound(cards, 2, 4)
    const skipped = markMemoryCard(start, true, 1)
    expect(skipped.position).toBe(0)
    const wrong = markMemoryCard(skipped, false, 0)
    expect(wrong.missed).toEqual([cards[0]])
    expect(wrong.position).toBe(2)
    const fixed = markMemoryCard(wrong, true, 0)
    expect(fixed.known).toBe(6)
    expect(fixed.missed).toEqual([])
    expect(markMemoryCard(fixed, true, 0).known).toBe(6)
    expect(markMemoryCard(fixed, false, 1).missed).toEqual([cards[1]])
  })

  it('가운데 3분의 1을 무시하고 양쪽 터치를 구분한다', () => {
    expect(memoryTap(0)).toBe(false)
    expect(memoryTap(.329)).toBe(false)
    expect(memoryTap(.5)).toBeUndefined()
    expect(memoryTap(1 / 3)).toBeUndefined()
    expect(memoryTap(2 / 3)).toBe(true)
    expect(memoryTap(1)).toBe(true)
  })

  it('순서대로 모드는 선택한 주제의 수록 순서를 유지한다', () => {
    const category = memoryPool('vocabulary', 'glyph', false, 'school')
    expect(memoryDeck(category, 3, false).map(card => card.glyph)).toEqual(['学校', '大学', '教室'])
    expect(memoryDeck(category, category.length, false)).toEqual(category)
  })
})
