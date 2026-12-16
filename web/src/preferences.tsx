import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { MemorizeSettings } from './memorize'
import type { VocabularyCategory } from './data/vocabulary'

interface Preferences {
  theme: 'light' | 'dark' | 'system'
  reading: 'korean' | 'romaji' | 'both'
  font: 'print' | 'school'
  rate: number
  voice: string
  goal: number
  showMemorizeAnswers: boolean
  shuffleMemorizeCards: boolean
  showAutoplayAnswers: boolean
  readVocabularyMeaning: boolean
  autoplayDelaySeconds: number
  loopAutoplay: boolean
  keepAutoplayScreenOn: boolean
  backgroundAutoplay: boolean
  showVocabularyJapanese: boolean
  showVocabularyMeaning: boolean
  memorizeSetup: MemorizeSettings
  vocabularyGameCategories?: VocabularyCategory[]
}

const defaults: Preferences = {
  theme: 'light', reading: 'korean', font: 'print', rate: 0.85, voice: '', goal: 20,
  showMemorizeAnswers: false, shuffleMemorizeCards: true,
  showAutoplayAnswers: true, readVocabularyMeaning: true, autoplayDelaySeconds: 2, loopAutoplay: true,
  keepAutoplayScreenOn: true, backgroundAutoplay: true,
  showVocabularyJapanese: true, showVocabularyMeaning: true,
  memorizeSetup: { topic: 'hiragana', prompt: 'glyph', extended: false, category: 'all', count: '10' },
}
const key = 'kana-master-preferences'
const PreferencesContext = createContext<[Preferences, (patch: Partial<Preferences>) => void]>([defaults, () => {}])

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<Preferences>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Preferences> | null
      return { ...defaults, ...saved, memorizeSetup: { ...defaults.memorizeSetup, ...saved?.memorizeSetup } }
    } catch {
      return defaults
    }
  })

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme
    document.documentElement.dataset.kanaFont = preferences.font
    try {
      localStorage.setItem(key, JSON.stringify(preferences))
    } catch {
      // Preferences still work for this tab when browser storage is unavailable.
    }
  }, [preferences])

  return (
    <PreferencesContext.Provider value={[preferences, patch => setPreferences(previous => ({ ...previous, ...patch }))]}>
      {children}
    </PreferencesContext.Provider>
  )
}

export function usePreferences() {
  return useContext(PreferencesContext)
}
