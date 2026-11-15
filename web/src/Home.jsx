// A person's home: where they stand in one look, their next step in one line, and the four ways into their plan.
import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { flag, scoreNow } from './shared.jsx'
import { storyCards } from './wrapped/plan.js'
import { KeyFigures } from './KeyFigures.jsx'
import { Site, Icon } from './Nav.jsx'
import { usePlan, doneSteps, last, lower, advisorThread } from './person.js'

const Arrow = ({ className = 'size-5' }) => (
  <svg viewBox="0 0 24 24" className={`flex-none ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
)

// One way in: a heading that names the place, a line that says what is there for this person now.
function Tile({ to, icon, title, children, dark = false }) {
  return (
    <li className="flex">
      <Link to={to} className={`group flex w-full flex-col rounded-lg border p-5 ${dark ? 'border-ink bg-ink text-mist' : 'border-ink/15 bg-white hover:border-ink/40'}`}>
        <span className={dark ? 'text-brass' : 'text-brass-ink'}><Icon name={icon} className="size-7" /></span>
        <span className="display mt-4 text-[1.6rem]">{title}</span>
        <span className={`mt-2 flex-1 text-[0.9375rem] leading-relaxed ${dark ? 'text-mist/85' : 'text-ink/80'}`}>{children}</span>
        <span className={`mt-4 flex min-h-6 items-center justify-end ${dark ? 'text-brass' : 'text-ink'}`}><Arrow className="size-5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" /></span>
      </Link>
    </li>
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
  const cards = storyCards(data.person.cards).length
  const goals = data.person.cards.find((c) => c.type === 'goals')
  const year = new Date().getFullYear()
  const ahead = (goals?.items ?? []).filter((g) => g.year > year).sort((a, b) => a.year - b.year)[0]
  const thread = advisorThread(events, person)
  const waiting = thread.filter((t) => !t.answer).length, answered = thread.length - waiting

  return (
    <Site data={data} events={events}>
      <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        {/* who and where they stand, and the one thing to do next */}
        <section aria-labelledby="hello">
          <p className="text-sm text-ink/75">The plan for {f.household}{f.kids.length > 0 && <>, with {f.kids.map((k) => k.name).join(' and ')}</>} · {f.city}</p>
          <h1 id="hello" className="display mt-3 text-[2.6rem] lg:text-[3.5rem]">{hello}, {data.person.name}</h1>
          {intro && (
            <p role="status" className="mt-4 flex items-center justify-between gap-3 border-l-2 border-brass bg-white py-1 pl-3 text-[0.9375rem]">
              This is your home. Your story, goals, Coach and advisor are one tap away.
              <button onClick={() => setIntro(false)} aria-label="Dismiss" className="flex size-11 flex-none items-center justify-center text-ink/70">
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </p>
          )}
          <Link to={`${base}/goals${current ? '#next' : ''}`} className="mt-6 flex min-h-14 items-center justify-between gap-4 rounded-md border-l-[3px] border-brass bg-white px-4 py-3 text-left shadow-[0_1px_0_rgb(16_42_44/0.08)]">
            <span className="min-w-0">
              <span className="block text-sm text-ink/75">{current ? `Your next step · ${did} of ${moves.length} done` : `All ${moves.length} steps done`}</span>
              <span className="mt-0.5 block font-semibold leading-snug">{current ? current.plain ?? current.title : 'See what your steps changed'}</span>
            </span>
            <Arrow />
          </Link>
        </section>

        {/* the figures from their plan; on a wide screen, beside everything else */}
        <section aria-labelledby="figures" className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start lg:rounded-lg lg:border lg:border-ink/15 lg:bg-white lg:p-6">
          <h2 id="figures" className="display text-[1.75rem]">Your plan in figures</h2>
          <p className="mt-1 text-sm text-ink/75">From your plan, as your advisor built it</p>
          <KeyFigures data={data} score={score} />
        </section>

        <nav aria-labelledby="ways" className="lg:col-start-1 lg:row-start-2">
          <h2 id="ways" className="display text-[1.75rem]">Where to go from here</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            <Tile to={`${base}/story`} icon="story" title={said ? 'Watch your story again' : 'Watch your story'} dark>
              Your plan as {cards} short cards, about 2 minutes.
              {said && said.id !== 'other' && <> You told it what worries you most: “{lower(said.label)}”.</>}
            </Tile>
            <Tile to={`${base}/goals`} icon="goals" title="Your goals">
              {did} of {moves.length} steps done.
              {ahead && <> Next in your plan: {lower(ahead.label)}, {ahead.year}.</>}
            </Tile>
            <Tile to={`${base}/coach`} icon="coach" title="Talk to your Coach">
              An AI that explains your plan in plain words, in writing or out loud. It does not make decisions.
            </Tile>
            <Tile to={`${base}/advisor`} icon="advisor" title="Ask your advisor">
              {thread.length === 0 ? 'A person at Sherpas who knows your plan. Decisions are theirs to make with you.'
                : <>{answered > 0 && `${answered} ${answered === 1 ? 'answer' : 'answers'}`}{answered > 0 && waiting > 0 && ' · '}{waiting > 0 && `${waiting} waiting for an answer`}</>}
            </Tile>
          </ul>
        </nav>
      </div>
    </Site>
  )
}
