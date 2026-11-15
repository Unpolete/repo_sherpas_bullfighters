// What every page of a person's site shares: their story and the family's events, and the small readings made from them.
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useApi } from './shared.jsx'

// The person's story and the family's events. `poll` (ms) re-reads the events while the page is open and visible,
// so an advisor's answer or a partner's step shows up without a reload.
export function usePlan({ poll } = {}) {
  const { family, person } = useParams()
  const data = useApi(`/api/story/${family}/${person}`)
  const [events, setEvents] = useState(null)
  const reload = useCallback(() => fetch(`/api/events/${family}`).then((r) => r.json())
    .then((e) => { if (Array.isArray(e)) setEvents(e) }).catch(() => {}), [family])
  useEffect(() => {
    reload()
    if (!poll) return
    const t = setInterval(() => { if (!document.hidden) reload() }, poll)
    return () => clearInterval(t)
  }, [reload, poll])
  return { family, person, data, events, reload }
}

export const post = (path, body) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  .then((r) => (r.ok ? r.json() : null)).catch(() => null)

export const last = (events, who, type) => events.filter((e) => e.person === who && e.type === type).at(-1)?.payload
// Lower-cases a label's first letter to put it mid-sentence, unless it starts with a name ("Oliver starts college",
// "Liam and Josh's college"): a name from `names`, or a capitalised word the label goes on to treat as a person.
const NAMED = /^[A-Z][a-z]+(?:'s\b| (?:and|&) [A-Z]| (?:starts|is|retires)\b)/
export const lower = (s, names = []) => (NAMED.test(s) || names.some((n) => n && new RegExp(`^${n}\\b`).test(s)) ? s : s.charAt(0).toLowerCase() + s.slice(1))
// the household's first names, adults and children
export const namesOf = (family) => [...family.household.split(/\s*&\s*|\s+and\s+/), ...family.kids.map((k) => k.name)].filter(Boolean)

// Steps belong to the family: either partner can mark one done. `justDone` and `undone` are this page's own changes
// since the events were last read, so the page answers at once.
export const doneSteps = (events, person, justDone = [], undone = []) => new Set([
  ...events.filter((e) => e.type === 'step_done' && !(e.person === person && undone.includes(e.payload?.label))).map((e) => e.payload?.label),
  ...justDone,
])
// who marked a step done (the latest mark), by person id
export const doneBy = (events, title) => events.filter((e) => e.type === 'step_done' && e.payload?.label === title).at(-1)

// The server stores times in UTC as "YYYY-MM-DD HH:MM:SS".
export const at = (created) => (created ? new Date(`${created.replace(' ', 'T')}Z`) : null)
export const day = (created) => at(created)?.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) ?? ''

// The person's messages to their advisor, each with the advisor's latest answer to that exact text.
export function advisorThread(events, person) {
  const mine = events.filter((e) => e.person === person)
  return mine.filter((e) => e.type === 'advisor_request' && e.payload?.label).map((q) => {
    const a = mine.filter((e) => e.type === 'advisor_reply' && e.payload?.to === q.payload.label).at(-1)
    return { q: q.payload.label, asked: q.created_at, answer: a?.payload?.label, answered: a?.created_at }
  })
}

// Answers the person has not opened the advisor page to see yet. A per-device count, a convenience only.
const seenKey = (family, person) => `yfs.advisorSeen.${family}.${person}`
export const answersSeen = {
  get: (family, person) => { try { return Number(localStorage.getItem(seenKey(family, person))) || 0 } catch { return 0 } },
  set: (family, person, n) => { try { localStorage.setItem(seenKey(family, person), String(n)) } catch { /* storage blocked */ } },
}
export const answerCount = (events, person) => advisorThread(events, person).filter((t) => t.answer).length

// The plan's life goals from the goals card, counted from the plan's own year (`in_years`), not today's calendar:
// `now` has begun or falls this year ("Ethan is in college"), `ahead` is still to come.
export function planGoals(data) {
  const card = data.person.cards.find((c) => c.type === 'goals')
  const items = [...(card?.items ?? [])].sort((a, b) => a.year - b.year)
  const left = (g) => g.in_years ?? g.year - (card?.plan_year ?? new Date().getFullYear())
  return { card, year: card?.plan_year ?? new Date().getFullYear(), now: items.filter((g) => left(g) <= 0), ahead: items.filter((g) => left(g) > 0), left }
}
// A goal's line on a page addressed to "you": the person's own retirement reads "You retire at 58".
export const goalLabel = (g, me) => (g.kind === 'retire' && g.label === `${me} retires`
  ? { label: `You retire${g.note ? ` ${g.note}` : ''}`, note: null } : { label: g.label, note: g.note })
// What a goal still to come is called in "before …": "Buy a car" -> "buying a car", "Liam starts college" stays.
const gerund = (label, names) => {
  if (NAMED.test(label) || names.some((n) => label.startsWith(n))) return label
  const [w, ...rest] = label.split(' ')
  return [w.toLowerCase().replace(/e$/, '') + 'ing', ...rest].join(' ')
}

// The cash cushion against the plan's own recommended range: 'low' below it, 'above' over it, 'in' within it.
export const cushionOf = (card) => {
  const months = card?.cushion_months, target = card?.cushion_target
  if (months == null || !target) return { months, target, state: null }
  return { months, target, state: months < target[0] ? 'low' : months > target[1] ? 'above' : 'in' }
}

// The partner's side of the plan, read only from what they did in the app: whether they have been through their
// story (they answered its worry question) and whether this person already sent them the story.
export function partnerState(events, person, partner) {
  const pid = partner.toLowerCase()
  return {
    pid,
    worry: last(events, pid, 'worry'),
    choice: last(events, pid, 'choice'),
    sent: events.some((e) => e.person === pid && e.type === 'nudge_sent' && e.payload?.kind === 'partner' && e.payload?.from === person),
  }
}
// Sends the partner their story on WhatsApp (shown in the phone preview). Resolves to true once sent.
export const sendPartnerStory = (family, person, partner) => post('/api/nudge', { family, person: partner.toLowerCase(), kind: 'partner', from: person }).then(Boolean)

// Why the next step comes now, in the plan's words: the story's step card for this person's worry when the step is
// the one the story starts with, otherwise what the step does in money or in score.
export function whyNow(data, move, worry) {
  if (!move) return null
  const step = data.person.cards.find((c) => c.type === 'step')
  if (step?.move === move.title) return step.variants?.[worry?.id] ?? step.variants?.other ?? null
  if (move.impact) return `${move.impact.amount} ${move.impact.text}.`
  if (move.score_after > move.score_before) return `On its own, it takes your health score from ${move.score_before} to ${move.score_after}.`
  return null
}

// Questions for the Coach, built from this person's plan, never written per family: why the next step comes before
// the next goal, what the projection says about their savings, and what the plan says about their worry.
export function coachStarters(data, events, person, done) {
  const f = data.family, names = namesOf(f), couple = (data.partners?.length ?? 0) > 0
  const card = (t) => data.person.cards.find((c) => c.type === t)
  const out = []
  const current = f.moves.find((m) => !done.has(m.title))
  const goal = planGoals(data).ahead.find((g) => g.kind !== 'retire')
  if (current) out.push(`Why ${lower(current.plain ?? current.title)} ${goal ? `before ${gerund(goal.label, names)} in ${goal.year}` : 'first'}?`)
  const years = card('years')
  if (years?.runs_out_year) {
    const age = !couple && years.series?.find((d) => d.year === years.runs_out_year)?.age
    out.push(age ? `Why do my savings run out at ${age}?` : `Why do ${couple ? 'our' : 'my'} savings run out in ${years.runs_out_year}?`)
  } else if (years) out.push(`Will ${couple ? 'our' : 'my'} savings last through retirement?`)
  const worry = last(events, person, 'worry')
  if (worry && worry.id !== 'other') out.push(`What does my plan say about ${lower(worry.label, names)}?`)
  else if (card('how')) out.push(`Why is my health score ${card('how').score}?`)
  return out
}
