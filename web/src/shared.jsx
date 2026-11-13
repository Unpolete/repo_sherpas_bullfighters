// Shared by every screen: API access, event logging, the score count-up and the score scale.
import { useEffect, useRef, useState } from 'react'
import { animate, motion, useReducedMotion } from 'motion/react' // eslint-disable-line no-unused-vars -- motion is used as <motion.div>, which this lint setup does not see

// A null path fetches nothing. A response that arrives after the path changed is dropped,
// so a slow earlier request can never overwrite the data of the current one.
export const useApi = (path) => {
  const [data, setData] = useState(null)
  useEffect(() => {
    if (!path) return
    let current = true
    fetch(path).then((r) => r.json()).then((d) => { if (current) setData(d) }).catch(() => {})
    return () => { current = false }
  }, [path])
  return data
}
export const logEvent = (family, person, type, payload) =>
  fetch('/api/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ family, person, type, payload }) })

// One timing for every score change, so the counting number and the marker on the scale arrive together.
export const RISE = { duration: 1.4, delay: 0.4, ease: [0.25, 0.1, 0.25, 1] }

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
