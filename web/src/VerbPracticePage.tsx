import { useState } from 'react'
import { makeVerbQuestions, practiceVerbs, presenceForms, verbFormLabels, type VerbMode } from './data/verbs'
import { useSpeech } from './speech'

const modes: Record<VerbMode, string> = {
  groups: '그룹 구분', group1: '1그룹 활용', group2: '2그룹 활용', group3: '3그룹 활용', presence: '있다·없다',
}

const rules = [
  ['1그룹', '정중형은 끝 글자를 い단으로 바꾸고 ます나 ません을 붙여요. 반말 부정은 あ단에 ない를 붙여요. 書く → 書きます·書かない처럼 바꾸고, う로 끝나면 会う → 会わない처럼 わ를 써요. 帰る와 入る처럼 る로 끝나도 1그룹인 동사가 있어요.'],
  ['2그룹', '마지막 る를 떼어 내고 ます, ない, ません을 붙여요. 食べる는 食べます·食べない, 見る는 見ます·見ない가 돼요.'],
  ['3그룹', 'する와 来る는 불규칙해요. する는 します·しない, 来る(くる)는 来ます(きます)·来ない(こない)가 돼요. 勉強する처럼 する가 붙는 동사도 같은 방식으로 바뀌어요.'],
] as const

const formKeys = Object.keys(verbFormLabels) as (keyof typeof verbFormLabels)[]

function VerbExplanation({ mode }: { mode: VerbMode }) {
  const chosenRules = rules.filter(([label]) => mode === 'groups' || label === modes[mode].split(' ')[0])
  const examples = practiceVerbs.filter(verb => ['書く', '食べる', '来る'].includes(verb.forms.dictionary[0]) &&
    (mode === 'groups' || modes[mode].startsWith(String(verb.group))))

  return <details className="surface verb-explanation">
    <summary><span className="verb-show-label">설명 보기</span><span className="verb-hide-label">설명 접기</span></summary>
    {mode === 'presence' ? <div className="stack">
      <p>사람과 동물이 어떤 곳에 있을 때는 <strong lang="ja">いる</strong>를 써요. 물건이 있을 때는 <strong lang="ja">ある</strong>를 씁니다.</p>
      <table className="verb-table">
        <caption>있다·없다 활용표</caption>
        <thead><tr><th scope="col">표현</th><th scope="col">사람·동물</th><th scope="col">물건</th></tr></thead>
        <tbody>{formKeys.map(form => <tr key={form}><th scope="row">{verbFormLabels[form]}</th>
          <td lang="ja">{presenceForms.living[form]}</td><td lang="ja">{presenceForms.things[form]}</td>
        </tr>)}</tbody>
      </table>
      <div className="verb-sample">
        <p lang="ja">公園に犬がいる。 / 公園に犬がいます。</p>
        <p className="muted">공원에 개가 있어. / 공원에 개가 있어요.</p>
        <p lang="ja">部屋に猫はいない。 / 部屋に猫はいません。</p>
        <p className="muted">방에 고양이는 없어. / 방에 고양이는 없어요.</p>
      </div>
      <p className="muted">보통 장소 뒤에는 に를 붙여요. 없다고 말할 때는 が 대신 は를 쓰기도 해요.</p>
    </div> : <div className="stack">
      {chosenRules.map(([name, rule]) => <div key={name}><h3>{name}</h3><p>{rule}</p></div>)}
      {examples.map(verb => <table key={verb.forms.dictionary[0]} className="verb-table">
        <caption><span lang="ja">{verb.forms.dictionary[0]}</span> · {verb.meaning}</caption>
        <tbody>{formKeys.map(form => {
          const [text, reading] = verb.forms[form]
          return <tr key={form}><th scope="row">{verbFormLabels[form]}</th>
            <td lang="ja">{text}{text !== reading && <small>{reading}</small>}</td>
          </tr>
        })}</tbody>
      </table>)}
    </div>}
  </details>
}

function VerbQuiz({ mode }: { mode: VerbMode }) {
  const [questions, setQuestions] = useState(() => makeVerbQuestions(mode))
  const [index, setIndex] = useState(0)
  const [selected, select] = useState<string>()
  const [correct, setCorrect] = useState(0)
  const speech = useSpeech()
  const question = questions[index]

  function restart() {
    speech.stop()
    setQuestions(makeVerbQuestions(mode))
    setIndex(0)
    setCorrect(0)
    select(undefined)
  }

  if (!question) return <div className="surface stack">
    <h2>연습 결과</h2>
    <p role="status">{questions.length}문제 중 {correct}개 맞혔어요.</p>
    <button type="button" className="action primary" onClick={restart}>다시 연습</button>
  </div>

  return <div className="surface stack verb-question">
    <p className="muted" role="status">{index + 1} / {questions.length} · 정답 {correct}개</p>
    <div className="verb-prompt">
      <p>{question.prompt}</p>
      <strong lang="ja">{question.text}</strong>
      {question.reading && question.reading !== question.text && <p lang="ja" className="muted">{question.reading}</p>}
    </div>
    <div className="form-grid verb-choices" role="group" aria-label="답 고르기">
      {question.choices.map(choice => <button type="button" className="action" key={choice} disabled={selected !== undefined}
        lang={mode === 'groups' ? 'ko' : 'ja'}
        data-result={selected === undefined ? undefined : choice === question.answer ? 'correct' : choice === selected ? 'incorrect' : undefined}
        onClick={() => {
          select(choice)
          if (choice === question.answer) setCorrect(correct + 1)
        }}>{choice}</button>)}
    </div>
    {selected !== undefined && <div className="stack">
      <div role="status">
        <strong>{selected === question.answer ? '맞았어요.' : <>정답은 <span lang={mode === 'groups' ? 'ko' : 'ja'}>{question.answer}</span>예요.</>}</strong>
        <p className="muted">{question.note}</p>
      </div>
      {speech.error && <p role="alert">{speech.error}</p>}
      <div className="action-row">
        <button type="button" className="action" onClick={() => void speech.play(question.spoken)}>발음 듣기</button>
        <button type="button" className="action primary" onClick={() => {
          speech.stop()
          select(undefined)
          setIndex(index + 1)
        }}>{index + 1 === questions.length ? '결과 보기' : '다음 문제'}</button>
      </div>
    </div>}
  </div>
}

export function VerbPracticePage() {
  const [mode, setMode] = useState<VerbMode>('groups')
  return <section className="stack" aria-labelledby="verb-practice-title">
    <header className="page-intro">
      <h1 id="verb-practice-title">동사 연습</h1>
      <p>동사 그룹을 구분하고 반말과 정중 표현으로 바꿔 보세요.</p>
    </header>
    <div className="action-row verb-modes" role="group" aria-label="동사 연습 종류">
      {(Object.keys(modes) as VerbMode[]).map(key =>
        <button type="button" className="action" key={key} aria-pressed={mode === key}
          onClick={() => setMode(key)}>{modes[key]}</button>)}
    </div>
    <VerbExplanation key={'explanation-' + mode} mode={mode} />
    <VerbQuiz key={'quiz-' + mode} mode={mode} />
  </section>
}
