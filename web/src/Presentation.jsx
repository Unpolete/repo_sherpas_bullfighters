import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'

// On a laptop or a projector the app is a phone product shown on a big screen: the client screens open inside a
// phone frame, scaled up so a room can read them. The advisor's screens are made for a desk and stay full width.
// The frame is an iframe of this same app, so the phone layout, its tap zones and its full-height cards stay exact.
export const inFrame = window.self !== window.top
const WIDE = '(min-width: 1024px) and (min-height: 640px)'
const PHONE = { w: 390, h: 844 }
const forAdvisor = (path) => path.startsWith('/advisor')
// What the frame draws outside the phone's box: a 10px ring, and a shadow reaching 24px above and 72px below
// (0 24px 48px). The fit keeps all of it, plus a small margin, inside the window.
const RING = 10, ABOVE = 24, BELOW = 72, MARGIN = 12

// Tell the page around the frame what the phone shows: { name, where, title }. Does nothing outside the frame.
export const tellFrame = (context) => { if (inFrame) window.parent.postMessage({ yfsContext: context }, location.origin) }

export function useWide() {
  const [wide, setWide] = useState(() => !inFrame && matchMedia(WIDE).matches)
  useEffect(() => {
    if (inFrame) return
    const m = matchMedia(WIDE), on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}
export const framed = (wide, path) => wide && !forAdvisor(path) && !new URLSearchParams(location.search).has('full')

// Inside the frame: tell the page around it where we are, and leave the frame for the advisor's desk screens.
export function FrameBridge() {
  const { pathname, search } = useLocation()
  useEffect(() => {
    if (!inFrame) return
    if (forAdvisor(pathname)) window.top.location.assign(pathname + search)
    else window.parent.postMessage({ yfsPath: pathname + search }, location.origin)
  }, [pathname, search])
  return null
}

export function Presentation() {
  const frame = useRef(null)
  const [scale, setScale] = useState(1)
  const [context, setContext] = useState(null)
  useEffect(() => {
    const fit = () => setScale(Math.min(1.3,
      (innerHeight - ABOVE - BELOW - 2 * MARGIN) / PHONE.h,
      (innerWidth * 0.55 - 2 * RING) / PHONE.w))
    fit()
    addEventListener('resize', fit)
    // keep this page's address in step with the screen shown in the phone, so a reload returns to it
    // and show what it shows; a new screen clears the old context until that screen sends its own
    const onMsg = (e) => {
      if (e.origin !== location.origin) return
      if (typeof e.data?.yfsPath === 'string') { history.replaceState(null, '', e.data.yfsPath); setContext(null) }
      if (e.data?.yfsContext) setContext(e.data.yfsContext)
    }
    addEventListener('message', onMsg)
    // arrows pressed outside the phone still move the story
    const onKey = (e) => {
      const w = frame.current?.contentWindow
      if (!w || !['ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) return
      e.preventDefault()
      w.dispatchEvent(new w.KeyboardEvent('keydown', { key: e.key, bubbles: true }))
    }
    addEventListener('keydown', onKey)
    return () => { removeEventListener('resize', fit); removeEventListener('message', onMsg); removeEventListener('keydown', onKey) }
  }, [])
  return (
    <main className="flex min-h-dvh items-center justify-center gap-16 bg-ink px-10 text-mist">
      <div className="max-w-xs">
        <p className="text-lg font-semibold text-brass">Sherpas Wealth</p>
        <h1 className="display mt-3 text-[3.25rem] leading-[1.05]">Your Financial Story</h1>
        <p className="mt-5 text-lg leading-relaxed text-mist/80">Each family's plan, as it reaches them: on their phone.</p>
        {/* what the phone shows right now, for the room */}
        <div className="mt-8 min-h-24 border-l-2 border-brass pl-4" aria-live="polite">
          {context && <>
            <p className="font-semibold">{context.name}</p>
            <p className="mt-1 text-mist/80">{context.where}</p>
            {context.title && <p className="display mt-1 text-[1.5rem] leading-snug">{context.title}</p>}
          </>}
        </div>
        <p className="mt-6 text-mist/70">Use the arrow keys to move through the story.</p>
      </div>
      <div className="flex-none overflow-hidden rounded-[2.75rem] shadow-[0_24px_48px_rgba(0,0,0,0.45)] ring-[10px] ring-black"
        style={{ width: PHONE.w * scale, height: PHONE.h * scale, margin: `${ABOVE + MARGIN}px 0 ${BELOW + MARGIN}px` }}>
        <iframe ref={frame} title="Your Financial Story on a phone" src={location.pathname + location.search}
          onLoad={() => frame.current?.contentWindow?.focus()}
          style={{ width: PHONE.w, height: PHONE.h, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0, display: 'block' }} />
      </div>
    </main>
  )
}
