// The frame of a person's site: a header with the brand, the five places and their account; on a phone, the places
// sit in a tab bar at the bottom, in the thumb zone. The story itself is not drawn in this frame: it is a full-screen,
// phone-style experience of its own.
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom'
import { useSession, userOf } from './shared.jsx'
import { answerCount, answersSeen } from './person.js'

const stroke = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
const ICON = {
  home: <path d="M4 11.5 12 5l8 6.5M6.5 9.5V19h11V9.5M10 19v-5h4v5" />,
  story: <><rect x="5" y="3.5" width="14" height="17" rx="2.5" /><path d="m10.5 9.5 4 2.5-4 2.5z" /></>,
  goals: <><path d="M6 20V4.5" /><path d="M6 5h11l-2.5 3.5L17 12H6" /></>,
  coach: <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V16h0a2 2 0 0 1-2-2z" />,
  listen: <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" />,
  doc: <><path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10.5a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5z" /><path d="M14 3.5V8h4M9.5 12.5h5M9.5 16h5" /></>,
  advisor: <><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5" /></>,
}
export const Icon = ({ name, className = 'size-6' }) => <svg {...stroke} className={className}>{ICON[name]}</svg>

const PAGES = [
  { to: '', label: 'Home', icon: 'home' },
  { to: '/story', label: 'Story', icon: 'story' },
  { to: '/goals', label: 'Goals', icon: 'goals' },
  { to: '/coach', label: 'Coach', icon: 'coach' },
  { to: '/advisor', label: 'Advisor', icon: 'advisor' },
]

// The initial, with who is signed in and the way out.
function Me({ family, person, name }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const { signOut } = useSession()
  const go = useNavigate()
  useEffect(() => {
    if (!open) return
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div ref={box} className="relative flex-none">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Account: ${name}`}
        className="display flex size-11 items-center justify-center rounded-full bg-ink text-xl text-mist">{name[0]}</button>
      {open && (
        <div className="absolute right-0 top-13 z-30 w-64 rounded-md border border-ink/15 bg-white p-3 shadow-sm">
          <p className="text-sm text-ink/75">Signed in as</p>
          <p className="font-semibold break-all">{userOf(family, person)}</p>
          <button onClick={() => { signOut(); go('/') }} className="mt-3 min-h-11 w-full rounded-md border border-ink/40 font-semibold">Sign out</button>
        </div>
      )}
    </div>
  )
}

// A person's page. `data` and `events` may still be loading: the frame is drawn at once, with a quiet line in place
// of the page, so the screen is never blank.
export function Site({ data, events, children }) {
  const { family, person } = useParams()
  const base = `/f/${family}/${person}`
  // a dot on Advisor when an answer came in since the person last opened that page
  const fresh = events ? answerCount(events, person) > answersSeen.get(family, person) : false
  const badge = (p, active) => p.icon === 'advisor' && fresh && !active
  return (
    <div data-sky="light" className="min-h-dvh bg-mist text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-40 focus:rounded-md focus:bg-white focus:px-4 focus:py-3 focus:font-semibold">Skip to content</a>
      <header className="sticky top-0 z-20 border-b border-ink/15 bg-mist/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6 lg:px-10">
          <Link to={base} className="flex min-h-11 items-center gap-2 font-semibold">
            <span className="text-brass-ink">Sherpas</span><span className="text-ink/80">Your Financial Story</span>
          </Link>
          <nav aria-label="Main" className="ml-auto hidden h-full lg:block">
            <ul className="flex h-full items-stretch gap-1">
              {PAGES.map((p) => (
                <li key={p.label} className="flex">
                  <NavLink to={base + p.to} end className={({ isActive }) =>
                    `relative flex min-h-11 items-center gap-2 px-3 text-[0.9375rem] ${isActive ? 'font-semibold text-ink after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:bg-brass-ink' : 'text-ink/75 hover:text-ink'}`}>
                    {({ isActive }) => <>{p.label}{badge(p, isActive) && <><span className="size-2 rounded-full bg-signal-ink" aria-hidden /><span className="sr-only"> (new answer)</span></>}</>}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto lg:ml-2">{data?.person && <Me family={family} person={person} name={data.person.name} />}</div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 pb-28 pt-6 outline-none sm:px-6 lg:px-10 lg:pb-20 lg:pt-10">
        {data?.person && events ? children : <p role="status" className="py-16 text-ink/70">Opening your plan</p>}
      </main>

      {/* on a phone: the five places in the thumb zone */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-ink/15 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {PAGES.map((p) => (
            <li key={p.label}>
              <NavLink to={base + p.to} end className={({ isActive }) =>
                `relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs ${isActive ? 'font-semibold text-ink before:absolute before:inset-x-4 before:top-0 before:h-[3px] before:rounded-b before:bg-brass-ink' : 'text-ink/70'}`}>
                {({ isActive }) => <>
                  <span className="relative"><Icon name={p.icon} />
                    {badge(p, isActive) && <span className="absolute -right-1 -top-0.5 size-2.5 rounded-full border-2 border-white bg-signal-ink" aria-hidden />}
                  </span>
                  {p.label}{badge(p, isActive) && <span className="sr-only"> (new answer)</span>}
                </>}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

// A page's title block: one heading, one line that says what the page is for.
export function PageHead({ title, children }) {
  return (
    <div className="max-w-2xl">
      <h1 className="display text-[2.5rem] lg:text-[3.25rem]">{title}</h1>
      {children && <p className="mt-3 text-[1.0625rem] leading-relaxed text-ink/80">{children}</p>}
    </div>
  )
}
