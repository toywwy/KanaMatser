import { useState } from 'react'
import { makeVerbQuestions, practiceVerbs, presenceForms, verbFormLabels, type VerbMode, type VerbQuestion } from './data/verbs'
import { useSpeech } from './speech'

const modes: Record<VerbMode, string> = {
  groups: '그룹 구분', group1: '1그룹 활용', group2: '2그룹 활용', group3: '3그룹 활용', presence: '있다·없다',
}

const groupGuides = [
  {
    group: 1,
    identify: <>
      <p>끝이 <b lang="ja">る</b> 이외 → 1그룹</p>
      <p><b lang="ja">る</b> 앞이 あ단·う단·お단 → 보통 1그룹</p>
      <p className="verb-rule-note">예외 · <span lang="ja">帰る（かえる）</span>, <span lang="ja">入る（はいる）</span>도 1그룹</p>
    </>,
    polite: <>
      <p>끝 글자 → <b>い단</b> + <b lang="ja">ます</b></p>
      <p className="verb-rule-example" lang="ja">かえ<b>る</b> → かえ<mark>り</mark>ます</p>
    </>,
    negative: <>
      <p>끝 글자 → <b>あ단</b> + <b lang="ja">ない</b></p>
      <p className="verb-rule-example" lang="ja">かえ<b>る</b> → かえ<mark>ら</mark>ない</p>
      <p className="verb-rule-note">끝이 <span lang="ja">う</span>면 <span lang="ja">わ</span>로 바꿔요. <span lang="ja">あ<b>う</b> → あ<mark>わ</mark>ない</span></p>
    </>,
  },
  {
    group: 2,
    identify: <>
      <p><b lang="ja">る</b> 앞이 <b>い단·え단</b> → 대체로 2그룹</p>
      <p className="verb-rule-note"><span lang="ja"><mark>み</mark>る</span>의 <span lang="ja">み</span>는 い단, <span lang="ja">た<mark>べ</mark>る</span>의 <span lang="ja">べ</span>는 え단이에요.</p>
    </>,
    polite: <>
      <p><b lang="ja">る</b> 떼기 + <b lang="ja">ます</b></p>
      <p className="verb-rule-example" lang="ja"><mark>み</mark>ます / <mark>たべ</mark>ます</p>
    </>,
    negative: <>
      <p><b lang="ja">る</b> 떼기 + <b lang="ja">ない</b></p>
      <p className="verb-rule-example" lang="ja"><mark>み</mark>ない / <mark>たべ</mark>ない</p>
    </>,
  },
  {
    group: 3,
    identify: <>
      <p><b lang="ja">する</b>(하다)와 <b lang="ja">来る（くる）</b>(오다)는 불규칙하게 바뀌어요.</p>
      <p className="verb-rule-note"><span lang="ja">勉強する</span>(공부하다)처럼 <span lang="ja">する</span>가 붙은 동사도 같은 방식으로 바뀌어요.</p>
    </>,
    polite: <>
      <p lang="ja">する → <mark>し</mark>ます</p>
      <p lang="ja">くる → <mark>き</mark>ます</p>
    </>,
    negative: <>
      <p lang="ja">する → <mark>し</mark>ない</p>
      <p lang="ja">くる → <mark>こ</mark>ない</p>
    </>,
  },
] as const

export function VerbGroupGuide({ mode }: { mode: Exclude<VerbMode, 'presence'> }) {
  const guides = groupGuides.filter(guide => mode === 'groups' || mode === 'group' + guide.group)

  return <section className="stack verb-group-guide" aria-label="동사 그룹 구별법과 변환법">
    {mode === 'groups' && <p className="verb-group-tip">
      먼저 <strong lang="ja">する・来る</strong>인지 확인해요. 그다음에는 끝 글자와 <strong lang="ja">る</strong> 바로 앞 글자를 보세요.
    </p>}
    {guides.map(guide => <article key={guide.group} className="verb-group-card">
      <h3>{guide.group}그룹</h3>
      <dl>
        <div><dt>구별하는 법</dt><dd>{guide.identify}</dd></div>
        <div><dt><span lang="ja">ます</span>형 · ~해요</dt><dd>{guide.polite}</dd></div>
        <div><dt><span lang="ja">ない</span>형 · 안 ~해</dt><dd>{guide.negative}</dd></div>
      </dl>
    </article>)}
  </section>
}

const formKeys = Object.keys(verbFormLabels) as (keyof typeof verbFormLabels)[]

function VerbExplanation({ mode }: { mode: VerbMode }) {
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
      <VerbGroupGuide mode={mode} />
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

function VerbCorrection({ question, choice }: { question: VerbQuestion; choice: string }) {
  return <div className="verb-correction">
    <dl>
      <div><dt>내 답</dt><dd lang="ja">{choice}</dd></div>
      <div><dt>정답</dt><dd lang="ja">{question.answer}</dd></div>
    </dl>
    <p>{question.wrongNotes?.[choice]}</p>
    <p>{question.note}</p>
    <p className="verb-correction-example" lang="ja">{question.completedText}</p>
  </div>
}

function VerbQuiz({ mode }: { mode: VerbMode }) {
  const [questions, setQuestions] = useState(() => makeVerbQuestions(mode))
  const [index, setIndex] = useState(0)
  const [selected, select] = useState<string>()
  const [correct, setCorrect] = useState(0)
  const [mistakes, setMistakes] = useState<{ index: number; choice: string }[]>([])
  const speech = useSpeech()
  const question = questions[index]

  function restart() {
    speech.stop()
    setQuestions(makeVerbQuestions(mode))
    setIndex(0)
    setCorrect(0)
    setMistakes([])
    select(undefined)
  }

  if (!question) return <div className="surface stack">
    <h2>연습 결과</h2>
    <p role="status">{questions.length}문제 중 {correct}개 맞혔어요.</p>
    {mistakes.length > 0 && <details className="verb-explanation">
      <summary>틀린 문제 해설 {mistakes.length}개</summary>
      <ol className="stack verb-review">
        {mistakes.map(mistake => {
          const missed = questions[mistake.index]
          return <li key={mistake.index}>
            <h3>{mistake.index + 1}번 · {missed.prompt}</h3>
            <VerbCorrection question={missed} choice={mistake.choice} />
          </li>
        })}
      </ol>
    </details>}
    <button type="button" className="action primary" onClick={restart}>다시 연습</button>
  </div>

  return <div className="surface stack verb-question">
    <div className="verb-question-header">
      <p className="muted" role="status">{index + 1} / {questions.length} · 정답 {correct}개</p>
      <button type="button" className="action" onClick={() => void speech.play(question.promptSpoken)}>문제 듣기</button>
    </div>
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
          if (choice === question.answer) setCorrect(total => total + 1)
          else if (question.wrongNotes?.[choice]) setMistakes(previous => [...previous, { index, choice }])
        }}>{choice}</button>)}
    </div>
    {speech.error && <p role="alert">{speech.error}</p>}
    {selected !== undefined && <div className="stack">
      <div role="status">
        {selected !== question.answer && question.wrongNotes?.[selected]
          ? <VerbCorrection question={question} choice={selected} />
          : <><strong>{selected === question.answer ? '맞았어요.' : <>정답은 <span lang="ko">{question.answer}</span>예요.</>}</strong>
            <p className="muted">{question.note}</p></>}
      </div>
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
      <p>동사 그룹을 구별하고 활용형을 연습해요.</p>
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
