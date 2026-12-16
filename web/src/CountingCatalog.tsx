import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { countingLessons } from './data/counting'
import { ExampleLine } from './ExampleLine'
import { useSpeech } from './speech'

const countingGroups = { counter: '조수사', time: '숫자·시간' } as const
const groupOptions = { all: '전체', ...countingGroups } as const

export function CountingCatalog({ start }: { start: (lesson: string, autoplay: boolean) => void }) {
  const [params, setParams] = useSearchParams()
  const requestedGroup = params.get('group')
  const group = requestedGroup === 'counter' || requestedGroup === 'time' ? requestedGroup : 'all'
  const lesson = countingLessons.find(entry => entry.id === params.get('lesson'))
  const speech = useSpeech()
  const lessonId = lesson?.id
  useEffect(() => { window.scrollTo(0, 0) }, [lessonId])
  const entries = group === 'all' ? countingLessons : countingLessons.filter(entry => entry.group === group)
  const browse = group === 'all' ? '?view=counting' : '?view=counting&group=' + group

  if (!lesson) {
    return <section aria-labelledby="counting-title">
      <header className="page-intro">
        <h1 id="counting-title">조수사·숫자 세기</h1>
        <p>세는 대상에 따라 단위와 읽기가 달라져요. 단원을 선택해 읽기표를 확인해 보세요.</p>
      </header>
      <div className="counting-filters" role="group" aria-label="단원 범위">
        {Object.entries(groupOptions).map(([value, title]) => <button key={value} className="action" type="button"
          aria-pressed={group === value}
          onClick={() => setParams(value === 'all' ? { view: 'counting' } : { view: 'counting', group: value }, { replace: true })}>
          {title}
        </button>)}
      </div>
      <ul className="counting-grid">
        {entries.map((entry, index) => <li key={entry.id}>
          <Link className="counting-tile" data-tone={index % 6} to={browse + '&lesson=' + entry.id}>
            <span className="counting-symbol" lang="ja">
              <strong>{entry.unit}</strong><span>{entry.reading}</span>
            </span>
            <span className="counting-tile-caption">
              <strong>{entry.title}</strong>
              <span>{entry.preview ?? entry.forms.slice(0, 3).map(form => form.meaning).join(' · ')}</span>
            </span>
          </Link>
        </li>)}
      </ul>
    </section>
  }

  return <section aria-labelledby="counting-lesson-title" className="stack">
    <header className="page-intro counting-lesson-header">
      <Link className="text-link" to={browse}>← 단원 목록</Link>
      <h1 id="counting-lesson-title"><span lang="ja">{lesson.unit}</span> · {lesson.title}</h1>
      <p>{countingGroups[lesson.group]} · {lesson.forms.length}개 읽기</p>
      <div className="action-row">
        <button className="action primary" type="button" onClick={() => start(lesson.id, false)}>이 단원 암기 시작</button>
        <button className="action" type="button" onClick={() => start(lesson.id, true)}>자동 재생 시작</button>
      </div>
    </header>
    <aside className="surface memorize-example" aria-label="단원 예문">
      <h2>단원 예문</h2>
      <ExampleLine text={lesson.example.japanese} showReading />
      <p className="muted" lang="ko">{lesson.example.korean}</p>
    </aside>
    {speech.error && <p role="alert">{speech.error}</p>}
    <div className="surface">
      <table className="counting-table">
        <caption>읽기표</caption>
        <thead><tr><th scope="col">표기와 뜻</th><th scope="col">읽기 · 발음 듣기</th></tr></thead>
        <tbody>
          {lesson.forms.map(form => <tr key={form.glyph}>
            <th scope="row"><span lang="ja">{form.glyph}</span><small>{form.meaning}</small></th>
            <td><div className="counting-readings">
              {form.readings.map(reading => <button className="action" type="button" key={reading}
                onClick={() => void speech.play(reading)} aria-label={reading + ' 발음 듣기'}>
                <span lang="ja">{reading}</span>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
                  strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5L6 9H3v6h3l5 4V5ZM15 9a4 4 0 0 1 0 6m2.8-8.8a8 8 0 0 1 0 11.6" />
                </svg>
              </button>)}
            </div></td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </section>
}
