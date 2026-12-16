export function ExampleLine({ text, highlight, showReading }: { text: string; highlight?: string; showReading: boolean }) {
  function mark(value: string) {
    if (!highlight) return value
    return value.split(highlight).flatMap((part, index) =>
      index === 0 ? [part] : [<mark key={index}>{highlight}</mark>, part],
    )
  }
  return <p lang="ja">{text.split(/(\{[^{}|]+\|[^{}|]+\}|\[\[[^\]]+\]\])/g).map((part, index) => {
    const emphasis = part.match(/^\[\[([^\]]+)\]\]$/)
    if (emphasis) return <mark key={index}>{emphasis[1]}</mark>
    const ruby = part.match(/^\{([^{}|]+)\|([^{}|]+)\}$/)
    return ruby ? <ruby key={index}>{mark(ruby[1])}{showReading && <rt>{mark(ruby[2])}</rt>}</ruby>
      : <span key={index}>{mark(part)}</span>
  })}</p>
}
