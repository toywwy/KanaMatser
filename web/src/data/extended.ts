import { kana, type Kana, type Script } from './kana'

export const categories = {
  basic: '청음',
  dakuten: '탁음',
  handakuten: '반탁음',
  yoon: '요음',
  sokuon: '촉음',
  'long-vowel': '장음',
} as const

const voicedRows = [
  ['k', 'がぎぐげご', 'ga gi gu ge go', '가 기 구 게 고'],
  ['s', 'ざじずぜぞ', 'za ji zu ze zo', '자 지 즈 제 조'],
  ['t', 'だぢづでど', 'da di du de do', '다 지 즈 데 도'],
  ['h', 'ばびぶべぼ', 'ba bi bu be bo', '바 비 부 베 보'],
  ['h', 'ぱぴぷぺぽ', 'pa pi pu pe po', '파 피 푸 페 포'],
] as const

const contracted = [
  ['k', 'き', 'ky', '캬 큐 쿄'], ['k', 'ぎ', 'gy', '갸 규 교'],
  ['s', 'し', 'sh', '샤 슈 쇼'], ['s', 'じ', 'j', '자 주 조'],
  ['t', 'ち', 'ch', '차 추 초'], ['n', 'に', 'ny', '냐 뉴 뇨'],
  ['h', 'ひ', 'hy', '햐 휴 효'], ['h', 'び', 'by', '뱌 뷰 뵤'],
  ['h', 'ぴ', 'py', '퍄 퓨 표'], ['m', 'み', 'my', '먀 뮤 묘'], ['r', 'り', 'ry', '랴 류 료'],
] as const

function glyphFor(text: string, script: Script) {
  return script === 'hiragana' ? text : Array.from(text, char => String.fromCodePoint(char.codePointAt(0)! + 0x60)).join('')
}

function extrasFor(script: Script) {
  let order = 46
  function make(
    category: Kana['category'], rowId: Kana['rowId'], column: Kana['column'],
    glyph: string, kanaKey: string, korean: string, phoneticKey = kanaKey, note?: string,
  ): Kana {
    return {
      id: `${script === 'hiragana' ? 'h' : 'k'}-${kanaKey}`,
      script, glyph: glyph === 'ー' ? glyph : glyphFor(glyph, script),
      kanaKey, rowId, column, order: order++, category, romaji: kanaKey, korean, phoneticKey, note,
    }
  }

  const voiced = voicedRows.flatMap(([row, glyphs, romaji, korean], rowIndex) =>
    Array.from(glyphs, (glyph, column) => {
      const key = romaji.split(' ')[column]
      const merged = key === 'di' ? 'ji' : key === 'du' ? 'zu' : key
      return make(rowIndex === 4 ? 'handakuten' : 'dakuten', row, column as Kana['column'],
        glyph, key, korean.split(' ')[column], merged,
        key !== merged ? `보통 ${merged}와 발음이 같습니다. 입력할 때 ${key}로 구분할 수 있어요.` : undefined)
    }),
  )
  const yoon = contracted.flatMap(([row, stem, key, korean]) =>
    (['ゃ', 'ゅ', 'ょ'] as const).map((small, index) =>
      make('yoon', row, ([0, 2, 4] as const)[index],
        stem + small, key + ['a', 'u', 'o'][index], korean.split(' ')[index]),
    ),
  )
  const sokuon = make('sokuon', 't', 2, 'っ', 'xtsu', '다음 자음이 길어짐', 'sokuon',
    '독립된 발음 없이 다음 자음을 한 박 길게 만듭니다. 예시 きって')
  const long = script === 'katakana' ? [make('long-vowel', 'a', 0, 'ー', 'long', '앞 모음을 길게', 'long',
    '가타카나에서 앞 모음을 한 박 더 늘입니다. 히라가나에서는 보통 모음을 덧붙입니다. 예시 コーヒー')] : []
  return [...voiced, ...yoon, sokuon, ...long]
}

export const extendedKana = [...extrasFor('hiragana'), ...extrasFor('katakana')]
export const allKana = [...kana, ...extendedKana]
export const kanaById = new Map(allKana.map(entry => [entry.id, entry]))
export const practiceKana = allKana.filter(entry => entry.category !== 'sokuon' && entry.category !== 'long-vowel')

const yoonStems = [
  ['청음', 'きしちにひみり'],
  ['탁음', 'ぎじび'],
  ['반탁음', 'ぴ'],
] as const

export function yoonChartGroups(script: Script) {
  const characters = extendedKana.filter(entry => entry.script === script && entry.category === 'yoon')
  return yoonStems.map(([label, stems]) => ({
    label,
    rows: [...glyphFor(stems, script)].map(stem => ({
      stem,
      characters: characters.filter(entry => entry.glyph.startsWith(stem)),
    })),
  }))
}

export const similarGroups = [
  ['h-nu', 'h-me', 'h-ne'], ['h-sa', 'h-ki', 'h-chi'], ['h-re', 'h-wa', 'h-ne'],
  ['k-shi', 'k-tsu'], ['k-so', 'k-n'], ['k-ku', 'k-ta'], ['k-wa', 'k-u', 'k-fu'],
].map(group => group.map(id => kanaById.get(id)!))

export const words = [
  ['ねこ', '네코', '고양이', 'neko'], ['いぬ', '이누', '개', 'inu'], ['すし', '스시', '초밥', 'sushi'],
  ['みず', '미즈', '물', 'mizu'], ['さくら', '사쿠라', '벚꽃', 'sakura'], ['ほん', '혼', '책', 'hon'],
  ['きって', '킷테', '우표', 'kitte'], ['がっこう', '갓코오', '학교', 'gakkou'], ['きょう', '쿄오', '오늘', 'kyou'],
  ['パン', '팡', '빵', 'pan'], ['バス', '바스', '버스', 'basu'], ['コーヒー', '코오히이', '커피', 'koohii'],
] as const
