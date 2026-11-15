import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence, MotionConfig } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.div>, which this lint setup does not see
import { useApi, logEvent, ScoreRise, Scale, Ring, Check, useSession, flag, scoreNow, userOf } from './shared.jsx'
import { usd, minus, compact, Spark, ROLE } from './charts.jsx'
import { tellFrame } from './Presentation.jsx'

const last = (events, who, type) => events.filter((e) => e.person === who && e.type === type).at(-1)?.payload
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1)

const gainText = (m) => m.score_after > m.score_before
  ? `Takes your health score from ${m.score_before} to ${m.score_after}.`
  : 'Protection: your plan counts it together with your other steps.'

// Questions to start from, so nobody faces an empty chat. The first depends on the card they came from.
const STARTERS = {
  how: 'What is holding my score down?',
  tension: 'What happens if I pick the other path?',
  step: 'How do I actually do this step?',
  gain: 'Why does my score change with this step?',
}
const COMMON = ['What should I do first, and why?', 'What happens if I do nothing this year?']

// The Coach chat. It explains the plan; anything that is a decision goes to the advisor.
function Chat({ family, person, events }) {
  const [params] = useSearchParams()
  const about = params.get('about') || undefined
  const [log, setLog] = useState(() => events
    .filter((e) => e.person === person && (e.type === 'chat_user' || e.type === 'chat_coach'))
    .map((e) => ({ me: e.type === 'chat_user', text: e.payload?.label, advisor: e.payload?.advisor })))
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [sent, setSent] = useState([])
  const box = useRef(null)
  useEffect(() => { if (about) box.current?.scrollIntoView() }, [about])

  const ask = async (message) => {
    if (!message.trim() || busy) return
    setBusy(true); setError(null); setText('')
    setLog((l) => [...l, { me: true, text: message }])
    try {
      const r = await fetch('/api/coach', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ family, person, about, message }) })
      if (!r.ok) throw new Error(r.status)
      const out = await r.json()
      setLog((l) => [...l, { me: false, text: out.reply, advisor: out.advisor, question: message }])
    } catch {
      setLog((l) => l.slice(0, -1)); setText(message)
      setError('Your Coach did not answer. Your question is still here: send it again in a moment.')
    }
    setBusy(false)
  }
  const toAdvisor = (question) => {
    logEvent(family, person, 'advisor_request', { label: question })
    setSent((s) => [...s, question])
  }
  const starters = [STARTERS[about], ...COMMON].filter(Boolean)

  return (
    <section ref={box} className="mt-12 scroll-mt-6 border-t border-ink pt-5" aria-label="Ask about your plan">
      <h2 className="display text-[1.75rem]">Ask about your plan</h2>
      <p className="mt-2 leading-relaxed text-ink/80">Your Coach explains your plan in plain words. Decisions stay with you and your advisor.</p>

      <ul className="mt-6 space-y-3" aria-live="polite">
        {log.map((m, k) => (
          <li key={k} className={m.me
            ? 'ml-12 rounded-xl rounded-br-sm bg-ink px-4 py-3 leading-relaxed text-mist'
            : 'mr-6 rounded-xl rounded-bl-sm border border-ink/15 bg-white px-4 py-3 leading-relaxed'}>
            <p>{m.text}</p>
            {m.advisor && m.question && (sent.includes(m.question)
              ? <p className="mt-3 border-t border-ink/15 pt-3 text-sm font-semibold">Sent to your advisor</p>
              : <button onClick={() => toAdvisor(m.question)} className="mt-3 min-h-11 rounded-md border border-ink/40 px-4 text-sm font-semibold">Send this question to my advisor</button>)}
          </li>
        ))}
        {busy && <li className="mr-6 rounded-xl rounded-bl-sm border border-ink/15 bg-white px-4 py-3 text-ink/70">Reading your plan</li>}
      </ul>

      {log.length === 0 && <ul className="mt-2 border-t border-ink/15">
        {starters.map((q) => <li key={q} className="border-b border-ink/15"><button onClick={() => ask(q)} className="min-h-12 w-full py-3 text-left">{q}</button></li>)}
      </ul>}

      {error && <p role="alert" className="mt-3 font-semibold text-signal-ink">{error}</p>}
      <form onSubmit={(e) => { e.preventDefault(); ask(text) }} className="mt-5 flex gap-2">
        <label className="sr-only" htmlFor="coach-q">Your question</label>
        <input id="coach-q" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Ask about your plan"
          className="min-h-12 min-w-0 flex-1 rounded-md border border-ink/30 bg-white px-4 placeholder:text-ink/60" />
        <button disabled={busy || !text.trim()} className="min-h-12 rounded-md bg-ink px-5 font-semibold text-mist disabled:opacity-40">Send</button>
      </form>
    </section>
  )
}

// The figures that matter, read only from their story: what's theirs, the year's balance, the score, the cash cushion,
// and the plan's projection of their savings as a sparkline. A calm statement under hairlines, not a wall of tiles.
// Today's figures are exact, as on the story cards; the projection is compact, as on the years card.
function Fig({ label, note, value, tone = '', children, className = '' }) {
  return (
    <div className={`min-w-0 border-b border-ink/15 py-3 ${className}`}>
      <dt className="text-sm text-ink/75">{label}</dt>
      <dd className={`display mt-1 text-[1.75rem] leading-none ${tone}`}>{value}</dd>
      {note && <dd className="mt-1 text-[0.8125rem] text-ink/70">{note}</dd>}
      {children && <dd className="mt-2">{children}</dd>}
    </div>
  )
}
export function KeyFigures({ data, score, advisor = false }) {
  const card = (t) => data.person.cards.find((c) => c.type === t)
  const worth = card('worth'), money = card('money'), goals = card('goals'), years = card('years')
  const short = money && money.left < 0
  const months = goals?.cushion_months, target = goals?.cushion_target
  // "Low" only against the plan's own recommended range, never on our own threshold alone
  const low = months != null && target && months < 3
  const runs = years?.runs_out_year
  const series = years && (runs ? years.series.filter((d) => d.year <= runs) : years.series)
  // the point labelled on the sparkline: their retirement, as on the years card (the peak can read like a promise)
  const retires = (years?.milestones ?? []).filter((m) => m.label.endsWith(' retires')).sort((a, b) => a.year - b.year)
  const retYear = (retires.find((m) => m.label === `${data.person.name} retires`) ?? retires[0])?.year
  const ret = series?.findIndex((d) => d.year === retYear)
  // once a done step moves the score, every other figure here is still the plan's figure from before the steps
  const moved = score > data.family.score
  const C = ROLE.light
  const scoreCell = { label: 'Health score', value: <>{score} <span className="text-base text-ink/70">of 100</span></>,
    // once a done step moves it, show where it started; the plan scores steps one by one, so "at least"
    note: moved ? `Was ${data.family.score}. At least ${score} with ${advisor ? 'the' : 'your'} steps done, as the plan scores them` : undefined,
    children: <Scale value={score} from={moved ? data.family.score : undefined} /> }
  // each figure as the props of one Fig, so the grid can draw the hairline between columns on the cell itself
  const cells = [
    moved && { key: 'score', ...scoreCell },
    worth && { key: 'worth', label: "What's yours", value: usd(worth.net_worth), note: `Today: own ${usd(worth.assets)}, owe ${usd(worth.debts)}`,
      // what they own, as one thin bar: the owed part, then what's yours
      children: worth.net_worth > 0 && worth.debts > 0 && <div className="flex h-2 gap-[2px]" aria-hidden>
        <span className="rounded-l-full" style={{ width: `${(worth.debts / worth.assets) * 100}%`, background: C.neutral }} />
        <span className="flex-1 rounded-r-full" style={{ background: C.yours }} />
      </div> },
    money && { key: 'money', label: short ? 'Short each year' : 'Left over each year', value: short ? minus(-money.left) : usd(money.left),
      tone: short ? 'text-signal-ink' : '', note: short ? 'More goes out than comes in' : 'After bills, saving and debts' },
    !moved && { key: 'score', ...scoreCell },
    months != null && { key: 'cushion', label: low ? <>Cash cushion · <span className="font-semibold text-signal-ink">Low</span></> : 'Cash cushion',
      value: `${months} ${months === 1 ? 'month' : 'months'}`, tone: low ? 'text-signal-ink' : '',
      note: low ? `Of essential spending. Your plan recommends ${target[0]} to ${target[1]} months` : 'Of essential spending, in cash' },
  ].filter(Boolean)
  // the score first and full width when it has moved, then the plan's own figures under a caption that says so
  const [lead, ...rest] = moved ? cells : [null, ...cells]
  const { key: _key, ...first } = lead ?? {} // the key is not a prop
  return (
    <section aria-label="Your key figures" className="mt-5">
      {lead && <dl className="border-t border-ink/15"><Fig {...first} /></dl>}
      {moved && <p className="pt-3 text-sm font-semibold text-ink/75">{advisor ? 'The plan before the steps' : 'Your plan before your steps'}</p>}
      <dl className={`grid grid-cols-2 ${moved ? '' : 'border-t border-ink/15'}`}>
        {rest.map(({ key, ...c }, k) => <Fig key={key} {...c} className={k % 2 ? 'border-l border-ink/15 pl-4' : 'pr-4'} />)}
      </dl>
      {series && (
        <div className="border-b border-ink/15 py-3">
          <p className="text-sm text-ink/75">Savings and investments, projected (future dollars)</p>
          <div className="mt-2 flex items-center justify-between gap-3 text-[0.9375rem] tabular-nums">
            <span className="flex-none">Today {compact(series[0].invested)}</span>
            <Spark values={series.map((d) => d.invested)} w={84} h={32} color={C.yours} end={runs ? C.short : C.yours} mark={ret >= 0 ? ret : undefined} />
            {runs
              ? <span className="flex-none font-semibold text-signal-ink">Runs out {runs}</span>
              : <span className="flex-none">{series.at(-1).year}: {compact(series.at(-1).invested)}</span>}
          </div>
          {ret >= 0 && <p className="mt-1 text-center text-sm tabular-nums text-ink/75">{compact(series[ret].invested)} at retirement, {series[ret].year}</p>}
        </div>
      )}
    </section>
  )
}

// The initial in the header, with who is signed in and the way out.
function Me({ family, person, name }) {
  const [open, setOpen] = useState(false)
  const { signOut } = useSession()
  const go = useNavigate()
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Account: ${name}`}
        className="display flex size-11 items-center justify-center rounded-full bg-ink text-xl text-mist">{name[0]}</button>
      {open && (
        <div className="absolute right-0 top-13 z-20 w-60 rounded-md border border-ink/15 bg-white p-3 shadow-sm">
          <p className="text-sm text-ink/75">Signed in as</p>
          <p className="font-semibold">{userOf(family, person)}</p>
          <button onClick={() => { signOut(); go('/') }} className="mt-3 min-h-11 w-full rounded-md border border-ink/40 font-semibold">Sign out</button>
        </div>
      )}
    </div>
  )
}

// What the partner has done, read only from what they did in the app, and whether the two of them agree.
function Together({ family, person, partner, events, moves, done }) {
  const pid = partner.toLowerCase()
  const asked = events.some((e) => e.person === pid && e.type === 'nudge_sent' && e.payload?.kind === 'partner' && e.payload?.from === person)
  const [sent, setSent] = useState(asked)
  const [error, setError] = useState(false)
  const theirWorry = last(events, pid, 'worry')
  const theirs = theirWorry && (theirWorry.id === 'other' ? 'Did not pick a listed worry' : theirWorry.label), mine = last(events, person, 'choice'), choice = last(events, pid, 'choice')
  const by = moves.filter((m) => done.has(m.title)).map((m) => {
    const who = events.filter((e) => e.type === 'step_done' && e.payload?.label === m.title).at(-1)?.person
    return { m, who: who === pid ? partner : 'You' }
  })
  const ask = async () => {
    const r = await fetch('/api/nudge', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ family, person: pid, kind: 'partner', from: person }) }).catch(() => null)
    setError(!r?.ok); if (r?.ok) setSent(true)
  }
  return (
    <section aria-labelledby="together" className="mt-12 border-t border-ink pt-5">
      <h2 id="together" className="display text-[1.75rem]">Together with {partner}</h2>
      {theirs
        ? <dl className="mt-3 divide-y divide-ink/15 border-y border-ink/15 text-[0.9375rem]">
            <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5"><dt className="text-ink/70">Worries most about</dt><dd className="first-letter:uppercase">{theirs}</dd></div>
            <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5"><dt className="text-ink/70">Would fund first</dt><dd className="first-letter:uppercase">{choice?.label ?? 'Not chosen yet'}</dd></div>
          </dl>
        : <p className="mt-2 leading-relaxed text-ink/80">{partner} hasn't opened the story yet.</p>}
      {mine && choice && (mine.id === choice.id
        ? <p className="mt-4 border-l-2 border-brass pl-3 font-semibold">You agree on what comes first.</p>
        : <p className="mt-4 border-l-2 border-signal-ink pl-3 leading-relaxed"><span className="font-semibold">You see it differently. </span>You would fund “{lower(mine.label)}” first, {partner} “{lower(choice.label)}”. A good topic for your advisor.</p>)}
      {by.length > 0 && <ul className="mt-4 space-y-1.5 text-[0.9375rem]">
        {by.map(({ m, who }) => <li key={m.title} className="flex items-baseline gap-2"><Check ring={false} className="size-4 flex-none translate-y-0.5 text-brass-ink" /><span><span className="font-semibold">{who}</span> did: {lower(m.plain ?? m.title)}</span></li>)}
      </ul>}
      {!theirs && (sent
        ? <p role="status" className="mt-4 flex min-h-12 items-center gap-2 font-semibold"><Check ring={false} className="size-5 text-brass-ink" />Sent to {partner}'s phone</p>
        : <button onClick={ask} className="mt-4 min-h-12 w-full rounded-md border border-ink/40 font-semibold">Ask {partner}</button>)}
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-signal-ink">The message could not be sent. Try again in a minute.</p>}
    </section>
  )
}

// The person's home: their next step, their partner, their story, the Coach, every step and their advisor, on one page.
export default function Coach() {
  const { family, person } = useParams()
  const data = useApi(`/api/story/${family}/${person}`)
  const events = useApi(`/api/events/${family}`)
  const [justDone, setJustDone] = useState([])
  const [cheer, setCheer] = useState(null)
  const [told, setTold] = useState(null) // the partner's name once they've been told about the step
  const [remind, setRemind] = useState(null) // "December 2026" once a reminder is set
  const [askedAdvisor, setAskedAdvisor] = useState(null) // the step the advisor was asked about
  const [undone, setUndone] = useState([]) // steps this person took back with Undo since the page loaded
  const [askedGeneral, setAskedGeneral] = useState(false)
  // a one-time line on the first visit; scrolling away or the close button dismisses it
  const introKey = `yfs.hubIntro.${family}.${person}`, listenKey = `yfs.listenSeen.${family}.${person}`
  const [intro, setIntro] = useState(() => !flag.get(introKey))
  useEffect(() => {
    flag.set(introKey)
    const off = () => { if (window.scrollY > 200) setIntro(false) }
    window.addEventListener('scroll', off, { passive: true })
    return () => window.removeEventListener('scroll', off)
  }, [introKey])
  useEffect(() => { if (data?.person) tellFrame({ name: data.person.name, where: 'Home' }) }, [data])
  if (!data || !events) return null
  const moves = data.family.moves
  // steps belong to the family: either partner can mark one done
  const done = new Set([...events.filter((e) => e.type === 'step_done' && !(e.person === person && undone.includes(e.payload?.label))).map((e) => e.payload?.label), ...justDone])
  const current = moves.find((m) => !done.has(m.title))
  const left = moves.filter((m) => !done.has(m.title)).length
  const did = moves.length - left
  const partner = data.partners?.[0] // a couple's other adult, by first name
  // the reminder already asked for, if any, so a returning person sees it instead of the button
  const asked = remind ?? events.filter((e) => e.person === person && e.type === 'remind_me').at(-1)?.payload?.label
  const markDone = async (m) => {
    await logEvent(family, person, 'step_done', { label: m.title }) // logged first: telling the partner names this step
    setJustDone((d) => [...d, m.title])
    setUndone((u) => u.filter((t) => t !== m.title))
    setTold(null)
    setCheer(m)
  }
  const post = (path, body) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ family, ...body }) })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null)
  const tell = async () => { if (await post('/api/nudge', { person: partner.toLowerCase(), kind: 'partner_done', from: person })) setTold(partner) }
  const later = async () => { const r = await post('/api/remind', { person }); if (r) setRemind(r.when) }
  const askGeneral = async () => { if (await post('/api/event', { person, type: 'advisor_request', payload: { label: 'I would like to talk about my plan' } })) setAskedGeneral(true) }
  const askAdvisor = async (m) => { if (await post('/api/event', { person, type: 'advisor_request', payload: { label: `Help me with: ${(m.plain ?? m.title).toLowerCase()}` } })) setAskedAdvisor(m.title) }
  // the celebration's Undo: removes the "done" just logged and closes the celebration
  const undo = async (m) => {
    if (!(await post('/api/undo', { person, label: m.title }))) return
    setJustDone((d) => d.filter((t) => t !== m.title))
    setUndone((u) => [...u, m.title])
    setCheer(null)
  }

  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const score = scoreNow(data.family, done)
  const said = last(events, person, 'worry')
  const worry = said?.label
  // "Something else" is not a worry to quote back
  const unlisted = said?.id === 'other'
  // the first screen's link to the step module: scroll there and move focus to its heading
  const toNext = () => {
    const h = document.getElementById('next')
    h?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    h?.focus({ preventScroll: true })
  }

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative mx-auto min-h-dvh max-w-md bg-mist px-6 pb-12 pt-5 text-ink">
        <header>
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm font-semibold">Sherpas · Your plan</p>
            <Me family={family} person={person} name={data.person.name} />
          </div>
          <h1 className="display mt-6 text-[2.6rem]">{hello}, {data.person.name}</h1>
          <button onClick={toNext} className="mt-3 flex min-h-11 w-full items-center justify-between gap-3 rounded-md border-l-2 border-brass bg-white px-3 text-left text-[0.9375rem]">
            {current ? <span><span className="font-semibold">Next: </span>{current.plain ?? current.title}</span> : <span className="font-semibold">All steps done: see what changed</span>}
            <svg viewBox="0 0 24 24" className="size-4 flex-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 5v14M6 13l6 6 6-6" /></svg>
          </button>
          <KeyFigures data={data} score={score} />
          {intro && (
            <p role="status" className="mt-4 flex items-center justify-between gap-3 border-l-2 border-brass bg-white py-1 pl-3 text-[0.9375rem]">
              This is your home. Everything about your plan lives here.
              <button onClick={() => setIntro(false)} aria-label="Dismiss" className="flex size-11 flex-none items-center justify-center text-ink/70">
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </p>
          )}
        </header>

        <section aria-labelledby="next" className="mt-10 border-t border-ink pt-5">
          <div className="flex items-start justify-between gap-5">
            <div>
              <h2 id="next" tabIndex={-1} className="display scroll-mt-4 text-[2rem]">{current ? 'Your next step' : `All ${moves.length} done`}</h2>
              {/* the ring already counts the steps: this line says what to do with them */}
              <p className="mt-2 leading-relaxed text-ink/80">
                {!current ? 'Every step in your plan is done. Here is what changed.'
                  : did === 0 ? `One at a time, ${data.person.name}. This is the one your plan puts first.` : `One at a time, ${data.person.name}. This is your plan's next step.`}
              </p>
            </div>
            <Ring value={did} max={moves.length} size={64}>
              <span className="text-center text-xs leading-tight"><span className="display block text-xl tabular-nums">{did}/{moves.length}</span>done</span>
            </Ring>
          </div>

          {!current && (
            // the end of the steps is a recap and a reason to talk to the advisor, not a dead end
            <div className="mt-6 border-l-2 border-brass pl-5">
              <ul className="space-y-3 text-[0.9375rem] leading-snug">
                {score > data.family.score && <li><span className="font-semibold tabular-nums">{data.family.score} to at least {score}</span> on your plan's health score</li>}
                {moves.map((m) => m.impact && <li key={m.title}><span className="font-semibold tabular-nums">{m.impact.amount}</span> {m.impact.text}</li>)}
              </ul>
              {askedGeneral
                ? <p role="status" className="mt-5 flex min-h-12 items-center gap-2 font-semibold"><Check ring={false} className="size-5 flex-none text-brass-ink" />Your advisor will see it</p>
                : <button onClick={askGeneral} className="mt-5 min-h-12 w-full rounded-md bg-ink px-3 font-semibold text-mist">Ask my advisor what comes next</button>}
            </div>
          )}

          {current && (
            <div className="mt-6 border-l-2 border-brass pl-5">
              <h3 className="display text-[1.9rem]">{current.plain ?? current.title}</h3>
              <p className="mt-3 leading-relaxed text-ink/80">In your plan's words: {current.action.replace(/\.$/, '')}.</p>
              {current.how && <p className="mt-3 text-[0.9375rem] leading-relaxed"><span className="font-semibold">How: </span>{current.how}</p>}
              {current.impact && <p className="mt-4 text-[0.9375rem]"><span className="font-semibold tabular-nums">{current.impact.amount}</span> {current.impact.text}.</p>}
              {did === 0
                ? <>
                    <p className="mt-4 text-[0.9375rem] font-semibold">{gainText(current)}</p>
                    {current.score_after > current.score_before && <Scale value={current.score_after} from={current.score_before} className="mt-3" />}
                  </>
                : <p className="mt-4 text-[0.9375rem] font-semibold">Your plan counts it together with the step{did > 1 ? 's' : ''} you've done.</p>}
              <button onClick={() => markDone(current)} className="mt-6 min-h-12 w-full rounded-md bg-ink font-semibold text-mist">{current.decide ? "Yes, I've agreed it with my advisor" : "Yes, it's done"}</button>
              {asked
                ? <p role="status" className="mt-3 text-[0.9375rem] text-ink/80">We'll remind you in {asked}.</p>
                : <button onClick={later} className="mt-3 min-h-12 w-full rounded-md border border-ink/40 font-semibold">Not yet: remind me next month</button>}
              {askedAdvisor === current.title
                ? <p role="status" className="mt-3 text-[0.9375rem] text-ink/80">Your advisor will see your question.</p>
                : <button onClick={() => askAdvisor(current)} className="mt-3 min-h-12 w-full rounded-md border border-ink/40 font-semibold">Ask my advisor about it</button>}
            </div>
          )}
        </section>


        <section aria-labelledby="story" className="mt-12 border-t border-ink pt-5">
          <h2 id="story" className="display text-[1.75rem]">Your story</h2>
          <p className="mt-2 leading-relaxed text-ink/80">{unlisted ? <>You didn't pick a listed worry. Tell your Coach what's on your mind, below.</>
            : worry ? <>You told it what worries you most: “{lower(worry)}”.</> : 'You have not answered its question yet.'}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link to={`/f/${family}/${person}/story`} className="flex min-h-12 items-center justify-center rounded-md border border-ink/40 px-3 text-center font-semibold">{worry ? 'Watch again' : 'Open your story'}</Link>
            <Link to={`/f/${family}/${person}/voice`} onClick={() => flag.set(listenKey)} className="flex min-h-12 items-center justify-center gap-2 rounded-md border border-ink/40 px-3 text-center font-semibold leading-tight">
              Listen to it explained{!flag.get(listenKey) && <span className="rounded-sm bg-brass px-1.5 py-0.5 text-xs text-ink">New</span>}
            </Link>
          </div>
        </section>

        <Chat family={family} person={person} events={events} />

        <section aria-labelledby="steps" className="mt-12 border-t border-ink pt-5">
          <h2 id="steps" className="display text-[1.75rem]">All steps</h2>
          <ol className="mt-3 divide-y divide-ink/15 border-y border-ink/15">
            {moves.map((m, k) => {
              const state = done.has(m.title) ? 'Done' : m === current ? 'Now' : 'Later'
              return (
                <li key={m.title} className={`grid grid-cols-[1.5rem_1fr_auto] items-baseline gap-3 py-3.5 ${state === 'Later' ? 'text-ink/70' : ''}`}>
                  <span className="tabular-nums">{k + 1}</span>
                  <span className={state === 'Now' ? 'font-semibold' : state === 'Done' ? 'line-through decoration-ink/40' : ''}>{m.plain ?? m.title}</span>
                  <span className={`text-sm ${state === 'Now' ? 'font-semibold text-brass-ink' : ''}`}>{state}</span>
                </li>
              )
            })}
          </ol>
        </section>

        <section aria-labelledby="advisor" className="mt-12 border-t border-ink pt-5">
          <h2 id="advisor" className="display text-[1.75rem]">Your advisor</h2>
          <p className="mt-2 leading-relaxed text-ink/80">{!current ? 'Your steps are done. Your advisor sees them on their sheet.' : asked ? `We'll remind you about your next step in ${asked}.` : 'No reminder set. Ask for one from your next step.'}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {askedGeneral
              ? <p role="status" className="flex min-h-12 items-center gap-2 font-semibold"><Check ring={false} className="size-5 flex-none text-brass-ink" />Your advisor will see it</p>
              : <button onClick={askGeneral} className="min-h-12 rounded-md bg-ink px-3 font-semibold text-mist">Ask my advisor</button>}
            {data.family.report
              ? <a href={`/api/report/${family}`} target="_blank" rel="noreferrer" className="flex min-h-12 items-center justify-center rounded-md border border-ink/40 px-3 font-semibold">Full plan (PDF)</a>
              : <p className="flex min-h-12 items-center text-sm text-ink/70">No full plan PDF for this plan</p>}
          </div>
        </section>

        {partner && <Together family={family} person={person} partner={partner} events={events} moves={moves} done={done} />}

        <AnimatePresence>
          {cheer && (
            <motion.div role="dialog" aria-label="Step done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
              className="fixed inset-0 z-30 mx-auto flex max-w-md flex-col bg-ink px-6 pb-8 pt-16 text-mist">
              {/* One sequence: the check draws, the ring takes in the step, then the score settles. */}
              <div className="flex items-center gap-4">
                <Ring value={did} max={moves.length} from={did - 1} size={72} delay={0.5}>
                  <Check ring={false} className="w-9 text-brass" delay={0.15} />
                </Ring>
                <p className="text-sm leading-snug text-mist/80"><span className="display block text-[1.75rem] tabular-nums text-mist">
                  <ScoreRise from={did - 1} to={did} delay={0.5} duration={0.9} /> of {moves.length}</span>steps done</p>
              </div>
              <h2 className="display mt-8 text-[2.4rem]">Done: {(cheer.plain ?? cheer.title).toLowerCase()}</h2>
              <p className="mt-2 text-sm text-mist/75">Saved on {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}. Your advisor sees it on their sheet.</p>
              {/* What the step is worth in money comes first; the score is the plan's way of counting it. */}
              {cheer.impact && (
                <div className="mt-8 border-t border-mist/20 pt-5">
                  <motion.p className="display text-[3.5rem] leading-none tabular-nums text-brass" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.5 }}>
                    {/^\$[\d,]+$/.test(cheer.impact.amount)
                      ? <>$<ScoreRise from={0} to={Number(cheer.impact.amount.replace(/[$,]/g, ''))} delay={0.9} format /></>
                      : cheer.impact.amount}
                  </motion.p>
                  <p className="mt-2 text-[1.0625rem] leading-snug text-mist/85">{cheer.impact.text}</p>
                </div>
              )}
              <div className="mt-auto">
                {cheer.score_after > cheer.score_before
                  ? cheer.impact
                    ? <p className="pt-6 text-[0.9375rem] text-mist/70">Your plan's health score: <span className="tabular-nums text-mist">{cheer.score_before} to {cheer.score_after}</span></p>
                    : <>
                      <div className="grid grid-cols-2 gap-6 border-t border-mist/20 pt-4">
                        <div><p className="text-sm text-mist/70">Before</p><p className="display mt-1 text-[3.25rem] tabular-nums text-mist/70">{cheer.score_before}</p></div>
                        <div><p className="text-sm text-mist/70">Now</p><p className="display mt-1 text-[3.25rem] tabular-nums"><ScoreRise from={cheer.score_before} to={cheer.score_after} delay={1.2} /></p></div>
                      </div>
                      <Scale value={cheer.score_after} from={cheer.score_before} delay={1.2} className="mt-5" />
                      <p className="mt-5 text-sm text-mist/70">Your plan's health score, out of 100</p>
                    </>
                  : <p className={`${cheer.impact ? 'pt-6' : 'border-t border-mist/20 pt-4'} leading-relaxed text-mist/85`}>This one protects your family. Your plan counts it toward your score together with your other steps.</p>}
                {partner && (told
                  ? <p role="status" className="mt-8 flex min-h-12 items-center justify-center gap-2 font-semibold"><Check ring={false} className="size-5 text-brass" />Sent to {told}'s phone</p>
                  : <button onClick={tell} className="mt-8 min-h-12 w-full rounded-md border border-mist/50 font-semibold">Tell {partner}</button>)}
                <button onClick={() => setCheer(null)} className={`${partner ? 'mt-3' : 'mt-8'} min-h-12 w-full rounded-md bg-brass font-semibold text-ink`}>
                  {left > 0 ? 'See your next step' : 'Back to your plan'}
                </button>
                <button onClick={() => undo(cheer)} className="mt-2 min-h-11 w-full text-sm text-mist/75 underline decoration-mist/40 underline-offset-4">Undo, I haven't done it yet</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </MotionConfig>
  )
}
