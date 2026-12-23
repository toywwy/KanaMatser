import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

export const isAndroid = Capacitor.getPlatform() === 'android'

export interface AutoplayOptions {
  delayMs: number
  rate: number
  voice: string
  readMeaning: boolean
  loop: boolean
}
interface AutoplaySpeech {
  glyph: string
  spoken: string
  meaning: string
}
interface PlaybackState {
  session: string
  index: number
  phase: 'speaking' | 'waiting' | 'paused' | 'complete' | 'stopped'
  error: string
}
type Control = 'play' | 'pause' | 'stop' | 'previous' | 'next'
type AudioOutputChange = { change: 'checking' | 'external' | 'speaker' }

const native = registerPlugin<{
  start(options: AutoplayOptions & { cards: AutoplaySpeech[]; session: string }): Promise<void>
  control(options: Partial<AutoplayOptions> & { action: Control | 'settings'; session: string }): Promise<void>
  setScreenOn(options: { enabled: boolean }): Promise<void>
  addListener(event: 'state', listener: (state: PlaybackState) => void): Promise<PluginListenerHandle>
  addListener(event: 'audioOutputChanged', listener: (event: AudioOutputChange) => void): Promise<PluginListenerHandle>
}>('KanaAutoplay')

const startError = 'Android에서 자동 재생을 시작하지 못했어요. 다시 시도해 주세요.'

export function useAndroidAutoplay(enabled: boolean, cards: AutoplaySpeech[], options: AutoplayOptions) {
  const [session] = useState(() => crypto.randomUUID())
  const started = useRef(false)
  const [state, setState] = useState<PlaybackState>({ session, index: 0, phase: 'speaking', error: '' })

  async function start() {
    started.current = true
    setState({ session, index: 0, phase: 'speaking', error: '' })
    try {
      await native.start({ ...options, session, cards })
    } catch {
      started.current = false
      setState({ session, index: 0, phase: 'stopped', error: startError })
    }
  }

  const begin = useEffectEvent(start)
  useEffect(() => {
    if (!enabled) return
    let active = true
    let requested = false
    const subscription = native.addListener('state', next => {
      if (active && next.session === session) setState(next)
    })
    void subscription.then(async () => {
      if (!active) return
      requested = true
      await begin()
    }).catch(() => {
      if (active) setState({ session, index: 0, phase: 'stopped', error: startError })
    })
    return () => {
      active = false
      void subscription.then(listener => listener.remove()).catch(() => {})
      if (requested) void native.control({ session, action: 'stop' }).catch(() => {})
      started.current = false
    }
  }, [enabled, session])

  useEffect(() => {
    if (enabled && started.current) void native.control({ ...options, session, action: 'settings' }).catch(() => {})
  }, [enabled, options, session])

  function control(action: Control) {
    if (action === 'play' && state.phase === 'stopped') {
      void start()
      return
    }
    void native.control({ session, action }).catch(() => {})
  }

  return { state, control }
}

export function useAudioOutputChange(onChange: (event: AudioOutputChange) => void) {
  const change = useEffectEvent(onChange)
  useEffect(() => {
    if (!isAndroid) return
    let active = true
    const subscription = native.addListener('audioOutputChanged', event => {
      if (active) change(event)
    })
    void subscription.catch(() => {})
    return () => {
      active = false
      void subscription.then(listener => listener.remove()).catch(() => {})
    }
  }, [])
}

export function useScreenOn(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    if (isAndroid) {
      void native.setScreenOn({ enabled: true }).catch(() => {})
      return () => { void native.setScreenOn({ enabled: false }).catch(() => {}) }
    }

    if (!navigator.wakeLock) return
    let active = true
    let pending = false
    let lock: WakeLockSentinel | undefined
    async function acquire() {
      if (pending || lock?.released === false || document.visibilityState !== 'visible') return
      pending = true
      try {
        const requested = await navigator.wakeLock.request('screen')
        if (active) lock = requested
        else await requested.release()
      } catch {
        // The browser can decline when the page is hidden or battery saver is enabled.
      } finally {
        pending = false
      }
    }
    void acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', acquire)
      if (lock && !lock.released) void lock.release().catch(() => {})
    }
  }, [enabled])
}
