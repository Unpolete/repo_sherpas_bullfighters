import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useSession } from './shared.jsx'

// On a laptop or a projector the story is a phone experience shown on a big screen: the story, its voice mode and
// the phone preview open inside a phone frame (the welcome before the story is a page of the person's site), scaled up so a room can read them. Everything
// else (sign in, the person's home, goals, Coach and advisor pages, the advisor's desk) is a web page at full width.
// The frame is an iframe of this same app, so the phone layout, its tap zones and its full-height cards stay exact.
export const inFrame = window.self !== window.top
const WIDE = '(min-width: 1024px) and (min-height: 640px)'
const PHONE = { w: 390, h: 844 }
// the screens drawn in the phone frame on a wide screen
const phoneScreen = (path) => /^\/f\/[^/]+\/[^/]+\/(story|voice)\/?$/.test(path) || path.startsWith('/phone/')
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
export const framed = (wide, path) => wide && phoneScreen(path) && !new URLSearchParams(location.search).has('full')

// Inside the frame: tell the page around it where we are, and hand any web page (home, goals, the advisor's desk...)
// back to it, so that page opens at full width instead of inside the phone.
export function FrameBridge() {
  const { pathname, search, hash } = useLocation()
  useEffect(() => {
    if (!inFrame) return
    window.parent.postMessage(phoneScreen(pathname) ? { yfsPath: pathname + search } : { yfsLeave: pathname + search + hash }, location.origin)
  }, [pathname, search, hash])
  return null
}

export function Presentation() {
  const frame = useRef(null)
  const go = useNavigate()
  const { pathname } = useLocation()
  // the screen the phone opened on; later moves inside the phone happen there, without reloading the frame
  const [src] = useState(() => location.pathname + location.search)
  const [scale, setScale] = useState(1)
  const [context, setContext] = useState(null)
  const home = pathname.match(/^\/f\/[^/]+\/[^/]+/)?.[0]
  // a person watching their own story, or an advisor presenting a family's plan to a room
  const own = useSession().session?.role === 'person'
  const story = /\/story\/?$/.test(pathname)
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
      if (typeof e.data?.yfsLeave === 'string') go(e.data.yfsLeave)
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
  }, [go])
  return (
    <main className="flex min-h-dvh items-center justify-center gap-16 bg-ink px-10 text-mist">
      <div className="max-w-xs">
        <p className="text-lg font-semibold text-brass">Sherpas Wealth</p>
        <h1 className="display mt-3 text-[3.25rem] leading-[1.05]">Your Financial Story</h1>
        <p className="mt-5 text-lg leading-relaxed text-mist/80">{own ? 'Your plan as a short story, made for your phone.' : "Each family's plan, as it reaches them: on their phone."}</p>
        {/* what the phone shows right now, for the room; the brass rule only once there is something to show */}
        <div className={`mt-8 min-h-24 pl-4 ${context ? 'border-l-2 border-brass' : ''}`} aria-live="polite">
          {context && <>
            <p className="font-semibold">{context.name}</p>
            <p className="mt-1 text-mist/80">{context.where}</p>
            {context.title && <p className="display mt-1 text-[1.5rem] leading-snug">{context.title}</p>}
          </>}
        </div>
        {story && <p className="mt-6 text-mist/70">Use the arrow keys to move through the story.</p>}
        {home && <Link to={home} className="mt-6 inline-flex min-h-11 items-center gap-2 font-semibold text-mist underline decoration-mist/50 underline-offset-4">Back to your plan</Link>}
      </div>
      <div className="flex-none overflow-hidden rounded-[2.75rem] shadow-[0_24px_48px_rgba(0,0,0,0.45)] ring-[10px] ring-black"
        style={{ width: PHONE.w * scale, height: PHONE.h * scale, margin: `${ABOVE + MARGIN}px 0 ${BELOW + MARGIN}px` }}>
        <iframe ref={frame} title="Your Financial Story on a phone" src={src}
          onLoad={() => frame.current?.contentWindow?.focus()}
          style={{ width: PHONE.w, height: PHONE.h, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0, display: 'block' }} />
      </div>
    </main>
  )
}
