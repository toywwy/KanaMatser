import { useId, useState } from 'react'
import { endingParticles, particleComparisons, sentenceParticles, type ParticleExample } from './data/particles'
import { ExampleLine } from './ExampleLine'
import { ReferenceDialog } from './ReferenceDialog'
import { useSpeech } from './speech'

const sections = { sentence: '문장 속 조사', ending: '말끝 조사', compare: '조사 비교' } as const

export function ParticleGuide({ modal = false }: { modal?: boolean }) {
  const [section, setSection] = useState<keyof typeof sections>('sentence')
  const speech = useSpeech()
  const titleId = useId()
  const Title = modal ? 'h2' : 'h1'
  const CompareTitle = modal ? 'h3' : 'h2'
  const entries = section === 'ending' ? endingParticles : sentenceParticles

  function exampleLine(example: ParticleExample) {
    return <div key={example.japanese} className="particle-example">
      <div>
        <ExampleLine text={example.japanese} showReading />
        <p className="muted">{example.translation}</p>
      </div>
      <button type="button" className="action" aria-label={example.translation + ' 일본어 예문 듣기'}
        onClick={() => void speech.play(example.spoken)}>듣기</button>
    </div>
  }

  return <section className="particle-guide stack" aria-labelledby={titleId}>
    <header>
      <Title id={titleId}>회화 조사</Title>
      <p className="muted">조사가 문장에서 하는 일을 짧은 예문으로 확인해 보세요.</p>
    </header>
    <div className="action-row particle-filters" role="group" aria-label="조사 종류">
      {(Object.keys(sections) as (keyof typeof sections)[]).map(key =>
        <button type="button" className="action" key={key} aria-pressed={key === section}
          onClick={() => {
            if (key === section) return
            speech.stop()
            setSection(key)
          }}>{sections[key]}</button>)}
    </div>
    {speech.error && <p role="alert">{speech.error}</p>}
    {section === 'compare' ? <div className="stack">
      {particleComparisons.map(group => <article className="surface stack" key={group.id}>
        <header><CompareTitle>{group.title}</CompareTitle><p className="muted">{group.note}</p></header>
        {group.examples.map(exampleLine)}
      </article>)}
    </div> : <ul className="particle-list">
      {entries.map(entry => <li className="surface particle-card" key={entry.particle}>
        <header>
          <strong lang="ja">{entry.particle}</strong>
          <div>{entry.sound && <span className="muted">발음은 ‘{entry.sound}’</span>}<p>{entry.usage}</p></div>
        </header>
        {exampleLine(entry.example)}
      </li>)}
    </ul>}
  </section>
}

export function ParticleReference({ close }: { close: () => void }) {
  return <ReferenceDialog label="회화 조사 바로 보기" close={close}><ParticleGuide modal /></ReferenceDialog>
}
