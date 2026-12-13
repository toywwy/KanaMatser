import data from './data/pitch-kanjium.json'
import supplementalData from './data/pitch-wiktionary.json'

interface PitchGroup { reading: string; drops: number[] }
const accents: Partial<Record<string, PitchGroup>> = data
const supplements: Partial<Record<string, PitchGroup[]>> = supplementalData

export function pitchAccentFor(glyph: string, romaji: string) {
  const key = `${glyph.replace(/[。！？?!]+$/u, '')}|${romaji}`
  const entry = accents[key]
  return entry ? [entry] : supplements[key]
}

export function pitchMoras(reading: string) {
  return reading.match(/[ぁ-ゖァ-ヺー][ゃゅょぁぃぅぇぉャュョァィゥェォ]?/gu) ?? []
}

export function pitchContour(reading: string, drop: number) {
  const moras = pitchMoras(reading)
  const high = (index: number) => drop === 1 ? index === 0 : index > 0 && (drop === 0 || index < drop)
  return moras.map((mora, index) => ({
    mora,
    high: high(index),
    connects: index + 1 < moras.length
      ? high(index) !== high(index + 1)
      : drop === moras.length,
  }))
}
