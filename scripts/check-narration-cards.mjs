// Checks assets/narration-cards.md against stories/<family>.json, with no network and no key:
// - every card that has "Go deeper" (all but the worry question) has exactly one script, and no script is extra;
// - every number in a script appears in that family's JSON (as a value or inside its text).
// Usage: node scripts/check-narration-cards.mjs
import { readFileSync, readdirSync } from 'node:fs'
import { parseCards } from './narration-cards.mjs'

const scripts = parseCards(readFileSync('assets/narration-cards.md', 'utf8'))
const nums = (s) => (s.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, '').replace(/\.0+$/, ''))
let bad = 0
const fail = (m) => { bad++; console.log('✗ ' + m) }

const expected = new Set()
const known = {}
for (const f of readdirSync('stories').filter((f) => f.endsWith('.json'))) {
  const fam = JSON.parse(readFileSync(`stories/${f}`, 'utf8'))
  const all = new Set()
  JSON.stringify(fam, (k, v) => {
    if (typeof v === 'number') all.add(String(v))
    if (typeof v === 'string') nums(v).forEach((n) => all.add(n))
    return v
  })
  known[fam.id] = all
  for (const p of fam.people) for (const c of p.cards) if (c.type !== 'worry') expected.add(`${fam.id}/${p.id}/${c.type}`)
}

for (const s of scripts) {
  const key = `${s.family}/${s.person}/${s.card}`
  if (!expected.delete(key)) fail(`${key}: no such card with "Go deeper" (or listed twice)`)
  const missing = nums(s.text).filter((n) => !known[s.family]?.has(n))
  if (missing.length) fail(`${key}: not in stories/${s.family}.json: ${missing.join(', ')}`)
}
for (const k of expected) fail(`${k}: has "Go deeper" but no script`)

const chars = scripts.reduce((a, s) => a + s.text.length, 0)
const words = scripts.map((s) => s.text.split(/\s+/).length)
console.log(`${scripts.length} scripts, ${chars} characters, ${Math.min(...words)}–${Math.max(...words)} words each (≈ ${Math.round(Math.min(...words) / 2.5)}–${Math.round(Math.max(...words) / 2.5)} s)`)
if (bad) { console.log(`${bad} problem(s)`); process.exit(1) }
console.log('✓ every card has a script and every number is in its family JSON')
