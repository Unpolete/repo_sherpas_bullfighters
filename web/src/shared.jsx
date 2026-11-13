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

// Counts from the score today to the score after a step.
export function ScoreRise({ from, to }) {
  const ref = useRef(null)
  useEffect(() => {
    // reduced motion: show the final score at once
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { if (ref.current) ref.current.textContent = to; return }
    const c = animate(from, to, { ...RISE, onUpdate: (v) => { if (ref.current) ref.current.textContent = Math.round(v) } })
    return () => c.stop()
  }, [from, to])
  return <span ref={ref}>{from}</span>
}

// The health score on its 0 to 100 scale. With `from`, a quiet dot marks today and the brass marker travels to `value`.
export function Scale({ value, from, className = '' }) {
  const calm = useReducedMotion()
  const t = calm ? { duration: 0 } : RISE
  const start = from ?? value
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
