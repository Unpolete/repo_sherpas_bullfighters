// The frame of a person's site: a header with the brand, the five places and their account; on a phone, the places
// sit in a tab bar at the bottom, in the thumb zone. The story itself is not drawn in this frame: it is a full-screen,
// phone-style experience of its own.
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom'
import { useSession, userOf, ThemeToggle } from './shared.jsx'
import { answerCount, answersSeen } from './person.js'

// Marks, not icons: each place is a small cut-paper piece in the story's own vocabulary (the house, the stack of
// cards, the steps on a line, the speech slip, the person figure from the story's cover). A piece is a face over its
// offset shadow, as on the story cards. Picked, it is ink on a brass shadow; otherwise an outline on a paper shadow.
const MARK = {
  home: ['M4 11.2 12 4.5l8 6.7v9.3H4Z M10.2 20.5v-5.2h3.6v5.2Z'],
  story: ['M8 3h11.5v15.5H8Z', 'M4.5 5.5H16v16H4.5Z'],
  goals: ['M2.5 18.6h19v1.6h-19Z', 'M4 14h4.4v4.6H4Z', 'M9.8 10.8h4.4v7.8H9.8Z', 'M15.6 7h4.4v11.6h-4.4Z'],
  coach: ['M3.5 4.5h17v11.5h-8.3L7.5 20v-4H3.5Z'],
  advisor: ['M5.5 21v-4.6a6.5 6.5 0 0 1 13 0V21Z', 'M12 3.2a3.7 3.7 0 1 1 0 7.4 3.7 3.7 0 0 1 0-7.4Z'],
  listen: ['M3 10h2.6v4H3Z M7.4 6.5H10v11H7.4Z M11.8 3.5h2.6v17h-2.6Z M16.2 8h2.6v8h-2.6Z M20.6 10.5H23v3h-2.4Z'],
  doc: ['M5.5 2.5h9l4.5 4.5v14.5H5.5Z'],
  mic: ['M9 3h6v10.5a3 3 0 0 1-6 0Z', 'M5.5 11.5h1.8a4.7 4.7 0 0 0 9.4 0h1.8a6.5 6.5 0 0 1-5.6 6.4V20h3v1.6H8.1V20h3v-2.1a6.5 6.5 0 0 1-5.6-6.4Z'],
}
export function Mark({ name, on = false, className = 'size-6', dark = false }) {
  const face = on ? (dark ? 'var(--color-brass)' : 'var(--color-ink)') : (dark ? 'var(--color-ink)' : 'var(--color-stock)')
  const edge = on ? (dark ? 'var(--color-brass)' : 'var(--color-ink)') : (dark ? 'var(--color-mist)' : 'var(--color-ink)')
  const shade = on ? (dark ? 'var(--color-shade)' : 'var(--color-brass)') : (dark ? 'var(--color-shade)' : 'var(--color-paper)')
  return (
    <svg viewBox="0 0 25 25" className={`flex-none overflow-visible ${className}`} aria-hidden>
      {MARK[name].map((d, k) => <path key={`s${k}`} d={d} fill={shade} transform="translate(1.6 1.6)" fillRule="evenodd" />)}
      {MARK[name].map((d, k) => <path key={k} d={d} fill={face} stroke={on && MARK[name].length > 1 && !dark ? 'var(--color-stock)' : edge}
        strokeWidth={on && MARK[name].length > 1 ? 1 : 1.4} strokeLinejoin="round" fillRule="evenodd" />)}
    </svg>
  )
}
export const Icon = ({ name, className }) => <Mark name={name} className={className} />

// The brand: a mountain cut from two pieces of paper, a sherpa's country, with the brass piece in front.
function Brand() {
  return (
    <svg viewBox="0 0 34 24" className="h-6 w-[34px] flex-none overflow-visible" aria-hidden>
      <path d="M3 21 14 6l11 15Z" fill="var(--color-shade)" opacity=".25" transform="translate(1.6 1.6)" />
      <path d="M3 21 14 6l11 15Z" fill="var(--color-ink)" />
      <path d="M13 21 22 9.5 31 21Z" fill="var(--color-shade)" opacity=".25" transform="translate(1.6 1.6)" />
      <path d="M13 21 22 9.5 31 21Z" fill="var(--color-brass)" />
    </svg>
  )
}

// A goal from the plan, drawn as its subject: the home, the car, the college cap, the sun of retirement.
const GOAL = {
  home: ['M2 10.5 11 3l9 7.5V20H2Z M9.2 20v-5.4h3.6V20Z'],
  car: ['M1.5 15.5v-4.2L4.6 7h11.6l3.3 4.3v4.2Z', 'M5.6 13.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8Z', 'M15.2 13.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8Z'],
  college: ['M5.5 10.5v4.4c0 1.6 2.6 2.9 5.5 2.9s5.5-1.3 5.5-2.9v-4.4l-5.5 2.6Z', 'M11 3.5 21 8.4 11 13.3 1 8.4Z'],
  retire: ['M3.5 15.5a7.5 7.5 0 0 1 15 0Z', 'M1 17h20v1.8H1Z'],
}
export function GoalPieces({ kind, dark = false }) {
  const paths = GOAL[kind] ?? ['M4 4h14v14H4Z']
  const face = kind === 'retire' ? 'var(--color-brass)' : dark ? 'var(--color-mist)' : 'var(--color-stock)'
  return <>
    {paths.map((d, k) => <path key={`s${k}`} d={d} fill={dark ? 'var(--color-shade)' : 'rgb(var(--cast-rgb) / .22)'} transform="translate(1.4 1.4)" fillRule="evenodd" />)}
    {paths.map((d, k) => <path key={k} d={d} fill={face} stroke={dark ? 'none' : 'var(--color-ink)'} strokeWidth="1.3" strokeLinejoin="round" fillRule="evenodd" />)}
  </>
}
export const GoalMark = ({ kind, className = 'size-6', dark = false }) =>
  <svg viewBox="0 0 22 22" className={`flex-none overflow-visible ${className}`} aria-hidden><GoalPieces kind={kind} dark={dark} /></svg>

// The household as the story draws it on its cover: paper figures on one ground line, each child sized by age,
// the person reading in brass. Names under the figures; the sentence beside it says the same for screen readers.
export function Household({ family, me, className = '' }) {
  const adults = family.household.split(/\s*&\s*|\s+and\s+/).filter(Boolean)
  const people = [...adults.map((name) => ({ name, s: 1 })), ...family.kids.map((k) => ({ name: k.name, s: Math.min(0.94, 0.56 + k.age * 0.024) }))]
  const slot = 50, base = 50
  return (
    <svg viewBox={`0 0 ${people.length * slot} 70`} width={people.length * slot} height="70" aria-hidden className={`flex-none overflow-visible ${className}`}>
      <rect x="0" y={base} width={people.length * slot - 4} height="2" fill="var(--color-ink)" opacity=".5" />
      {people.map((p, k) => {
        const cx = k * slot + slot / 2 - 2, bw = 11 * p.s, body = 28 * p.s, r = 7 * p.s
        const top = base - body, you = p.name === me
        const shape = `M${cx - bw} ${base} V${top + bw} A${bw} ${bw} 0 0 1 ${cx + bw} ${top + bw} V${base} Z`
        return (
          <g key={p.name}>
            <path d={shape} fill="rgb(var(--cast-rgb) / .22)" transform="translate(1.6 1.6)" />
            <circle cx={cx + 1.6} cy={top - r - 1.4} r={r} fill="rgb(var(--cast-rgb) / .22)" />
            <path d={shape} fill={you ? 'var(--color-brass)' : 'var(--color-paper)'} stroke="var(--color-ink)" strokeWidth={you ? 0 : 1} />
            <circle cx={cx} cy={top - r - 3} r={r} fill={you ? 'var(--color-brass)' : 'var(--color-paper)'} stroke="var(--color-ink)" strokeWidth={you ? 0 : 1} />
            <text x={cx} y={base + 16} textAnchor="middle" fontSize="12" fill="var(--color-ink)" fillOpacity={you ? 1 : 0.78} fontWeight={you ? 600 : 400}>{p.name}</text>
          </g>
        )
      })}
    </svg>
  )
}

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
        className="display flex size-11 items-center justify-center rounded-full bg-ink text-xl text-mist shadow-[2px_2px_0_var(--color-brass)]">{name[0]}</button>
      {open && (
        <div className="cut absolute right-0 top-13 z-30 w-64 p-3">
          <p className="text-sm text-ink/75">Signed in as</p>
          <p className="font-semibold break-all">{userOf(family, person)}</p>
          <button onClick={() => { signOut(); go('/') }} className="btn-line mt-3 w-full">Sign out</button>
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
    <div data-sky="light" className="sheet min-h-dvh text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-40 focus:rounded-sm focus:bg-stock focus:px-4 focus:py-3 focus:font-semibold">Skip to content</a>
      <header className="sheet sticky top-0 z-20 border-b border-ink/20">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6 lg:px-10">
          <Link to={base} className="flex min-h-11 min-w-0 items-center gap-2.5" aria-label="Sherpas, Your Financial Story: home">
            <Brand />
            <span className="min-w-0 leading-none">
              <span className="block text-[0.6875rem] font-semibold tracking-wide text-brass-ink">Sherpas</span>
              <span className="display block truncate text-[1.2rem] leading-tight">Your Financial Story</span>
            </span>
          </Link>
          <nav aria-label="Main" className="ml-auto hidden h-full lg:block">
            <ul className="flex h-full items-stretch gap-1">
              {PAGES.map((p) => (
                <li key={p.label} className="flex">
                  <NavLink to={base + p.to} end className={({ isActive }) =>
                    `relative flex min-h-11 items-center gap-2 px-3 text-[0.9375rem] ${isActive ? 'font-semibold text-ink after:absolute after:inset-x-3 after:-bottom-px after:h-[3px] after:bg-ink' : 'text-ink/75 hover:text-ink'}`}>
                    {({ isActive }) => <>{p.label}{badge(p, isActive) && <><span className="size-2 rounded-full bg-signal-ink" aria-hidden /><span className="sr-only"> (new answer)</span></>}</>}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-1 lg:ml-2"><ThemeToggle />{data?.person && <Me family={family} person={person} name={data.person.name} />}</div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 pb-32 pt-7 outline-none sm:px-6 lg:px-10 lg:pb-24 lg:pt-12">
        {data?.person && events ? children : <p role="status" className="py-16 text-ink/70">Opening your plan</p>}
      </main>

      {/* on a phone: the five places in the thumb zone */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-ink/20 bg-stock pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {PAGES.map((p) => (
            <li key={p.label}>
              <NavLink to={base + p.to} end className={({ isActive }) =>
                `relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs ${isActive ? 'font-semibold text-ink' : 'text-ink/75'}`}>
                {({ isActive }) => <>
                  <span className="relative"><Mark name={p.icon} on={isActive} className="size-[22px]" />
                    {badge(p, isActive) && <span className="absolute -right-1.5 -top-1 size-2.5 rounded-full border-2 border-stock bg-signal-ink" aria-hidden />}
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

// A page's title block: one heading, one line that says what the page is for. `aside` sits beside it on a desk
// (a drawing or a count), under it on a phone.
export function PageHead({ title, children, aside }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 border-b-[1.5px] border-ink pb-5">
      <div className="max-w-2xl">
        <h1 className="display text-[2.6rem] lg:text-[3.6rem]">{title}</h1>
        {children && <p className="mt-3 max-w-[52ch] text-[1.0625rem] leading-relaxed text-ink/80">{children}</p>}
      </div>
      {aside}
    </div>
  )
}
