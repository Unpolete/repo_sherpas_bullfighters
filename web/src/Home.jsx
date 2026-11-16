// A person's home: where they stand in one look, their next step in one line, and the four ways into their plan.
import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { flag, scoreNow } from './shared.jsx'
import { storyCards } from './wrapped/plan.js'
import { KeyFigures } from './KeyFigures.jsx'
import { Site, GoalPieces, Household } from './Nav.jsx'
import { usePlan, doneSteps, last, lower, namesOf, advisorThread, planGoals, goalLabel, partnerState, sendPartnerStory, whyNow, coachStarters } from './person.js'

const Arrow = ({ className = 'size-5' }) => (
  <svg viewBox="0 0 24 24" className={`flex-none ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
)

// The story as what it is: a deck of cut cards, one sliver per card, fanned; the front card shows the story's
// first picture (what you own, and the brass piece that is yours).
function Deck({ n }) {
  const k = Math.max(1, Math.min(n, 14))
  return (
    <svg viewBox={`0 0 ${60 + k * 6} 92`} height="92" width={60 + k * 6} className="flex-none overflow-visible" aria-hidden>
      {Array.from({ length: k }, (_, i) => {
        const t = k - 1 - i, x = 2 + t * 4.6, rot = t * 2.2
        return <g key={i} transform={`rotate(${rot} ${x + 20} 90)`}>
          <rect x={x + 1.6} y={8 + 1.6} width="44" height="76" fill="rgb(var(--cast-rgb) / .2)" />
          <rect x={x} y="8" width="44" height="76" fill={t === 0 ? 'var(--color-ink)' : t % 2 ? 'var(--color-paper)' : 'var(--color-stock)'} stroke="var(--color-ink)" strokeWidth={t === 0 ? 0 : 1} />
        </g>
      })}
      <rect x="12" y="40" width="10" height="36" fill="var(--color-mist)" />
      <rect x="25" y="54" width="10" height="22" fill="var(--color-brass)" />
      <rect x="25" y="46" width="10" height="7" fill="var(--color-paper)" />
    </svg>
  )
}

// The steps as stairs on a line of time that runs on to the next goal in the plan: steps done in brass.
function Stairs({ moves, did, goal }) {
  const w = 30
  return (
    <svg viewBox={`0 0 ${goal ? 196 : 120} 92`} className={`${goal ? 'w-[196px]' : 'w-[120px]'} h-[92px] flex-none overflow-visible`} aria-hidden>
      <rect x="0" y="80" width={goal ? 196 : 120} height="1.6" fill="var(--color-ink)" />
      {Array.from({ length: moves }, (_, i) => {
        const h = 18 + i * 16, x = 2 + i * (w + 2)
        return <g key={i}>
          <rect x={x + 1.6} y={80 - h + 1.6} width={w} height={h} fill="rgb(var(--cast-rgb) / .2)" />
          <rect x={x} y={80 - h} width={w} height={h} fill={i < did ? 'var(--color-brass)' : 'var(--color-stock)'} stroke="var(--color-ink)" strokeWidth={i < did ? 0 : 1} />
        </g>
      })}
      {goal && <>
        <path d={`M${2 + moves * (w + 2) + 4} 72H168`} stroke="var(--color-ink)" strokeWidth="1.4" strokeDasharray="2 4" />
        <g transform="translate(162 46) scale(1.4)"><GoalPieces kind={goal.kind} /></g>
      </>}
    </svg>
  )
}

// What the Coach is: a slip that talks back. What the advisor is: a person, with a slip that waits or has an answer.
function Talk({ who, waiting = 0 }) {
  return (
    <svg viewBox="0 0 92 64" className="h-12 w-[69px] flex-none overflow-visible sm:h-16 sm:w-[92px]" aria-hidden>
      {who === 'coach'
        ? <>
            <path d="M4 6h66v36H34l-12 12V42H4Z" fill="rgb(var(--cast-rgb) / .2)" transform="translate(1.6 1.6)" />
            <path d="M4 6h66v36H34l-12 12V42H4Z" fill="var(--color-stock)" stroke="var(--color-ink)" strokeWidth="1.2" strokeLinejoin="round" />
            <rect x="13" y="15" width="46" height="3" fill="var(--color-ink)" /><rect x="13" y="22" width="38" height="3" fill="var(--color-ink)" opacity=".55" /><rect x="13" y="29" width="42" height="3" fill="var(--color-ink)" opacity=".55" />
          </>
        : <>
            <path d="M8 62V49a12 12 0 0 1 24 0v13Z" fill="rgb(var(--cast-rgb) / .2)" transform="translate(1.6 1.6)" />
            <path d="M8 62V49a12 12 0 0 1 24 0v13Z" fill="var(--color-ink)" />
            <circle cx="21.6" cy="28.6" r="7.5" fill="rgb(var(--cast-rgb) / .2)" /><circle cx="20" cy="27" r="7.5" fill="var(--color-ink)" />
            {!waiting && <path d="M40 4h48v28H56l-9 9v-9h-7Z" fill="rgb(var(--cast-rgb) / .2)" transform="translate(1.6 1.6)" />}
            <path d="M40 4h48v28H56l-9 9v-9h-7Z" fill={waiting ? 'none' : 'var(--color-stock)'} stroke="var(--color-ink)" strokeWidth="1.2" strokeDasharray={waiting ? '3 3' : undefined} strokeLinejoin="round" />
            {waiting ? <circle cx="64" cy="18" r="3" fill="var(--color-brass-ink)" /> : <><rect x="48" y="12" width="32" height="3" fill="var(--color-ink)" /><rect x="48" y="19" width="24" height="3" fill="var(--color-ink)" opacity=".55" /></>}
          </>}
    </svg>
  )
}

// One way in: a cut piece with its own drawing, a heading that names the place, a line that says what is there now.
// On a phone the piece is a row, the drawing small beside the words, so the four ways fit in about a screen.
function Way({ to, art, title, children, className = '' }) {
  return (
    <li className={`flex ${className}`}>
      <Link to={to} className="cut lift group flex w-full items-center gap-4 p-4 sm:flex-col sm:items-stretch sm:gap-0 sm:p-5 lg:p-6">
        <span className="flex h-14 w-24 flex-none items-end justify-center sm:h-[96px] sm:w-auto sm:justify-start [&_svg]:h-full [&_svg]:w-auto">{art}</span>
        <span className="min-w-0 flex-1 sm:flex sm:flex-col">
          <span className="display flex items-center justify-between gap-3 text-[1.35rem] leading-tight sm:mt-4 sm:border-t sm:border-ink/15 sm:pt-3 sm:text-[1.7rem]">{title}<Arrow className="size-5" /></span>
          <span className="mt-1 block flex-1 text-[0.9375rem] leading-snug text-ink/80 sm:mt-1.5 sm:leading-relaxed">{children}</span>
        </span>
      </Link>
    </li>
  )
}

// A couple's plan: where the partner is, in one line, with the way to send them their story. The same reading as
// "Together" on the goals page.
function PartnerLine({ family, person, partner, events, base }) {
  const state = partnerState(events, person, partner)
  const [sent, setSent] = useState(state.sent)
  const [error, setError] = useState(false)
  const send = async () => { const ok = await sendPartnerStory(family, person, partner); setError(!ok); if (ok) setSent(true) }
  return (
    <div className="mt-4 text-[0.9375rem] leading-snug">
      <p className="flex flex-wrap items-center gap-x-2">
        {state.worry
          ? <><span>{partner} has been through the story.</span><Link to={`${base}/goals#together`} className="inline-flex min-h-11 items-center font-semibold underline decoration-ink/40 underline-offset-4">See it together</Link></>
          : <><span>{partner} hasn't been through the story yet<span aria-hidden> ·</span></span>
              {sent
                ? <span role="status" className="inline-flex min-h-11 items-center font-semibold">Sent to {partner}'s phone</span>
                : <button onClick={send} className="inline-flex min-h-11 items-center font-semibold underline decoration-ink/40 underline-offset-4">Send {partner} the story</button>}</>}
      </p>
      {error && <p role="alert" className="text-sm font-semibold text-signal-ink">The message could not be sent. Try again in a minute.</p>}
    </div>
  )
}

export default function Home() {
  const { family, person, data, events } = usePlan()
  const [params] = useSearchParams()
  const introKey = `yfs.hubIntro.${family}.${person}`
  const [intro, setIntro] = useState(() => !flag.get(introKey))
  useEffect(() => { flag.set(introKey) }, [introKey])
  const base = `/f/${family}/${person}`
  // older links asked the home page for the chat about one card: that chat now has its own page
  if (params.get('about')) return <Navigate replace to={`${base}/coach?about=${encodeURIComponent(params.get('about'))}`} />
  if (!data?.person || !events) return <Site data={data} events={events} />

  const f = data.family
  const moves = f.moves
  const done = doneSteps(events, person)
  const current = moves.find((m) => !done.has(m.title))
  const did = moves.filter((m) => done.has(m.title)).length
  const score = scoreNow(f, done)
  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const said = last(events, person, 'worry')
  const names = namesOf(f)
  const cards = storyCards(data.person.cards).length
  const { ahead: goalsAhead } = planGoals(data)
  const ahead = goalsAhead[0]
  const years = data.person.cards.find((c) => c.type === 'years')
  const why = whyNow(data, current, said)
  const starter = coachStarters(data, events, person, done)[0]
  const partner = data.partners?.[0]
  const thread = advisorThread(events, person)
  const waiting = thread.filter((t) => !t.answer).length
  const latest = thread.at(-1)
  const quote = (t) => (t.length > 70 ? `${t.slice(0, 68).replace(/\s+\S*$/, '')}…` : t)

  return (
    <Site data={data} events={events}>
      <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        {/* who and where they stand, and the one thing to do next */}
        <section aria-labelledby="hello">
          <Household family={f} me={data.person.name} />
          <p className="mt-3 text-[0.9375rem] text-ink/75">The plan for {f.household}{f.kids.length > 0 && <>, with {f.kids.map((k) => k.name).join(' and ')}</>} · {f.city}</p>
          <h1 id="hello" className="display mt-4 text-[2.75rem] lg:text-[4rem]">{hello}, {data.person.name}</h1>
          {/* where they stand, in the plan's own words: its score and band, and what its projection says */}
          <p className="mt-3 max-w-[56ch] text-[1.0625rem] leading-relaxed text-ink/85">
            {score > f.score ? <>Health score {score} of 100, up from {f.score}.</> : <>Health score {f.score} of 100, which your plan calls {f.band}.</>}
            {years?.said && <> {years.said}</>}
          </p>
          {intro && (
            <p role="status" className="cut mt-5 flex items-center justify-between gap-3 border-l-[3px] border-l-brass py-1 pl-4 text-[0.9375rem] leading-snug">
              This is your home. Your story, goals, Coach and advisor are one tap away.
              <button onClick={() => setIntro(false)} aria-label="Dismiss" className="flex size-11 flex-none items-center justify-center text-ink/70">
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </p>
          )}
          {/* the one thing to do: an ink piece, the only one on the page */}
          <Link to={`${base}/goals${current ? '#next' : ''}`} className="cut-ink lift mt-7 flex min-h-14 items-center justify-between gap-5 px-5 py-5 text-left lg:px-7 lg:py-6">
            <span className="min-w-0">
              <span className="flex items-center gap-3 text-sm text-mist/80">
                <span className="flex gap-1" aria-hidden>{moves.map((m) => <span key={m.title} className={`block size-2.5 ${done.has(m.title) ? 'bg-brass' : 'border border-mist/70'}`} />)}</span>
                {current ? `Your next step · ${did} of ${moves.length} done` : `All ${moves.length} steps done`}
              </span>
              <span className="display mt-2 block text-[1.6rem] leading-tight lg:text-[2rem]">{current ? current.plain ?? current.title : 'See what your steps changed'}</span>
              {/* why this one comes now, from the story's step card or what the step does */}
              {why && <span className="mt-2 block text-[0.9375rem] leading-snug text-mist/85">{why}</span>}
            </span>
            <span className="flex size-11 flex-none items-center justify-center rounded-full bg-brass text-ink"><Arrow /></span>
          </Link>
          {partner && <PartnerLine family={family} person={person} partner={partner} events={events} base={base} />}
        </section>

        {/* the figures from their plan; on a wide screen, beside everything else */}
        <section aria-labelledby="figures" className="cut p-5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start lg:p-7">
          <h2 id="figures" className="display text-[1.75rem]">Your plan in figures</h2>
          <p className="mt-1 text-sm text-ink/75">From your plan, as your advisor built it</p>
          <KeyFigures data={data} score={score} />
        </section>

        <nav aria-labelledby="ways" className="lg:col-start-1 lg:row-start-2">
          <h2 id="ways" className="display text-[1.75rem]">Where to go from here</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2">
            <Way to={`${base}/story`} art={<Deck n={cards} />} title={said ? 'Watch your story again' : 'Watch your story'}>
              Your plan as {cards} short cards.
              {said && said.id !== 'other' && <> You told it what worries you most: “{lower(said.label, names)}”.</>}
            </Way>
            <Way to={`${base}/goals`} art={<Stairs moves={moves.length} did={did} goal={ahead} />} title="Your goals">
              {did} of {moves.length} steps done.
              {ahead && <> Coming up: {lower(goalLabel(ahead, data.person.name).label, names)}, {ahead.year}.</>}
            </Way>
          </ul>
          {/* two ways to ask, on one strip: the Coach answers at once, the advisor decides with you */}
          <ul className="cut mt-4 grid divide-y divide-ink/15 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <li className="flex"><Link to={`${base}/coach`} className="group flex w-full items-start gap-4 p-5 hover:bg-ink/[0.03] sm:flex-col sm:gap-3 lg:p-6">
              <Talk who="coach" />
              <span className="min-w-0 flex-1">
                <span className="display flex items-center justify-between gap-2 text-[1.5rem] leading-tight">Talk to your Coach<Arrow className="size-5" /></span>
                <span className="mt-1.5 block text-[0.9375rem] leading-relaxed text-ink/80">{starter ? <>Ask it: “{starter}”</> : 'It explains your plan in plain words.'}</span>
              </span>
            </Link></li>
            <li className="flex"><Link to={`${base}/advisor`} className="group flex w-full items-start gap-4 p-5 hover:bg-ink/[0.03] sm:flex-col sm:gap-3 lg:p-6">
              <Talk who="advisor" waiting={waiting} />
              <span className="min-w-0 flex-1">
                <span className="display flex items-center justify-between gap-2 text-[1.5rem] leading-tight">Ask your advisor<Arrow className="size-5" /></span>
                <span className="mt-1.5 block text-[0.9375rem] leading-relaxed text-ink/80">
                  {!latest ? 'No questions yet. For a decision about your plan, or to book a call.'
                    : latest.answer ? <>Answered: “{quote(latest.answer)}”</>
                    : <>Waiting for an answer to “{quote(latest.q)}”{waiting > 1 && ` and ${waiting - 1} more`}</>}
                </span>
              </span>
            </Link></li>
          </ul>
        </nav>
      </div>
    </Site>
  )
}
