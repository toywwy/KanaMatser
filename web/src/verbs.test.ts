import { describe, expect, it } from 'vitest'
import { makeVerbQuestions, practiceVerbs, presenceForms, type VerbMode } from './data/verbs'

describe('동사 연습', () => {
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
