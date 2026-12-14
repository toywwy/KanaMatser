import { useEffect, useId, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { allKana, categories, similarGroups, yoonChartGroups } from './data/extended'
import { kana, rowOrder, scripts, vowels, type Kana, type Row, type Script } from './data/kana'
import { usePreferences } from './preferences'
import { useSpeech } from './speech'
import { canWrite } from './WritingPage'

function Reading({ entry }: { entry: Kana }) {
  const [preferences] = usePreferences()
  const romanized = entry.category === 'sokuon' || entry.category === 'long-vowel'
    ? entry.korean : entry.romaji
  return (
    <>
      {preferences.reading !== 'romaji' && <span className="kana-reading">{entry.korean}</span>}
      {preferences.reading !== 'korean' && romanized !== (preferences.reading === 'both' ? entry.korean : '') &&
        <span className="kana-reading" lang="en">{romanized}</span>}
    </>
  )
}

function KanaDetails({ entry, onClose, allowWriting }: { entry: Kana; onClose: () => void; allowWriting: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const speech = useSpeech()
  const pair = allKana.find(other => other.kanaKey === entry.kanaKey && other.script !== entry.script)
  const similar = similarGroups.find(group => group.some(character => character.id === entry.id))
  const contextual = entry.category === 'sokuon' || entry.category === 'long-vowel'
  useEffect(() => { dialog.current?.showModal() }, [])
  return (
    <dialog className="kana-dialog" ref={dialog} onClose={onClose} aria-labelledby="kana-detail">
      <div className="dialog-heading"><h2 id="kana-detail">{scripts[entry.script]} · {categories[entry.category]}</h2>
        <button className="action" type="button" onClick={() => dialog.current?.close()}>닫기</button>
      </div>
      <div className="detail-glyph" lang="ja">{entry.glyph}</div>
      <div className="detail-reading">{contextual ? entry.korean : `${entry.korean} · ${entry.romaji}`}</div>
      {entry.note && <p className="muted">{entry.note}</p>}
      {pair && <p>대응 문자 <strong lang="ja">{pair.glyph}</strong> <span className="muted">({scripts[pair.script]})</span></p>}
      {similar && <p>비슷한 문자 <strong lang="ja">{similar.filter(item => item.id !== entry.id).map(item => item.glyph).join(' · ')}</strong></p>}
      <div className="action-row">
        <button className="action primary" type="button" disabled={speech.status === 'playing'}
          onClick={() => void speech.play(entry.category === 'sokuon' ? 'きって' : entry.category === 'long-vowel' ? 'コーヒー' : entry.glyph)}>
          {speech.status === 'playing' ? '재생 중…' : contextual ? '예시 발음 듣기' : '발음 듣기'}
        </button>
        {allowWriting && canWrite(entry.glyph) && <Link className="action" to={`/writing?kana=${entry.id}`}>써 보기</Link>}
      </div>
      {speech.error && <p role="alert">{speech.error}</p>}
    </dialog>
  )
}

function KanaTile({ entry, show }: { entry: Kana; show: (entry: Kana) => void }) {
  return (
    <button className="kana-cell" type="button" onClick={() => show(entry)} aria-label={`${entry.glyph}, ${entry.korean} 상세와 발음`}>
      <span className="kana-glyph" lang="ja">{entry.glyph}</span>
      <Reading entry={entry} />
    </button>
  )
}

function YoonChart({ script, show, heading: Heading }: {
  script: Script
  show: (entry: Kana) => void
  heading: 'h2' | 'h3'
}) {
  const id = useId()
  return <div className="yoon-chart">
    {yoonChartGroups(script).map(({ label, rows }) => {
      const headingId = `${id}-${label}`
      return <section key={label} aria-labelledby={headingId}>
        <Heading id={headingId}>{label}</Heading>
        <table className="kana-table yoon-table" aria-labelledby={headingId}>
          <colgroup><col className="row-column" /><col span={3} /></colgroup>
          <tbody>{rows.map(({ stem, characters }) => <tr key={stem}>
            <th scope="row" lang="ja">{stem}</th>
            {characters.map(entry => <td key={entry.id}><KanaTile entry={entry} show={show} /></td>)}
          </tr>)}</tbody>
        </table>
      </section>
    })}
  </div>
}

export function KanaChart() {
  const [params, setParams] = useSearchParams()
  const script = params.get('script') === 'katakana' ? 'katakana' : 'hiragana'
  return <Chart script={script} changeScript={next => setParams(next === 'katakana' ? { script: next } : {})} />
}

export function KanaReference({ initialScript, close }: { initialScript: Script; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [script, setScript] = useState(initialScript)
  useEffect(() => { dialog.current?.showModal() }, [])
  return <dialog className="kana-dialog kana-reference" ref={dialog}
    onClose={event => { if (event.target === event.currentTarget) close() }} aria-label="문자표 바로 보기">
    <div className="kana-reference-actions">
      <button className="action" type="button" onClick={() => dialog.current?.close()}>닫기</button>
    </div>
    <Chart script={script} changeScript={setScript} reference />
  </dialog>
}

function Chart({ script, changeScript, reference = false }: {
  script: Script
  changeScript: (script: Script) => void
  reference?: boolean
}) {
  const [selected, select] = useState<Kana | null>(null)
  const titleId = useId()
  const noteId = useId()
  const Title = reference ? 'h2' : 'h1'
  const label = scripts[script]
  const [selectedCategory, setCategory] = useState<Kana['category']>('basic')
  const category = script === 'hiragana' && selectedCategory === 'long-vowel' ? 'basic' : selectedCategory
  const [rowId, setRow] = useState<Row | 'all'>('all')
  const [preferences, update] = usePreferences()
  const characters = (category === 'basic' ? kana : allKana)
    .filter(entry => entry.script === script && entry.category === category && (rowId === 'all' || entry.rowId === rowId))

  return (
    <section aria-labelledby={titleId}>
      <header className="chart-heading">
        <div><Title id={titleId}>기본 문자표</Title><p>히라가나와 가타카나 기본·확장 문자</p></div>
        <span lang="ja" aria-hidden="true">{script === 'hiragana' ? 'あ' : 'ア'}</span>
      </header>
      <div className="script-picker grid grid-cols-2" role="group" aria-label="문자 체계">
        <button type="button" aria-pressed={script === 'hiragana'} onClick={() => changeScript('hiragana')}>
          <span lang="ja" aria-hidden="true">あ</span> 히라가나
        </button>
        <button type="button" aria-pressed={script === 'katakana'} onClick={() => changeScript('katakana')}>
          <span lang="ja" aria-hidden="true">ア</span> 가타카나
        </button>
      </div>
      <div className="chart-filters form-grid">
        <label>문자 종류<select value={category} onChange={event => { setCategory(event.target.value as Kana['category']); setRow('all') }}>
          {Object.entries(categories).filter(([key]) => script === 'katakana' || key !== 'long-vowel')
            .map(([key, title]) => <option value={key} key={key}>{title}</option>)}
        </select></label>
        {category === 'basic' && <label>행<select value={rowId} onChange={event => setRow(event.target.value as Row | 'all')}>
          <option value="all">전체 행</option>
          {rowOrder.map(row => <option value={row} key={row}>{row === 'moraic-n' ? 'ん / ン' : `${row}행`}</option>)}
        </select></label>}
        <label>발음 표기<select value={preferences.reading} onChange={event => update({ reading: event.target.value as typeof preferences.reading })}>
          <option value="korean">한글</option><option value="romaji">로마자</option><option value="both">둘 다</option>
        </select></label>
      </div>
      <p className="sr-only" role="status">{label} {categories[category]} {characters.length}자</p>
      {category === 'basic' ? (
        <table className="kana-table" aria-label={`${label} 청음 문자표`} aria-describedby={noteId}>
          <colgroup><col className="row-column" /><col span={5} /></colgroup>
          <thead><tr><th scope="col">행</th>{vowels.map(vowel => <th scope="col" key={vowel}>{vowel}</th>)}</tr></thead>
          <tbody>
            {rowOrder.filter(row => rowId === 'all' || row === rowId).map(row => {
              const entries = characters.filter(entry => entry.rowId === row)
              return (
                <tr key={row}>
                  <th scope="row">{row === 'moraic-n' ? <span lang="ja">{entries[0].glyph}</span> : row}</th>
                  {vowels.map((vowel, column) => {
                    const entry = entries.find(character => character.column === column)
                    return <td key={vowel}>{entry && <KanaTile entry={entry} show={select} />}</td>
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : category === 'yoon' ? (
        <YoonChart script={script} show={select} heading={reference ? 'h3' : 'h2'} />
      ) : (
        <div className="extra-grid">{characters.map(entry => <KanaTile key={entry.id} entry={entry} show={select} />)}</div>
      )}
      <p className="pronunciation-note" id={noteId}>한글 발음은 참고 표기예요. <span lang="ja">を・ヲ</span>는 보통 ‘오’로 발음하고,{' '}
        <span lang="ja">ん・ン</span>은 앞뒤 소리에 따라 발음이 달라져요.</p>
      {selected && <KanaDetails key={selected.id} entry={selected} onClose={() => select(null)} allowWriting={!reference} />}
    </section>
  )
}
