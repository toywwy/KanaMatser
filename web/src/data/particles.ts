export interface ParticleExample {
  japanese: string
  spoken: string
  translation: string
}

interface ParticleEntry {
  particle: string
  sound?: string
  usage: string
  example: ParticleExample
}

export const sentenceParticles: readonly ParticleEntry[] = [
  {
    particle: 'は', sound: '와', usage: '이야기할 주제 · ~은/는',
    example: { japanese: '{私|わたし}[[は]]{学生|がくせい}です。', spoken: 'わたしわ、がくせいです。', translation: '저는 학생이에요.' },
  },
  {
    particle: 'が', usage: '누가·무엇이 그런지 · ~이/가',
    example: { japanese: '{猫|ねこ}[[が]]います。', spoken: 'ねこがいます。', translation: '고양이가 있어요.' },
  },
  {
    particle: 'を', sound: '오', usage: '행동의 대상 · ~을/를',
    example: { japanese: '{水|みず}[[を]]{飲|の}みます。', spoken: 'みずをのみます。', translation: '물을 마셔요.' },
  },
  {
    particle: 'に', usage: '시각·도착점·상대 · ~에, ~에게',
    example: { japanese: '{七時|しちじ}[[に]]{起|お}きます。', spoken: 'しちじにおきます。', translation: '7시에 일어나요.' },
  },
  {
    particle: 'で', usage: '행동하는 장소·방법 · ~에서, ~로',
    example: { japanese: 'コンビニ[[で]]{買|か}います。', spoken: 'こんびにでかいます。', translation: '편의점에서 사요.' },
  },
  {
    particle: 'の', usage: '소유나 관계 · ~의',
    example: { japanese: '{私|わたし}[[の]]かばんです。', spoken: 'わたしのかばんです。', translation: '제 가방이에요.' },
  },
  {
    particle: 'も', usage: '같은 내용에 더함 · ~도',
    example: { japanese: '{私|わたし}[[も]]{行|い}きます。', spoken: 'わたしもいきます。', translation: '저도 가요.' },
  },
  {
    particle: 'と', usage: '함께하는 상대나 나열 · ~와/과, ~랑',
    example: { japanese: '{友達|ともだち}[[と]]{行|い}きます。', spoken: 'ともだちといきます。', translation: '친구랑 가요.' },
  },
  {
    particle: 'から', usage: '시간이나 장소의 시작점 · ~부터, ~에서',
    example: { japanese: '{何時|なんじ}[[から]]ですか？', spoken: 'なんじからですか？', translation: '몇 시부터예요?' },
  },
  {
    particle: 'まで', usage: '시간이나 장소의 끝점 · ~까지',
    example: { japanese: '{五時|ごじ}[[まで]]{開|あ}いています。', spoken: 'ごじまであいています。', translation: '5시까지 열려 있어요.' },
  },
]

export const endingParticles: readonly ParticleEntry[] = [
  {
    particle: 'か', usage: '정중하게 질문하기',
    example: { japanese: 'おいしいです[[か]]？', spoken: 'おいしいですか？', translation: '맛있어요?' },
  },
  {
    particle: 'ね', usage: '공감하거나 상대에게 확인하기',
    example: { japanese: 'おいしいです[[ね]]。', spoken: 'おいしいですね。', translation: '맛있네요.' },
  },
  {
    particle: 'よ', usage: '상대에게 새로 알려주거나 강조하기',
    example: { japanese: 'おいしいです[[よ]]。', spoken: 'おいしいですよ。', translation: '맛있어요. (상대에게 알려주는 말투)' },
  },
]

export const particleComparisons = [
  {
    id: 'place', title: '장소에서 に와 で', note: '사람이나 물건이 있는 장소에는 に, 행동이나 행사가 이루어지는 장소에는 で를 붙여요.',
    examples: [
      { japanese: '{駅|えき}[[に]]います。', spoken: 'えきにいます。', translation: '역에 있어요.' },
      { japanese: '{駅|えき}[[で]]{会|あ}いましょう。', spoken: 'えきであいましょう。', translation: '역에서 만나요.' },
    ],
  },
  {
    id: 'topic', title: '주제의 は와 주어의 が', note: '무엇에 대해 말하는지 나타낼 때는 は, 누가 왔는지 답할 때는 が를 써요.',
    examples: [
      { japanese: '{田中|たなか}さん[[は]]{学生|がくせい}です。', spoken: 'たなかさんわ、がくせいです。', translation: '다나카 씨는 학생이에요.' },
      { japanese: '{田中|たなか}さん[[が]]{来|き}ました。', spoken: 'たなかさんがきました。', translation: '(누가 왔어요?) 다나카 씨가 왔어요.' },
    ],
  },
  {
    id: 'range', title: '시작점 から와 끝점 まで', note: '시간이나 장소의 범위를 말할 때는 から와 まで를 한 문장에 쓸 수 있어요.',
    examples: [
      { japanese: '{九時|くじ}[[から]]{五時|ごじ}[[まで]]です。', spoken: 'くじからごじまでです。', translation: '9시부터 5시까지예요.' },
    ],
  },
] satisfies { id: string; title: string; note: string; examples: ParticleExample[] }[]
