import { Capacitor } from '@capacitor/core'
import { TextToSpeech } from '@capacitor-community/text-to-speech'
import { useEffect, useRef, useState } from 'react'
import { usePreferences } from './preferences'

type SpeechLanguage = 'ja-JP' | 'ko-KR'
const unavailable = (language: SpeechLanguage) => {
  const name = language === 'ja-JP' ? '일본어' : '한국어'
  return `${name} 음성을 사용할 수 없어요. 기기의 ${name} 음성 설정을 확인해 주세요.`
}
const matchesLanguage = (language: SpeechLanguage, voiceLanguage: string) =>
  voiceLanguage.toLowerCase().split(/[-_]/)[0] === language.slice(0, 2)
const browserEngine = () => typeof window === 'undefined' ? undefined : window.speechSynthesis

interface Voice {
  key: string
  name: string
  index: number
}

async function voices(): Promise<Voice[]> {
  const available = Capacitor.isNativePlatform()
    ? (await TextToSpeech.getSupportedVoices()).voices
    : browserEngine()?.getVoices() ?? []
  return available.flatMap((voice, index) => matchesLanguage('ja-JP', voice.lang)
    ? [{ key: voice.voiceURI || voice.name, name: voice.name, index }]
    : [])
}

export function useJapaneseVoices() {
  const [list, setList] = useState<Voice[]>([])
  useEffect(() => {
    let active = true
    const refresh = () => void voices().then(result => { if (active) setList(result) }).catch(() => {})
    const engine = browserEngine()
    refresh()
    engine?.addEventListener('voiceschanged', refresh)
    return () => {
      active = false
      engine?.removeEventListener('voiceschanged', refresh)
    }
  }, [])
  return list
}

async function startSpeech(text: string, rate: number, key: string, signal: AbortSignal, language: SpeechLanguage) {
  if (Capacitor.isNativePlatform()) {
    const voice = key ? (await voices()).find(option => option.key === key) : undefined
    if (signal.aborted) return
    signal.addEventListener('abort', () => void TextToSpeech.stop().catch(() => {}), { once: true })
    await TextToSpeech.speak({ text, lang: language, rate, voice: voice?.index })
    return
  }
  const engine = browserEngine()
  const compatible = engine?.getVoices().filter(option => matchesLanguage(language, option.lang)) ?? []
  const voice = compatible.find(option => (option.voiceURI || option.name) === key) ?? compatible[0]
  if (!engine || !voice) throw Error(unavailable(language))
  if (signal.aborted) return
  await new Promise<void>((resolve, reject) => {
    const message = new SpeechSynthesisUtterance(text)
    message.voice = voice
    message.lang = voice.lang
    message.rate = rate
    message.onend = () => resolve()
    message.onerror = () => reject(Error(unavailable(language)))
    signal.addEventListener('abort', () => engine.cancel(), { once: true })
    engine.cancel()
    engine.speak(message)
  })
}

export async function speak(text: string, rate: number, key: string, request: AbortSignal, language: SpeechLanguage = 'ja-JP') {
  if (request.aborted) throw Error(unavailable(language))
  const playback = new AbortController()
  const cancel = () => playback.abort()
  request.addEventListener('abort', cancel, { once: true })
  const timeout = setTimeout(cancel, 15000)
  try {
    await Promise.race([
      new Promise<never>((_, reject) => {
        playback.signal.addEventListener('abort', () => reject(Error(unavailable(language))), { once: true })
      }),
      startSpeech(text, rate, language === 'ja-JP' ? key : '', playback.signal, language),
    ])
  } finally {
    clearTimeout(timeout)
    request.removeEventListener('abort', cancel)
  }
}

export function useSpeech() {
  const [preferences] = usePreferences()
  const [status, setStatus] = useState<'idle' | 'playing' | 'finished' | 'error'>('idle')
  const [failedLanguage, setFailedLanguage] = useState<SpeechLanguage>('ja-JP')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function play(text: string, language: SpeechLanguage = 'ja-JP') {
    request.current?.abort()
    const current = new AbortController()
    request.current = current
    setStatus('playing')
    try {
      await speak(text, preferences.rate, preferences.voice, current.signal, language)
      if (current.signal.aborted) return false
      setStatus('finished')
      return true
    } catch {
      if (!current.signal.aborted) {
        setFailedLanguage(language)
        setStatus('error')
      }
      return false
    } finally {
      if (request.current === current) request.current = null
    }
  }
  function stop() {
    request.current?.abort()
    setStatus('idle')
  }
  return { play, stop, status, error: status === 'error' ? unavailable(failedLanguage) : '' }
}
