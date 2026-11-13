// Shared by every screen: API access, event logging and the score count-up.
import { useEffect, useRef, useState } from 'react'
import { animate } from 'motion/react'

export const useApi = (path) => {
  const [data, setData] = useState(null)
  useEffect(() => { fetch(path).then((r) => r.json()).then(setData) }, [path])
  return data
}
export const logEvent = (family, person, type, payload) =>
  fetch('/api/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ family, person, type, payload }) })

// Counts from the score today to the score after the first step: the one celebratory moment of the story.
export function ScoreRise({ from, to }) {
  const ref = useRef(null)
  useEffect(() => {
    // reduced motion: show the final score at once
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { if (ref.current) ref.current.textContent = to; return }
    const c = animate(from, to, { duration: 1.6, delay: 0.5, ease: 'easeOut', onUpdate: (v) => { if (ref.current) ref.current.textContent = Math.round(v) } })
    return () => c.stop()
  }, [from, to])
  return <span ref={ref}>{from}</span>
}
