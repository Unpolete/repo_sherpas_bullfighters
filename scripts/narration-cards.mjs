// Reads assets/narration-cards.md: each "## <family> / <person> / <card>" heading and the paragraph under it.
export function parseCards(md) {
  const out = []
  for (const block of md.split(/^## /m).slice(1)) {
    const [head, ...rest] = block.split('\n')
    const [family, person, card] = head.split('/').map((s) => s.trim())
    const text = rest.join(' ').replace(/\s+/g, ' ').trim()
    if (family && person && card && text) out.push({ family, person, card, text })
  }
  return out
}
