// Checks the narration scripts against the plan, with no network and no key:
// - assets/narration-cards.md: every card that has "Go deeper" (all but the worry question) has exactly one script,
//   and no script is extra;
// - every number in a script (narration-cards.md and narration.md) appears in that family's story JSON or in its
//   Sherpas plan (cases/<family>/financial-health.json);
// - in a couple, a script for one person never gives them a figure the plan keeps for the other (client / co-client
//   fields: life cover, its shortfall, the recommended range, earned income...) unless that sentence names the partner.
//   Emily's script saying "life insurance is $1,350,000 short" (Daniel's shortfall; hers is $1,000,000) fails here.
// Usage: node scripts/check-narration-cards.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { parseCards } from './narration-cards.mjs'

const nums = (s) => (s.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, '').replace(/\.0+$/, ''))
let bad = 0
const PERSONAL = /Coverage|Shortfall|Excess|EarnedIncome|Salary/
const TOPIC = /insur|cover|short|income|salar|earn|pay(s|ing)? you/i // a sentence about one person's cover or pay
const fail = (m) => { bad++; console.log('✗ ' + m) }

// every number a family's story and plan hold, and each adult's own client / co-client figures
const known = {}, own = {}
const expected = new Set()
const collect = (o, all) => JSON.stringify(o, (k, v) => {
  if (typeof v === 'number') all.add(String(v))
  if (typeof v === 'string') nums(v).forEach((n) => all.add(n))
  return v
})
for (const f of readdirSync('stories').filter((f) => f.endsWith('.json'))) {
  const fam = JSON.parse(readFileSync(`stories/${f}`, 'utf8'))
  const all = new Set()
  collect(fam, all)
  const planFile = `cases/${fam.id}/financial-health.json`
  if (existsSync(planFile)) {
    const plan = JSON.parse(readFileSync(planFile, 'utf8'))
    collect(plan, all)
    const names = plan.key_metrics?.protection?.emergencyFund?.clientProfile ?? {}
    if (names.clientName && names.coClientName) {
      // pairs like clientShortfall / coClientShortfall or recommendedClientMinCoverage / recommendedCoClientMinCoverage
      const mine = { [names.clientName.toLowerCase()]: new Set(), [names.coClientName.toLowerCase()]: new Set() }
      const partnerOf = { [names.clientName.toLowerCase()]: names.coClientName, [names.coClientName.toLowerCase()]: names.clientName }
      const pairs = []
      const walk = (o) => {
        if (!o || typeof o !== 'object') return
        for (const [k, v] of Object.entries(o)) {
          const co = k.startsWith('client') ? 'coClient' + k.slice(6) : k.includes('Client') && !k.includes('CoClient') ? k.replace('Client', 'CoClient') : null
          // only what belongs to one person: life cover and its gap, the recommended range, earned income
          if (co && PERSONAL.test(k) && typeof v === 'number' && typeof o[co] === 'number' && v !== o[co] && Math.max(v, o[co]) >= 1000) pairs.push([v, o[co]])
          walk(v)
        }
      }
      walk(plan)
      for (const [c, cc] of pairs) { mine[names.clientName.toLowerCase()].add(String(c)); mine[names.coClientName.toLowerCase()].add(String(cc)) }
      own[fam.id] = { mine, partnerOf }
    }
  }
  known[fam.id] = all
  for (const p of fam.people) for (const c of p.cards) if (c.type !== 'worry') expected.add(`${fam.id}/${p.id}/${c.type}`)
}

const checkText = (where, family, person, text) => {
  const missing = nums(text).filter((n) => !known[family]?.has(n))
  if (missing.length) fail(`${where}: not in stories/${family}.json or its plan: ${missing.join(', ')}`)
  const o = own[family]
  if (!o) return
  const me = o.mine[person], partner = o.partnerOf[person]
  if (!me || !partner) return
  const theirs = o.mine[partner.toLowerCase()]
  for (const sentence of text.split(/(?<=[.!?:])\s+/)) {
    if (sentence.includes(partner)) continue // "Life cover is $250,000 for Daniel": the partner is named
    if (!TOPIC.test(sentence)) continue // "A $600,000 home" is not Melanie's $600,000 of recommended cover
    const wrong = nums(sentence).filter((n) => theirs.has(n) && !me.has(n))
    if (wrong.length) fail(`${where}: ${wrong.map((n) => '$' + Number(n).toLocaleString('en-US')).join(', ')} is ${partner}'s figure in the plan, not ${person[0].toUpperCase() + person.slice(1)}'s: "${sentence.slice(0, 90)}"`)
  }
}

const scripts = parseCards(readFileSync('assets/narration-cards.md', 'utf8'))
for (const s of scripts) {
  const key = `${s.family}/${s.person}/${s.card}`
  if (!expected.delete(key)) fail(`${key}: no such card with "Go deeper" (or listed twice)`)
  checkText(key, s.family, s.person, s.text)
}
for (const k of expected) fail(`${k}: has "Go deeper" but no script`)

// the one-minute narration per person: "## <family> / <person>" and its paragraph
let minutes = 0
for (const block of readFileSync('assets/narration.md', 'utf8').split(/^## /m).slice(1)) {
  const [head, ...rest] = block.split('\n')
  const [family, person] = head.split('/').map((x) => x.trim())
  const text = rest.join(' ').replace(/\s+/g, ' ').trim()
  if (family && person && text) { minutes++; checkText(`narration.md ${family}/${person}`, family, person, text) }
}

const chars = scripts.reduce((a, s) => a + s.text.length, 0)
const words = scripts.map((s) => s.text.split(/\s+/).length)
console.log(`${scripts.length} card scripts, ${chars} characters, ${Math.min(...words)}–${Math.max(...words)} words each; ${minutes} one-minute scripts`)
if (bad) { console.log(`${bad} problem(s)`); process.exit(1) }
console.log('✓ every card has a script, every number is in its family\'s story or plan, and no one is given their partner\'s figures')
