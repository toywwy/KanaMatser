import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { VerbGroupGuide } from './VerbPracticePage'
import { makeVerbQuestions, practiceVerbs, presenceForms, type VerbMode } from './data/verbs'

describe('동사 연습', () => {
  it('그룹 구분 도움말에서 변환 규칙과 달라지는 부분을 확인한다', () => {
    const html = renderToStaticMarkup(createElement(VerbGroupGuide, { mode: 'groups' }))
    expect(html.match(/구별하는 법/gu)).toHaveLength(3)
    expect(html).toContain('帰る（かえる）')
    expect(html).toContain('入る（はいる）')
    expect(html).toContain('かえ<mark>り</mark>ます')
    expect(html).toContain('かえ<mark>ら</mark>ない')
    expect(html).toContain('あ<mark>わ</mark>ない')
    expect(html).toContain('<mark>べ</mark>る')
    expect(html).toContain('<mark>たべ</mark>ます')
    expect(html).toContain('くる → <mark>こ</mark>ない')
    const single = renderToStaticMarkup(createElement(VerbGroupGuide, { mode: 'group2' }))
    expect(single.match(/구별하는 법/gu)).toHaveLength(1)
    expect(single).toContain('<h3>2그룹</h3>')
  })

  it('그룹 구분 응답에서 る로 끝나는 1그룹에 이유를 알려준다', () => {
    const questions = makeVerbQuestions('groups')
    expect(questions.find(question => question.text === '帰る')).toMatchObject({
      answer: '1그룹', note: expect.stringContaining('る로 끝나는 1그룹'),
    })
    expect(questions.find(question => question.text === '見る')?.answer).toBe('2그룹')
  })

  it('1그룹의 모든 어미와 う→わ를 활용한다', () => {
    const verbs = practiceVerbs.filter(verb => verb.group === 1)
    expect(new Set(verbs.map(verb => verb.forms.dictionary[1].at(-1)))).toEqual(new Set('うくぐすつぬぶむる'))
    expect(verbs.map(verb => verb.forms.negative[0])).toEqual([
      '会わない', '書かない', '泳がない', '話さない', '待たない', '死なない', '選ばない', '読まない', '帰らない', '入らない',
    ])
    expect(verbs.map(verb => verb.forms.polite[0])).toEqual([
      '会います', '書きます', '泳ぎます', '話します', '待ちます', '死にます', '選びます', '読みます', '帰ります', '入ります',
    ])
  })

  it('2그룹, する 동사와 来る의 읽기를 구분한다', () => {
    const groups = new Map(practiceVerbs.map(verb => [verb.forms.dictionary[0], verb]))
    expect(groups.get('食べる')?.forms.negative).toEqual(['食べない', 'たべない'])
    expect(groups.get('帰る')?.group).toBe(1)
    expect(groups.get('いる')?.forms.politeNegative).toEqual(['いません', 'いません'])
    expect(groups.get('勉強する')?.forms.politeNegative).toEqual(['勉強しません', 'べんきょうしません'])
    expect(groups.get('来る')?.forms.negative).toEqual(['来ない', 'こない'])
    expect(groups.get('来る')?.forms.polite).toEqual(['来ます', 'きます'])
  })

  it('사람·동물과 물건의 있다·없다 네 가지 표현이 모두 출제된다', () => {
    expect(presenceForms.living).toEqual({ dictionary: 'いる', negative: 'いない', polite: 'います', politeNegative: 'いません' })
    expect(presenceForms.things).toEqual({ dictionary: 'ある', negative: 'ない', polite: 'あります', politeNegative: 'ありません' })
    const questions = makeVerbQuestions('presence')
    expect(questions).toHaveLength(12)
    expect(new Set(questions.map(({ answer }) => answer))).toEqual(new Set([...Object.values(presenceForms.living), ...Object.values(presenceForms.things)]))
    expect(questions.every(({ answer, spoken }) => spoken.endsWith(answer + '。'))).toBe(true)
  })

  it('문제 음성은 기본형이나 빈칸 앞까지만 읽고 정답은 별도로 읽는다', () => {
    const groupQuestion = makeVerbQuestions('groups').find(question => question.text === '来る')!
    expect(groupQuestion.promptSpoken).toBe('くる')
    const conjugation = makeVerbQuestions('group3').find(question => question.answer === '来ません')!
    expect(conjugation).toMatchObject({ text: '来る', promptSpoken: 'くる', spoken: 'きません' })
    const presence = makeVerbQuestions('presence')
    expect(presence.find(question => question.text === '公園に犬が＿＿。')).toMatchObject({
      promptSpoken: 'こうえんにいぬが', spoken: 'こうえんにいぬがいる。',
    })
    expect(presence.every(question => question.spoken === question.promptSpoken + question.answer + '。')).toBe(true)
  })

  it('활용 문제의 오답마다 고른 형태와 올바른 변환을 설명한다', () => {
    for (const mode of ['group1', 'group2', 'group3'] as const) {
      for (const question of makeVerbQuestions(mode)) {
        expect(Object.keys(question.wrongNotes ?? {}).sort()).toEqual(question.choices.filter(choice => choice !== question.answer).sort())
        expect(question.completedText).toBe(question.text + ' → ' + question.answer)
      }
    }
    const au = makeVerbQuestions('group1').find(question => question.answer === '会わない')!
    expect(au.wrongNotes?.['会います']).toContain('정중 긍정')
    expect(au.note).toContain('う를 わ로')
    expect(makeVerbQuestions('group2').find(question => question.answer === '食べません')?.note).toContain('る를 떼고')
    expect(makeVerbQuestions('group3').find(question => question.answer === '来ません')?.note).toContain('きません')
  })

  it('있다·없다 오답이 대상, 긍정·부정, 말투 중 무엇이 다른지 설명한다', () => {
    const questions = makeVerbQuestions('presence')
    for (const question of questions) {
      expect(Object.keys(question.wrongNotes ?? {}).sort()).toEqual(question.choices.filter(choice => choice !== question.answer).sort())
      expect(question.completedText).toBe(question.text.replace('＿＿', question.answer))
    }
    const example = questions.find(question => question.text === '教室には誰も＿＿。')!
    expect(example.completedText).toBe('教室には誰もいません。')
    expect(example.wrongNotes?.['ありません']).toContain('물건')
    expect(example.wrongNotes?.['います']).toContain('긍정과 부정')
    expect(example.wrongNotes?.['いない']).toContain('반말 부정')
  })

  it('모든 연습에서 정답 보기는 한 개이고 해당 그룹만 출제한다', () => {
    const modes: VerbMode[] = ['groups', 'group1', 'group2', 'group3', 'presence']
    for (const mode of modes) {
      const questions = makeVerbQuestions(mode)
      expect(questions.length).toBeGreaterThan(0)
      expect(questions.every(({ answer, choices }) => new Set(choices).size === choices.length &&
        choices.filter(choice => choice === answer).length === 1)).toBe(true)
    }
    expect(makeVerbQuestions('group1')).toHaveLength(30)
    expect(makeVerbQuestions('group2')).toHaveLength(24)
    expect(makeVerbQuestions('group3')).toHaveLength(12)
  })
})
