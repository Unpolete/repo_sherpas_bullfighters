// Shared by every screen: API access, event logging, the score count-up and the score scale.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { animate, motion, useReducedMotion } from 'motion/react' // eslint-disable-line no-unused-vars -- motion is used as <motion.div>, which this lint setup does not see

// Light or dark, chosen with the sun / moon button and kept in this browser. With no choice every screen looks as
// designed (deep story cards, white site); a choice turns every surface to it (see "Light and dark" in index.css).
const THEME = 'yfs.theme'
export const savedTheme = () => { try { const t = localStorage.getItem(THEME); return t === 'light' || t === 'dark' ? t : null } catch { return null } }
export const applyTheme = (t) => { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme }
// The button offers the other mode from the one this screen shows now: the choice, or the surface's own design.
export function ThemeToggle({ className = '' }) {
  const ref = useRef(null)
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || null)
  const [own, setOwn] = useState('dark')
  // after every render on purpose: the surface under the button (a story card) changes; it only sets state when it differs
  useLayoutEffect(() => { const s = ref.current?.closest('[data-sky]')?.dataset.sky === 'light' ? 'light' : 'dark'; if (s !== own) setOwn(s) }) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = theme ?? own, next = shown === 'dark' ? 'light' : 'dark'
  const pick = () => { applyTheme(next); try { localStorage.setItem(THEME, next) } catch { /* storage blocked: it lasts until a reload */ } setTheme(next) }
  return (
    <button ref={ref} type="button" onClick={pick} aria-label={next === 'light' ? 'Switch to light mode' : 'Switch to dark mode'} title={next === 'light' ? 'Light mode' : 'Dark mode'}
      className={`relative z-10 flex size-11 flex-none items-center justify-center rounded-full ${className}`}>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {next === 'light'
          ? <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" /></>
          : <path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6Z" />}
      </svg>
    </button>
  )
}

// A null path fetches nothing. A response that arrives after the path changed is dropped,
// so a slow earlier request can never overwrite the data of the current one.
// A family's plan and the list of families do not change while the app is open: what one screen has read, the next
// shows at once (the welcome has read the story the story opens with, so it opens with no empty screen between them),
// while it is read again in the background. Answers, events and messages are always read fresh.
const kept = new Map()
const keep = (path) => /^\/api\/(story\/|families$)/.test(path ?? '')
export const useApi = (path) => {
  const [data, setData] = useState(() => (keep(path) ? kept.get(path) ?? null : null))
  useEffect(() => {
    if (!path) return
    let current = true
    if (keep(path) && kept.has(path)) setData(kept.get(path))
    fetch(path).then((r) => r.json()).then((d) => { if (keep(path)) kept.set(path, d); if (current) setData(d) }).catch(() => {})
    return () => { current = false }
  }, [path])
  return data
}
export const logEvent = (family, person, type, payload) =>
  fetch('/api/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ family, person, type, payload }) })

// One timing for every score change, so the counting number and the marker on the scale arrive together.
// Short on purpose: the final figure is readable within about half a second.
export const RISE = { duration: 0.6, delay: 0.1, ease: [0.25, 0.1, 0.25, 1] }

// Counts from one figure to another, on the shared timing unless told otherwise. `format` adds thousands commas.
export function ScoreRise({ from, to, delay = RISE.delay, duration = RISE.duration, format = false }) {
  const ref = useRef(null)
  const show = (v) => (format ? Math.round(v).toLocaleString('en-US') : String(Math.round(v)))
  useEffect(() => {
    // reduced motion: show the final figure at once
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { if (ref.current) ref.current.textContent = show(to); return }
    const c = animate(from, to, { ...RISE, delay, duration, onUpdate: (v) => { if (ref.current) ref.current.textContent = show(v) } })
    return () => c.stop()
  }, [from, to, delay, duration]) // eslint-disable-line react-hooks/exhaustive-deps -- show depends only on format
  return <span ref={ref}>{show(from)}</span>
}

// The health score on its 0 to 100 scale. With `from`, a quiet dot marks today and the brass marker travels to `value`.
// With `slide`, the marker alone travels in from the left edge, after `delay`.
export function Scale({ value, from, slide, delay = RISE.delay, className = '' }) {
  const calm = useReducedMotion()
  const t = calm ? { duration: 0 } : { ...RISE, delay }
  const start = from ?? (slide ? 0 : value)
  return (
    <div className={`relative h-9 ${className}`} aria-hidden>
      <div className="absolute inset-x-0 top-3 h-px bg-current opacity-35" />
      {[0, 25, 50, 75, 100].map((k) => <div key={k} className="absolute top-1.5 h-3 w-px bg-current opacity-35" style={{ left: `${k}%` }} />)}
      {from != null && <>
        <motion.div className="absolute top-[11px] h-[3px] origin-left bg-brass" style={{ left: `${from}%`, width: `${value - from}%` }}
          initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={t} />
        <div className="absolute top-[8.5px] size-2 -translate-x-1/2 rounded-full bg-current" style={{ left: `${from}%` }} />
      </>}
      <motion.div className="absolute top-[3px] h-[19px] w-[3px] -translate-x-1/2 bg-brass" initial={{ left: `${start}%` }} animate={{ left: `${value}%` }} transition={t} />
      <span className="absolute left-0 top-5 text-xs tabular-nums opacity-70">0</span>
      <span className="absolute right-0 top-5 text-xs tabular-nums opacity-70">100</span>
    </div>
  )
}

// Steps done out of all of them, as a ring. The arc grows from `from` to `value` when it appears.
export function Ring({ value, max, from = value, size = 56, delay = 0.3, children }) {
  const calm = useReducedMotion()
  return (
    <div className="relative flex-none" style={{ width: size, height: size }}>
      <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90" fill="none" aria-hidden>
        <circle cx="24" cy="24" r="21" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" />
        {value > 0 && <motion.circle cx="24" cy="24" r="21" stroke="var(--color-brass)" strokeWidth="3" strokeLinecap="round"
          initial={{ pathLength: from / max }} animate={{ pathLength: value / max }} transition={calm ? { duration: 0 } : { duration: 0.9, delay, ease: 'easeOut' }} />}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  )
}

// A check mark that draws itself once: the confirmation for anything the person has just done.
export function Check({ className = '', delay = 0, ring = true }) {
  const calm = useReducedMotion()
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden>
      {ring && <circle cx="24" cy="24" r="22" stroke="currentColor" strokeWidth="1.5" />}
      <motion.path d="M15 24.5 21.5 31 33.5 18" stroke="currentColor" strokeWidth={ring ? 2 : 4} strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: calm ? 1 : 0 }} animate={{ pathLength: 1 }} transition={calm ? { duration: 0 } : { duration: 0.45, delay, ease: 'easeOut' }} />
    </svg>
  )
}

// Who is signed in on this device: { family, person, role: 'person' | 'advisor' }. A demo convenience, not security:
// it only decides which screens to show. Blocked storage (private mode, previews) just means nobody stays signed in.
// shortcut: no server-side session, so any API call still works without signing in; a real build needs auth on the API.
const KEY = 'yfs.session'
let mem = null // stands in for storage when the browser blocks it, so signing in still works until a reload
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? mem } catch { return mem } }
export function useSession() {
  const [session, setSession] = useState(read)
  const signIn = (s) => { mem = s; try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* storage blocked */ } setSession(s) }
  const signOut = () => { mem = null; try { localStorage.removeItem(KEY) } catch { /* storage blocked */ } setSession(null) }
  return { session, signIn, signOut }
}
// A per-device flag ("seen the Listen tag", "seen the hub intro"), for small conveniences only.
export const flag = {
  get: (k) => { try { return localStorage.getItem(k) === '1' } catch { return false } },
  set: (k) => { try { localStorage.setItem(k, '1') } catch { /* storage blocked */ } },
}
// Demo usernames: <person>@<last part of the family id>.demo, e.g. melanie@weah.demo. Visibly synthetic on purpose.
export const DEMO_CODE = '2026'
export const ADVISOR_USER = 'advisor@sherpas.demo'
export const userOf = (family, person) => `${person}@${family.split('-').at(-1)}.demo`
export const lastName = (family) => { const s = family.split('-').at(-1); return s[0].toUpperCase() + s.slice(1) }
// The plan scores step 1 on its own: with it done, the health score is where that step takes it.
// The health score once steps are done. The plan scores each step on its own, from today's score; it does not give
// a combined figure. So this is the highest score any done step reaches: a floor the plan supports, never a sum.
export const scoreNow = (family, done) =>
  Math.max(family.score, ...family.moves.filter((m) => done.has(m.title)).map((m) => m.score_after))
