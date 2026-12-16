import { useEffect, useState } from 'react'
import { normalizeCustomCard, validCustomCard, type CustomCard, type CustomCardDraft, type CustomCardKind } from './customCards'
import { kanaById } from './data/extended'
import { isSuccess, modes, type Attempt, type Skill } from './study'
import { vocabularyById, type VocabularyAttempt, type VocabularyBookmark, type VocabularyMark } from './vocabularyStudy'

export interface SkillProgress {
  key: string
  kanaId: string
  skill: Skill
  mastery: number
  attempts: number
  correctCount: number
  incorrectCount: number
  consecutiveSuccess: number
  averageResponseMs: number
  lastReviewedAt: number
  nextReviewAt: number
  intervalStep: number
}

const day = 86_400_000
const intervals = [1, 3, 7, 14, 30]
const changed = 'kana-history-change'
export const skills: Skill[] = ['glyph-to-reading', 'reading-to-glyph', 'audio-to-glyph']
export const skillTitles: Record<Skill, string> = {
  'glyph-to-reading': '모양 → 발음',
  'reading-to-glyph': '발음 → 모양',
  'audio-to-glyph': '듣기 → 모양',
}
export const progressKey = (kanaId: string, skill: Skill) => `${kanaId}:${skill}`
// Conversion and memory matching have their own scores; they don't demonstrate a core skill.
const affectsMastery = (attempt: Attempt) => attempt.questionType !== 'convert' && attempt.questionType !== 'memory'

export function advance(attempt: Attempt, previous?: SkillProgress): SkillProgress {
  const success = isSuccess(attempt.result)
  const step = Math.min(intervals.length - 1, (previous?.intervalStep ?? -1) + 1)
  const intervalStep = !success ? -1 : attempt.rating === 'easy' ? Math.max(1, step)
    : attempt.rating === 'hard' ? previous?.intervalStep ?? -1 : step
  const interval = !success ? 0 : attempt.rating === 'hard' ? 600_000 : intervals[intervalStep] * day
  const consecutive = success ? (previous?.consecutiveSuccess ?? 0) + 1 : 0
  const attempts = (previous?.attempts ?? 0) + 1
  return {
    key: progressKey(attempt.kanaId, attempt.skill),
    kanaId: attempt.kanaId,
    skill: attempt.skill,
    mastery: Math.min(5, consecutive + 1),
    attempts,
    correctCount: (previous?.correctCount ?? 0) + Number(success),
    incorrectCount: (previous?.incorrectCount ?? 0) + Number(!success),
    consecutiveSuccess: consecutive,
    averageResponseMs: ((previous?.averageResponseMs ?? 0) * (attempts - 1) + attempt.responseMs) / attempts,
    lastReviewedAt: attempt.answeredAt,
    nextReviewAt: attempt.answeredAt + interval,
    intervalStep,
  }
}

function rebuildProgress(attempts: Attempt[]) {
  const byKey = new Map<string, SkillProgress>()
  attempts.sort((a, b) => a.answeredAt - b.answeredAt || a.id.localeCompare(b.id))
  for (const attempt of attempts) {
    if (!affectsMastery(attempt)) continue
    const key = progressKey(attempt.kanaId, attempt.skill)
    byKey.set(key, advance(attempt, byKey.get(key)))
  }
  return byKey
}

let connection: Promise<IDBDatabase> | undefined
const historyStores = ['attempts', 'progress', 'vocabularyAttempts', 'vocabularyBookmarks']
const stores = [...historyStores, 'customCards']
function database() {
  if (connection) return connection
  connection = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('kana-master', 5)
    let blocked = false
    request.onupgradeneeded = event => {
      request.result.createObjectStore('customCards', { keyPath: 'id' })
      if (event.oldVersion >= 4) return
      request.result.createObjectStore('vocabularyBookmarks', { keyPath: 'wordId' })
      if (event.oldVersion >= 3) return
      request.result.createObjectStore('vocabularyAttempts', { keyPath: 'id' })
      if (event.oldVersion >= 2) return
      const transaction = request.transaction!
      const attempts = event.oldVersion === 0
        ? request.result.createObjectStore('attempts', { keyPath: 'id' })
        : transaction.objectStore('attempts')
      attempts.createIndex('byKanaSkill', ['kanaId', 'skill'])
      if (event.oldVersion === 0) {
        request.result.createObjectStore('progress', { keyPath: 'key' })
      } else {
        // Repair existing schedules calculated in write order.
        const progress = transaction.objectStore('progress')
        const saved = attempts.getAll()
        saved.onsuccess = () => {
          progress.clear()
          rebuildProgress(saved.result).forEach(entry => progress.put(entry))
        }
      }
    }
    request.onblocked = () => {
      blocked = true
      reject(Error('다른 탭의 Kana Master를 닫고 다시 시도해 주세요.'))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      if (blocked) { db.close(); return }
      db.onversionchange = () => { db.close(); connection = undefined }
      resolve(db)
    }
  }).catch(error => { connection = undefined; throw error })
  return connection
}

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function done(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? Error('저장 작업이 중단됐어요.'))
  })
}

async function readHistory(transaction?: IDBTransaction) {
  const source = transaction ?? (await database()).transaction(historyStores)
  const [attempts, progress, vocabularyAttempts, vocabularyBookmarks] = await Promise.all([
    result<Attempt[]>(source.objectStore('attempts').getAll()),
    result<SkillProgress[]>(source.objectStore('progress').getAll()),
    result<VocabularyAttempt[]>(source.objectStore('vocabularyAttempts').getAll()),
    result<VocabularyBookmark[]>(source.objectStore('vocabularyBookmarks').getAll()),
  ])
  return { attempts, progress, vocabularyAttempts, vocabularyBookmarks }
}

async function write(update: (transaction: IDBTransaction) => Promise<void>) {
  const db = await database()
  const transaction = db.transaction(stores, 'readwrite')
  const completion = done(transaction)
  try {
    await Promise.all([update(transaction), completion])
  } catch (error) {
    try { transaction.abort() } catch { /* The transaction may already have closed. */ }
    throw error
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(changed))
}

export async function readCustomCards() {
  const db = await database()
  const cards = await result<CustomCard[]>(db.transaction('customCards').objectStore('customCards').getAll())
  return cards.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
}

export async function saveCustomCard(kind: CustomCardKind, draft: CustomCardDraft, id?: string) {
  const content = normalizeCustomCard(draft)
  const cardId = id ?? 'custom-' + crypto.randomUUID()
  await write(async transaction => {
    const cards = transaction.objectStore('customCards')
    const previous = id ? await result<CustomCard | undefined>(cards.get(id)) : undefined
    if (id && previous?.kind !== kind) throw Error('편집할 카드를 찾을 수 없어요. 목록을 다시 열어 주세요.')
    const updatedAt = Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1)
    await result(cards.put({ ...content, id: cardId, kind, createdAt: previous?.createdAt ?? updatedAt, updatedAt } satisfies CustomCard))
  })
  return cardId
}

export async function deleteCustomCard(id: string) {
  await write(async transaction => { await result(transaction.objectStore('customCards').delete(id)) })
}

export function useCustomCards(enabled = true) {
  const [state, setState] = useState<{ cards: CustomCard[]; loading: boolean; error: string }>(
    { cards: [], loading: true, error: '' },
  )
  useEffect(() => {
    if (!enabled) return
    let active = true
    let request = 0
    const refresh = () => {
      const version = ++request
      void readCustomCards().then(cards => {
        if (active && version === request) setState({ cards, loading: false, error: '' })
      }).catch(() => {
        if (active && version === request) setState(previous => ({ ...previous, loading: false, error: '내 카드를 읽을 수 없어요.' }))
      })
    }
    refresh()
    window.addEventListener(changed, refresh)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      window.removeEventListener(changed, refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [enabled])
  return state
}

export async function saveVocabularyAttempt(attempt: VocabularyAttempt) {
  await write(async transaction => {
    await result(transaction.objectStore('vocabularyAttempts').put(attempt))
  })
}

export async function setVocabularyMark(wordId: string, mark: VocabularyMark) {
  await write(async transaction => {
    const marks = transaction.objectStore('vocabularyBookmarks')
    const previous = await result<VocabularyBookmark | undefined>(marks.get(wordId))
    const updatedAt = Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1)
    await result(marks.put({ wordId, mark, updatedAt } satisfies VocabularyBookmark))
  })
}

export function useVocabularyBookmarks(enabled: boolean) {
  const [bookmarks, update] = useState<VocabularyBookmark[]>([])
  useEffect(() => {
    if (!enabled) return
    let active = true
    const refresh = async () => {
      try {
        const db = await database()
        const saved = await result<VocabularyBookmark[]>(db.transaction('vocabularyBookmarks').objectStore('vocabularyBookmarks').getAll())
        if (active) update(saved)
      } catch {
        // Saving the mark shows a retryable error in the mark picker.
      }
    }
    void refresh()
    window.addEventListener(changed, refresh)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      window.removeEventListener(changed, refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [enabled])
  return bookmarks
}

export async function saveAttempt(attempt: Attempt, { replace = false } = {}) {
  await write(async transaction => {
    const attempts = transaction.objectStore('attempts')
    const progress = transaction.objectStore('progress')
    const key = progressKey(attempt.kanaId, attempt.skill)
    const [duplicate, previous] = await Promise.all([
      result(attempts.getKey(attempt.id)),
      result<SkillProgress | undefined>(progress.get(key)),
    ])
    const correcting = duplicate !== undefined
    if (correcting && !replace) return
    attempts.put(attempt)
    if (!affectsMastery(attempt)) return
    if (!correcting && (!previous || attempt.answeredAt > previous.lastReviewedAt)) {
      progress.put(advance(attempt, previous))
    } else {
      const relevant = await result<Attempt[]>(attempts.index('byKanaSkill').getAll([attempt.kanaId, attempt.skill]))
      progress.put(rebuildProgress(relevant).get(key)!)
    }
  })
}

const attemptTypes = new Set([...Object.keys(modes), 'match', 'memory', 'speed', 'similar', 'audio-card'])

function validAttempt(value: unknown): value is Attempt {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Partial<Attempt>
  const success = item.result === 'known' || item.result === 'correct'
  return typeof item.id === 'string' && item.id.length > 0 && item.id.length <= 256
    && typeof item.sessionId === 'string' && item.sessionId.length > 0 && item.sessionId.length <= 256
    && typeof item.kanaId === 'string' && kanaById.has(item.kanaId)
    && Boolean(item.questionType && attemptTypes.has(item.questionType))
    && Boolean(item.skill && skills.includes(item.skill))
    && (item.source === 'objective' && (item.result === 'correct' || item.result === 'incorrect')
      || item.source === 'self-assessment' && (item.result === 'known' || item.result === 'unknown'))
    && (success ? ['good', 'easy', 'hard'].includes(item.rating ?? '') : item.rating === 'again')
    && typeof item.isRetry === 'boolean'
    && Number.isSafeInteger(item.answeredAt) && item.answeredAt! >= 0 && item.answeredAt! <= 8_640_000_000_000_000 - 30 * day
    && Number.isFinite(item.responseMs) && item.responseMs! >= 0 && item.responseMs! <= 24 * 60 * 60 * 1000
}

function validVocabularyAttempt(value: unknown): value is VocabularyAttempt {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Partial<VocabularyAttempt>
  return typeof item.id === 'string' && item.id.length > 0 && item.id.length <= 256
    && typeof item.wordId === 'string' && typeof item.category === 'string'
    && vocabularyById.get(item.wordId)?.category === item.category
    && (item.mode === 'memorize' || item.mode === 'meaning' || item.mode === 'match')
    && typeof item.correct === 'boolean'
    && Number.isSafeInteger(item.answeredAt) && item.answeredAt! >= 0 && item.answeredAt! <= 8_640_000_000_000_000
}

function validVocabularyBookmark(value: unknown): value is VocabularyBookmark {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Partial<VocabularyBookmark>
  return typeof item.wordId === 'string' && vocabularyById.has(item.wordId)
    && (item.mark === 'none' || item.mark === 'star' || item.mark === 'triangle')
    && Number.isSafeInteger(item.updatedAt) && item.updatedAt! >= 0 && item.updatedAt! <= 8_640_000_000_000_000
}

function readBackup(text: string) {
  let data: { version?: unknown; attempts?: unknown; vocabularyAttempts?: unknown; vocabularyBookmarks?: unknown; customCards?: unknown }
  try { data = JSON.parse(text) } catch { throw Error('JSON 백업 파일을 읽을 수 없어요.') }
  if (!data || data.version !== 1 || !Array.isArray(data.attempts) || !data.attempts.every(validAttempt)
    || (data.vocabularyAttempts !== undefined
      && (!Array.isArray(data.vocabularyAttempts) || !data.vocabularyAttempts.every(validVocabularyAttempt)))
    || (data.vocabularyBookmarks !== undefined
      && (!Array.isArray(data.vocabularyBookmarks) || !data.vocabularyBookmarks.every(validVocabularyBookmark)))
    || (data.customCards !== undefined
      && (!Array.isArray(data.customCards) || !data.customCards.every(validCustomCard)))) {
    throw Error('지원하지 않거나 손상된 학습 기록 파일이에요.')
  }
  return {
    attempts: data.attempts as Attempt[],
    vocabularyAttempts: (data.vocabularyAttempts ?? []) as VocabularyAttempt[],
    vocabularyBookmarks: (data.vocabularyBookmarks ?? []) as VocabularyBookmark[],
    customCards: (data.customCards ?? []) as CustomCard[],
  }
}

export const parseBackup = (text: string) => readBackup(text).attempts

export async function exportHistory() {
  const db = await database()
  const transaction = db.transaction(stores)
  const [{ attempts, vocabularyAttempts, vocabularyBookmarks }, customCards] = await Promise.all([
    readHistory(transaction), result<CustomCard[]>(transaction.objectStore('customCards').getAll()),
  ])
  return JSON.stringify({ version: 1, attempts, ...(vocabularyAttempts.length ? { vocabularyAttempts } : {}),
    ...(vocabularyBookmarks.length ? { vocabularyBookmarks } : {}), ...(customCards.length ? { customCards } : {}) }, null, 2)
}

export async function importHistory(text: string) {
  const imported = readBackup(text)
  let added = 0
  await write(async transaction => {
    const attempts = transaction.objectStore('attempts')
    const progress = transaction.objectStore('progress')
    const vocabularyStore = transaction.objectStore('vocabularyAttempts')
    const known = await result<Attempt[]>(attempts.getAll())
    const combined = new Map(known.map(attempt => [attempt.id, attempt]))
    for (const attempt of imported.attempts) {
      if (combined.has(attempt.id)) continue
      attempts.add(attempt)
      combined.set(attempt.id, attempt)
      added++
    }
    progress.clear()
    rebuildProgress([...combined.values()]).forEach(entry => progress.put(entry))
    if (imported.vocabularyAttempts.length) {
      const ids = new Set(await result(vocabularyStore.getAllKeys()))
      for (const attempt of imported.vocabularyAttempts) {
        if (ids.has(attempt.id)) continue
        vocabularyStore.add(attempt)
        ids.add(attempt.id)
        added++
      }
    }
    if (imported.vocabularyBookmarks.length) {
      const marks = transaction.objectStore('vocabularyBookmarks')
      const saved = new Map((await result<VocabularyBookmark[]>(marks.getAll())).map(mark => [mark.wordId, mark]))
      for (const mark of imported.vocabularyBookmarks) {
        if ((saved.get(mark.wordId)?.updatedAt ?? -1) >= mark.updatedAt) continue
        marks.put(mark)
        saved.set(mark.wordId, mark)
        added++
      }
    }
    if (imported.customCards.length) {
      const cards = transaction.objectStore('customCards')
      for (const card of imported.customCards) {
        const previous = await result<CustomCard | undefined>(cards.get(card.id))
        if (previous && previous.updatedAt >= card.updatedAt) continue
        const { id, kind, createdAt, updatedAt } = card
        await result(cards.put({ ...normalizeCustomCard(card), id, kind, createdAt, updatedAt } satisfies CustomCard))
        added++
      }
    }
  })
  return added
}

export async function clearHistory() {
  await write(transaction => Promise.all([
    result(transaction.objectStore('attempts').clear()),
    result(transaction.objectStore('progress').clear()),
    result(transaction.objectStore('vocabularyAttempts').clear()),
    result(transaction.objectStore('vocabularyBookmarks').clear()),
  ]).then(() => {}))
}

export function useHistory() {
  const [history, update] = useState<Awaited<ReturnType<typeof readHistory>> & { loading: boolean; error: string }>({
    attempts: [], progress: [], vocabularyAttempts: [], vocabularyBookmarks: [], loading: true, error: '',
  })
  useEffect(() => {
    let active = true
    const refresh = () => void readHistory().then(data => {
      if (active) update({ ...data, loading: false, error: '' })
    }).catch(() => {
      if (active) update(previous => ({ ...previous, loading: false, error: '기기에서 학습 기록을 읽을 수 없어요.' }))
    })
    refresh()
    window.addEventListener(changed, refresh)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      window.removeEventListener(changed, refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  return history
}

export function todayAttempts(attempts: readonly { answeredAt: number }[], now = Date.now()) {
  const start = new Date(now).setHours(0, 0, 0, 0)
  return attempts.filter(item => item.answeredAt >= start && item.answeredAt <= now).length
}

export function useClock() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const refresh = () => setNow(Date.now())
    const timer = window.setInterval(refresh, 15_000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  return now
}
