import { pitchAccentFor, pitchContour } from './pitchModel'

function labelFor(drop: number) {
  return drop === 0 ? '내림 없음' : `${drop}박 뒤 내림`
}

export function PitchAccent({ glyph, romaji, reading }: { glyph: string; romaji: string; reading?: string }) {
  const groups = pitchAccentFor(glyph, romaji)?.map(group => ({
    ...group,
    reading: group.reading.replace(/[ァ-ヶ]/gu, kana => String.fromCharCode(kana.charCodeAt(0) - 0x60)),
  }))
  const chartReading = groups?.map(group => group.reading).join('')
  const kana = reading && reading !== glyph && reading !== chartReading
    ? <span className="pitch-reading" lang="ja">{reading}</span>
    : null
  if (!groups) return <span className="pitch-accent">
    {kana}<span className="pitch-caption">확인된 높낮이 자료 없음</span>
  </span>
  const firstDrops = groups.map(group => group.drops[0])
  const alternativeDrops = groups.length === 1 ? groups[0].drops.slice(1) : []
  return (
    <span className="pitch-accent">
      {kana}
      <span className="pitch-caption">도쿄식 높낮이 · {firstDrops.map(labelFor).join(' / ')}</span>
      <span className="pitch-groups">
        {groups.map(({ reading, drops }, groupIndex) => {
          const contour = pitchContour(reading, drops[0])
          return <span key={groupIndex} className="pitch-pattern" role="img"
            aria-label={contour.map(({ mora, high }) => `${mora} ${high ? '높음' : '낮음'}`).join(', ')}>
            {contour.map(({ mora, high, connects }, index) =>
              <span className="pitch-mora" key={index} data-tone={high ? 'high' : 'low'} data-connect={connects}
                lang="ja" aria-hidden="true">{mora}</span>,
            )}
          </span>
        })}
      </span>
      {alternativeDrops.length > 0 && <span className="pitch-caption">다른 발음 · {alternativeDrops.map(labelFor).join(' / ')}</span>}
    </span>
  )
}
