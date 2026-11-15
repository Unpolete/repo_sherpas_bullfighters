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
export const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1)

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
