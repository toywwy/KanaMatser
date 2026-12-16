import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { endingParticles, particleComparisons, sentenceParticles } from './data/particles'
import { ExampleLine } from './ExampleLine'
import { ParticleGuide } from './ParticleGuide'

function markedParticles(japanese: string) {
  return [...japanese.matchAll(/\[\[([^\]]+)\]\]/gu)].map(match => match[1])
}

describe('회화 조사', () => {
  it('문장 속 조사 10개, 말끝 조사 3개와 예문의 표시를 확인한다', () => {
    expect(sentenceParticles.map(entry => entry.particle)).toEqual(['は', 'が', 'を', 'に', 'で', 'の', 'も', 'と', 'から', 'まで'])
    expect(endingParticles.map(entry => entry.particle)).toEqual(['か', 'ね', 'よ'])
    for (const { particle, example } of [...sentenceParticles, ...endingParticles]) {
      expect(markedParticles(example.japanese)).toEqual([particle])
      expect(example.spoken).toMatch(/^[\p{Script=Hiragana}、。？]+$/u)
      expect(example.translation).toBeTruthy()
    }
  })

  it('비교 예문은 해당 조사만 강조하고 후리가나와 함께 렌더링한다', () => {
    expect(particleComparisons.map(group => group.examples.flatMap(example => markedParticles(example.japanese))))
      .toEqual([['に', 'で'], ['は', 'が'], ['から', 'まで']])
    const example = sentenceParticles.find(entry => entry.particle === 'と')!.example
    const html = renderToStaticMarkup(createElement(ExampleLine, { text: example.japanese, showReading: true }))
    expect(html).toContain('友達<rt>ともだち</rt>')
    expect(html.match(/<mark>[^<]+<\/mark>/gu)).toEqual(['<mark>と</mark>'])
  })

  it('홈과 팝업에서 내용 제목을 적절한 단계로 표시한다', () => {
    const page = renderToStaticMarkup(createElement(ParticleGuide, {}))
    const modal = renderToStaticMarkup(createElement(ParticleGuide, { modal: true }))
    expect(page).toMatch(/<h1[^>]*>회화 조사<\/h1>/u)
    expect(modal).toMatch(/<h2[^>]*>회화 조사<\/h2>/u)
  })
})
