function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function getBriefChartInterpretation(chartExplanation) {
  const text = normalizeText(chartExplanation)
  if (!text) return ''

  const singleLineText = text.replace(/\s+/g, ' ').trim()
  const firstSentence = singleLineText.match(/[^.!?]+[.!?]?/)
  const briefText = (firstSentence?.[0] || singleLineText).trim()

  if (briefText.length <= 180) {
    return briefText
  }

  return `${briefText.slice(0, 177).trimEnd()}...`
}
