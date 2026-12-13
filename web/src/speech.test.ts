import { TextToSpeech } from '@capacitor-community/text-to-speech'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { speak } from './speech'

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('@capacitor-community/text-to-speech', () => ({
  TextToSpeech: { getSupportedVoices: vi.fn(), speak: vi.fn(), stop: vi.fn() },
}))

describe('Android 일본어 발음 재생', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(TextToSpeech.stop).mockResolvedValue(undefined)
  })
  afterEach(() => vi.useRealTimers())

  it('음성 목록을 불러오던 중 카드가 바뀌면 이전 음성을 재생하지 않는다', async () => {
    let deliver!: (value: Awaited<ReturnType<typeof TextToSpeech.getSupportedVoices>>) => void
    vi.mocked(TextToSpeech.getSupportedVoices).mockReturnValue(new Promise(resolve => { deliver = resolve }))
    const controller = new AbortController()
    const result = expect(speak('いぬ', 1, 'ja-voice', controller.signal)).rejects.toThrow()
    controller.abort()
    deliver({ voices: [] })
    await result
    expect(TextToSpeech.speak).not.toHaveBeenCalled()
    expect(TextToSpeech.stop).not.toHaveBeenCalled()
  })

  it('엔진에서 완료 응답이 없으면 재생을 중지하고 오류를 돌려준다', async () => {
    vi.useFakeTimers()
    vi.mocked(TextToSpeech.speak).mockReturnValue(new Promise(() => {}))
    const result = expect(speak('ねこ', 1, '', new AbortController().signal)).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(15_000)
    await result
    expect(TextToSpeech.speak).toHaveBeenCalledWith({ text: 'ねこ', lang: 'ja-JP', rate: 1, voice: undefined })
    expect(TextToSpeech.stop).toHaveBeenCalledTimes(1)
  })

  it('정상 재생이 끝나면 이후 카드 이동 때 엔진을 취소하지 않는다', async () => {
    vi.mocked(TextToSpeech.speak).mockResolvedValue(undefined)
    const controller = new AbortController()
    await speak('みず', 0.8, '', controller.signal)
    controller.abort()
    expect(TextToSpeech.stop).not.toHaveBeenCalled()
  })

  it('한국어 뜻은 선택한 일본어 음성을 적용하지 않고 한국어로 읽는다', async () => {
    vi.mocked(TextToSpeech.speak).mockResolvedValue(undefined)
    await speak('학교', 1, 'ja-voice', new AbortController().signal, 'ko-KR')
    expect(TextToSpeech.getSupportedVoices).not.toHaveBeenCalled()
    expect(TextToSpeech.speak).toHaveBeenCalledWith({ text: '학교', lang: 'ko-KR', rate: 1, voice: undefined })
  })
})
