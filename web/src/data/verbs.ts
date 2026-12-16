import { shuffle } from '../study'

export type VerbGroup = 1 | 2 | 3
type Form = 'dictionary' | 'negative' | 'polite' | 'politeNegative'
type FormPair = readonly [text: string, reading: string]

export const verbFormLabels = {
  dictionary: '반말 긍정', negative: '반말 부정', polite: '정중 긍정', politeNegative: '정중 부정',
} as const satisfies Record<Form, string>

export interface PracticeVerb {
  group: VerbGroup
  meaning: string
  forms: Record<Form, FormPair>
}

const groupOneEndings = {
  う: ['わ', 'い'], く: ['か', 'き'], ぐ: ['が', 'ぎ'], す: ['さ', 'し'], つ: ['た', 'ち'],
  ぬ: ['な', 'に'], ぶ: ['ば', 'び'], む: ['ま', 'み'], る: ['ら', 'り'],
} as const

function regular(group: 1 | 2, meaning: string, text: string, reading: string): PracticeVerb {
  const [plainStem, politeStem] = group === 1
    ? groupOneEndings[reading.at(-1) as keyof typeof groupOneEndings] : ['', '']
  const inflect = (suffix: string): FormPair => [text.slice(0, -1) + suffix, reading.slice(0, -1) + suffix]
  return { group, meaning, forms: {
    dictionary: [text, reading],
    negative: inflect(plainStem + 'ない'),
    polite: inflect(politeStem + 'ます'),
    politeNegative: inflect(politeStem + 'ません'),
  } }
}

function suru(prefix: string, reading: string, meaning: string): PracticeVerb {
  return { group: 3, meaning, forms: {
    dictionary: [prefix + 'する', reading + 'する'],
    negative: [prefix + 'しない', reading + 'しない'],
    polite: [prefix + 'します', reading + 'します'],
    politeNegative: [prefix + 'しません', reading + 'しません'],
  } }
}

export const practiceVerbs: readonly PracticeVerb[] = [
  regular(1, '만나다', '会う', 'あう'),
  regular(1, '쓰다', '書く', 'かく'),
  regular(1, '수영하다', '泳ぐ', 'およぐ'),
  regular(1, '말하다', '話す', 'はなす'),
  regular(1, '기다리다', '待つ', 'まつ'),
  regular(1, '죽다', '死ぬ', 'しぬ'),
  regular(1, '고르다', '選ぶ', 'えらぶ'),
  regular(1, '읽다', '読む', 'よむ'),
  regular(1, '돌아가다', '帰る', 'かえる'),
  regular(1, '들어가다', '入る', 'はいる'),
  regular(2, '먹다', '食べる', 'たべる'),
  regular(2, '보다', '見る', 'みる'),
  regular(2, '일어나다', '起きる', 'おきる'),
  regular(2, '자다', '寝る', 'ねる'),
  regular(2, '가르치다', '教える', 'おしえる'),
  regular(2, '빌리다', '借りる', 'かりる'),
  regular(2, '열다', '開ける', 'あける'),
  regular(2, '있다 (사람·동물)', 'いる', 'いる'),
  suru('', '', '하다'),
  { group: 3, meaning: '오다', forms: {
    dictionary: ['来る', 'くる'], negative: ['来ない', 'こない'], polite: ['来ます', 'きます'], politeNegative: ['来ません', 'きません'],
  } },
  suru('勉強', 'べんきょう', '공부하다'),
  suru('散歩', 'さんぽ', '산책하다'),
]

export const presenceForms = {
  living: { dictionary: 'いる', negative: 'いない', polite: 'います', politeNegative: 'いません' },
  things: { dictionary: 'ある', negative: 'ない', polite: 'あります', politeNegative: 'ありません' },
} as const satisfies Record<'living' | 'things', Record<Form, string>>

export type VerbMode = 'groups' | 'group1' | 'group2' | 'group3' | 'presence'

export interface VerbQuestion {
  prompt: string
  text: string
  reading?: string
  choices: string[]
  answer: string
  promptSpoken: string
  spoken: string
  note: string
  wrongNotes?: Partial<Record<string, string>>
  completedText?: string
}

const groupNotes: Record<VerbGroup, string> = {
  1: '1그룹은 활용할 때 끝 글자가 바뀌어요. う의 반말 부정은 わない 형태예요.',
  2: '2그룹은 끝의 る를 떼고 ない, ます, ません을 붙여요.',
  3: '3그룹의 する와 来る는 불규칙하게 바뀌어요.',
}

type Subject = keyof typeof presenceForms
const presenceExamples: { subject: Subject; form: Form; text: string; reading: string; meaning: string }[] = [
  { subject: 'living', form: 'dictionary', text: '公園に犬が＿＿。', reading: 'こうえんにいぬが', meaning: '공원에 개가 있어.' },
  { subject: 'living', form: 'negative', text: '部屋に猫は＿＿。', reading: 'へやにねこわ', meaning: '방에 고양이는 없어.' },
  { subject: 'living', form: 'polite', text: '入口に先生が＿＿。', reading: 'いりぐちにせんせいが', meaning: '입구에 선생님이 계세요.' },
  { subject: 'living', form: 'politeNegative', text: '教室には誰も＿＿。', reading: 'きょうしつにわだれも', meaning: '교실에는 아무도 없어요.' },
  { subject: 'living', form: 'dictionary', text: '家に弟が＿＿。', reading: 'いえにおとうとが', meaning: '집에 남동생이 있어.' },
  { subject: 'living', form: 'negative', text: '今日は鳥が＿＿。', reading: 'きょうわとりが', meaning: '오늘은 새가 없어.' },
  { subject: 'living', form: 'polite', text: '庭に猫が＿＿。', reading: 'にわにねこが', meaning: '정원에 고양이가 있어요.' },
  { subject: 'living', form: 'politeNegative', text: '店にはお客さんが＿＿。', reading: 'みせにわおきゃくさんが', meaning: '가게에는 손님이 없어요.' },
  { subject: 'things', form: 'dictionary', text: '机の上に本が＿＿。', reading: 'つくえのうえにほんが', meaning: '책상 위에 책이 있어.' },
  { subject: 'things', form: 'negative', text: 'かばんに鍵が＿＿。', reading: 'かばんにかぎが', meaning: '가방에 열쇠가 없어.' },
  { subject: 'things', form: 'polite', text: '冷蔵庫に水が＿＿。', reading: 'れいぞうこにみずが', meaning: '냉장고에 물이 있어요.' },
  { subject: 'things', form: 'politeNegative', text: 'この部屋には窓が＿＿。', reading: 'このへやにわまどが', meaning: '이 방에는 창문이 없어요.' },
]

function classificationNote(group: VerbGroup, reading: string) {
  if (group !== 1) return groupNotes[group]
  if (reading.endsWith('る')) return reading + '는 る로 끝나는 1그룹이에요. る로 끝난다고 항상 2그룹인 건 아니에요.'
  return '기본형 ' + reading + '는 ' + reading.at(-1) + '로 끝나는 1그룹 동사예요.'
}

const oppositePolarity: Record<Form, Form> = { dictionary: 'negative', negative: 'dictionary', polite: 'politeNegative', politeNegative: 'polite' }
const oppositeRegister: Record<Form, Form> = { dictionary: 'polite', polite: 'dictionary', negative: 'politeNegative', politeNegative: 'negative' }
const inflections = ['negative', 'polite', 'politeNegative'] as const
type Inflection = (typeof inflections)[number]
const inflectionSuffix: Record<Inflection, string> = { negative: 'ない', polite: 'ます', politeNegative: 'ません' }
const formKeys = Object.keys(verbFormLabels) as Form[]
const groupByMode = { group1: 1, group2: 2, group3: 3 } as const

function inflectionExplanation(verb: PracticeVerb, form: Inflection) {
  const suffix = inflectionSuffix[form]
  const base = verb.forms.dictionary[1]
  const answer = verb.forms[form][1]
  if (verb.group === 1) {
    const from = base.at(-1)
    const to = answer.at(-suffix.length - 1)
    return '1그룹은 끝의 ' + from + '를 ' + to + '로 바꾸고 ' + suffix + '를 붙여요.'
  }
  if (verb.group === 2) return '2그룹은 끝의 る를 떼고 ' + suffix + '를 붙여요.'
  return '3그룹은 불규칙해요. ' + base + '는 ' + verbFormLabels[form] + '에서 ' + answer + '로 바뀌어요.'
}

function conjugationQuestion(verb: PracticeVerb, form: Inflection): VerbQuestion {
  const { forms, meaning } = verb
  const [text, reading] = forms.dictionary
  const [answer, spoken] = forms[form]
  const wrongNotes = Object.fromEntries(formKeys.filter(key => key !== form).map(key => [
    forms[key][0], '고른 보기는 ' + verbFormLabels[key] + '이에요. 문제는 ' + verbFormLabels[form] + '을 묻고 있어요.',
  ]))
  return { prompt: meaning + ' · ' + verbFormLabels[form] + '으로 바꾸기', text, reading,
    choices: shuffle(Object.values(forms).map(([glyph]) => glyph)), answer, promptSpoken: reading, spoken,
    note: inflectionExplanation(verb, form), wrongNotes, completedText: text + ' → ' + answer }
}

export function makeVerbQuestions(mode: VerbMode): VerbQuestion[] {
  if (mode === 'presence') return shuffle(presenceExamples).map(({ subject, form, text, reading, meaning }) => {
    const forms = presenceForms[subject]
    const other = subject === 'living' ? presenceForms.things : presenceForms.living
    const answer = forms[form]
    const noun = subject === 'living' ? '사람·동물' : '물건'
    const otherNoun = subject === 'living' ? '물건' : '사람·동물'
    const polarity = oppositePolarity[form]
    const register = oppositeRegister[form]
    const wrongNotes = {
      [forms[polarity]]: '고른 보기는 ' + verbFormLabels[polarity] + '이에요. 문장의 뜻에 맞게 긍정과 부정을 확인해 보세요.',
      [forms[register]]: '고른 보기는 ' + verbFormLabels[register] + '이에요. 문제는 ' + verbFormLabels[form] + ' 표현을 묻고 있어요.',
      [other[form]]: '고른 보기는 ' + otherNoun + '에 쓰는 표현이에요. 이 문장의 대상은 ' + noun + '이에요.',
    }
    return { prompt: meaning + ' · ' + verbFormLabels[form], text,
      choices: shuffle([answer, ...Object.keys(wrongNotes)]), answer, promptSpoken: reading, spoken: reading + answer + '。',
      note: noun + '에는 ' + forms.dictionary + '를 써요. ' + verbFormLabels[form] + '은 ' + answer + '예요.',
      wrongNotes, completedText: text.replace('＿＿', answer) }
  })

  if (mode === 'groups') return shuffle(practiceVerbs).map(({ group, meaning, forms }) => ({
    prompt: meaning + ' · 몇 그룹인가요?',
    text: forms.dictionary[0], reading: forms.dictionary[1],
    choices: ['1그룹', '2그룹', '3그룹'], answer: group + '그룹', promptSpoken: forms.dictionary[1], spoken: forms.dictionary[1], note: classificationNote(group, forms.dictionary[1]),
  }))

  const verbs = practiceVerbs.filter(verb => verb.group === groupByMode[mode])
  return shuffle(verbs.flatMap(verb => inflections.map(form => conjugationQuestion(verb, form))))
}
