import { Capacitor } from '@capacitor/core'
import { TextToSpeech } from '@capacitor-community/text-to-speech'
import { useEffect, useRef, useState } from 'react'
import { usePreferences } from './preferences'

const unavailable = '일본어 음성을 사용할 수 없어요. 기기의 일본어 음성 설정을 확인해 주세요.'
const japanese = (language: string) => /^ja(?:[-_]|$)/i.test(language)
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
  return available.flatMap((voice, index) => japanese(voice.lang)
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

async function startSpeech(text: string, rate: number, key: string, signal: AbortSignal) {
  if (Capacitor.isNativePlatform()) {
    const voice = key ? (await voices()).find(option => option.key === key) : undefined
    if (signal.aborted) return
    signal.addEventListener('abort', () => void TextToSpeech.stop().catch(() => {}), { once: true })
    await TextToSpeech.speak({ text, lang: 'ja-JP', rate, voice: voice?.index })
    return
  }
  const engine = browserEngine()
  const all = engine?.getVoices() ?? []
  const voice = all.find(option => japanese(option.lang) && (option.voiceURI || option.name) === key)
    ?? all.find(option => japanese(option.lang))
  if (!engine || !voice) throw Error(unavailable)
  if (signal.aborted) return
  await new Promise<void>((resolve, reject) => {
    const message = new SpeechSynthesisUtterance(text)
    message.voice = voice
    message.lang = voice.lang
    message.rate = rate
    message.onend = () => resolve()
    message.onerror = () => reject(Error(unavailable))
    signal.addEventListener('abort', () => engine.cancel(), { once: true })
    engine.cancel()
    engine.speak(message)
  })
}

export async function speak(text: string, rate: number, key: string, request: AbortSignal) {
  if (request.aborted) throw Error(unavailable)
  const playback = new AbortController()
  const cancel = () => playback.abort()
  request.addEventListener('abort', cancel, { once: true })
  const timeout = setTimeout(cancel, 15000)
  try {
    await Promise.race([
      new Promise<never>((_, reject) => {
        playback.signal.addEventListener('abort', () => reject(Error(unavailable)), { once: true })
      }),
      startSpeech(text, rate, key, playback.signal),
    ])
  } finally {
    clearTimeout(timeout)
    request.removeEventListener('abort', cancel)
  }
}

export function useSpeech() {
  const [preferences] = usePreferences()
  const [status, setStatus] = useState<'idle' | 'playing' | 'finished' | 'error'>('idle')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function play(text: string) {
    request.current?.abort()
    const current = new AbortController()
    request.current = current
    setStatus('playing')
    try {
      await speak(text, preferences.rate, preferences.voice, current.signal)
      if (current.signal.aborted) return false
      setStatus('finished')
      return true
    } catch {
      if (!current.signal.aborted) setStatus('error')
      return false
    } finally {
      if (request.current === current) request.current = null
    }
  }
  function stop() {
    request.current?.abort()
    setStatus('idle')
  }
  return { play, stop, status, error: status === 'error' ? unavailable : '' }
}
