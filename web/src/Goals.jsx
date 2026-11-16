// Goals: the plan's steps and what the plan is working toward, as "Still to do" and "Done".
// Marking a step done, its celebration and Undo, the reminder, telling the partner and asking the advisor all live here.
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.div>, which this lint setup does not see
import { logEvent, ScoreRise, Scale, Ring, Check, scoreNow } from './shared.jsx'
import { usd } from './charts.jsx'
import { Site, PageHead, GoalMark, Household } from './Nav.jsx'
import { Months } from './KeyFigures.jsx'
import { usePlan, post, lower, namesOf, doneSteps, doneBy, day, advisorThread, planGoals, goalLabel, cushionOf, partnerState, sendPartnerStory } from './person.js'

// what the plan scores this step at, on its own: every step carries its own before and after
const gainText = (m) => m.score_after > m.score_before
  ? `On its own: health score ${m.score_before} to ${m.score_after}.`
  : `On its own, your plan's health score stays at ${m.score_before}: this step protects your family.`
const helpLabel = (m) => `Help me with: ${(m.plain ?? m.title).toLowerCase()}`

// scroll to the next step (or the recap once all are done) and move focus to its heading
const toNext = (id = 'next') => {
  const h = document.getElementById(id)
  h?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
  h?.focus({ preventScroll: true })
}

const primary = 'cut-ink lift btn-ink w-full'
const secondary = 'btn-line w-full'
const quiet = 'inline-flex min-h-11 items-center text-left font-semibold underline decoration-ink/40 underline-offset-4 hover:decoration-ink'

// A step done is a brass piece with the check cut into it; a step to come is an empty outline.
const DonePiece = ({ className = 'size-6' }) => (
  <span className={`relative flex flex-none items-center justify-center bg-brass text-ink shadow-[2px_2px_0_rgb(var(--cast-rgb)/.25)] ${className}`}>
    <Check ring={false} className="size-[80%]" />
  </span>
)

// The steps of the plan as stairs: one riser per step, done ones in brass, the next one outlined in ink.
function Stairs({ total, did }) {
  const w = 34, H = 26 + total * 14
  return (
    <svg viewBox={`0 0 ${total * (w + 3)} ${H + 4}`} width={total * (w + 3)} height={H + 4} className="flex-none overflow-visible" aria-hidden>
      {Array.from({ length: total }, (_, i) => {
        const h = 22 + i * 14, x = i * (w + 3)
        return <g key={i}>
          <rect x={x + 2} y={H - h + 2} width={w} height={h} fill="rgb(var(--cast-rgb) / .2)" />
          <rect x={x} y={H - h} width={w} height={h} fill={i < did ? 'var(--color-brass)' : 'var(--color-stock)'} stroke="var(--color-ink)"
            strokeWidth={i < did ? 0 : i === did ? 1.6 : 1} strokeDasharray={i > did ? '3 3' : undefined} />
        </g>
      })}
      <rect x="-4" y={H} width={total * (w + 3) + 4} height="1.6" fill="var(--color-ink)" />
    </svg>
  )
}

// What the plan is working toward, on one line of time from today to its last goal. Each goal sits where its year
// falls, drawn as its subject. On a wide screen the line runs across the page, labels above and below in turn;
// when two labels on one side would touch, and on a phone, it runs down the page instead.
function TimeLine({ items, year, left, me }) {
  const calm = useReducedMotion()
  const span = Math.max(1, items.at(-1).year - year)
  const at = (g) => 4 + 92 * ((g.year - year) / span)
  const W = 20 // a label's width, in % of the line
  // each label goes above or below, reading from its mark to the right (or to the left near the end), wherever it
  // touches no other label on that side; if one cannot be placed, the line runs down the page instead
  const placed = []
  let across = true
  for (const g of items) {
    const x = at(g)
    const tries = [[true, false], [false, false], [true, true], [false, true]].filter(([, right]) => (right ? x - W >= 0 : x + W <= 100))
    const fit = tries.map(([up, right]) => ({ g, x, up, right, box: right ? [x - W, x] : [x, x + W] }))
      .find((c) => placed.every((q) => q.up !== c.up || c.box[0] >= q.box[1] + 1 || q.box[0] >= c.box[1] + 1))
    if (!fit) { across = false; break }
    placed.push(fit)
  }
  // counted from the plan's own year, as the story's goals card counts it
  const when = (g) => (left(g) === 1 ? 'next year' : `in ${left(g)} years`)
  const label = (g) => { const { label: name, note } = goalLabel(g, me); return <>
    <span className="flex items-baseline gap-2"><span className="display text-[1.9rem] leading-none tabular-nums">{g.year}</span><span className="text-sm text-ink/75">{when(g)}</span></span>
    <span className="mt-1.5 block font-semibold leading-snug">{name}</span>
    {g.amount != null && <span className="block text-[0.9375rem] leading-snug text-ink/80"><span className="tabular-nums">{usd(g.amount)}</span> {g.of}, in your plan</span>}
    {note && <span className="block text-[0.9375rem] leading-snug text-ink/80">{note.charAt(0).toUpperCase() + note.slice(1)}</span>}
  </> }
  const draw = calm ? { duration: 0 } : { duration: 0.8, ease: 'easeOut' }
  const settle = (k) => (calm ? { duration: 0 } : { duration: 0.3, delay: 0.2 + (0.6 * (placed[k].x / 100)), ease: 'easeOut' })
  return <>
    {across && (
      <div className="relative hidden lg:block" style={{ '--mid': placed.some((p) => p.up) ? '11rem' : '2.5rem', height: `calc(${placed.some((p) => p.up) ? 11 : 2.5}rem + ${placed.some((p) => !p.up) ? 11 : 3}rem)` }}>
        <motion.span aria-hidden className="absolute inset-x-0 top-[var(--mid)] h-[2px] origin-left bg-ink" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={draw} />
        <span aria-hidden className="absolute left-0 top-[calc(var(--mid)+1px)] size-3 -translate-y-1/2 bg-ink" />
        <span className="absolute left-0 top-[calc(var(--mid)+14px)] text-sm font-semibold">Today</span>
        <ol>
          {placed.map((p, k) => (
            <li key={p.g.label}>
              <motion.span aria-hidden className="absolute top-[calc(var(--mid)+1px)] -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%` }}
                initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={settle(k)}>
                <span className="sheet flex size-12 items-center justify-center"><GoalMark kind={p.g.kind} className="size-9" /></span>
              </motion.span>
              <span aria-hidden className={`absolute w-px bg-ink/60 ${p.up ? 'bottom-[calc(100%-var(--mid)+26px)] h-6' : 'top-[calc(var(--mid)+26px)] h-6'}`} style={{ left: `${p.x}%` }} />
              <span className={`absolute block w-[20%] ${p.up ? 'bottom-[calc(100%-var(--mid)+56px)]' : 'top-[calc(var(--mid)+56px)]'} ${p.right ? '-translate-x-full text-right [&>span:first-child]:justify-end' : ''}`}
                style={{ left: `${p.x}%`, marginLeft: p.right ? 12 : -12 }}>
                {label(p.g)}
              </span>
            </li>
          ))}
        </ol>
      </div>
    )}
    <ol className={`relative ${across ? 'lg:hidden' : ''}`}>
      <motion.span aria-hidden className="absolute bottom-6 left-[19px] top-3 w-[2px] origin-top bg-ink" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={draw} />
      <li className="relative flex items-center gap-4"><span aria-hidden className="ml-[14px] size-3 bg-ink" /><span className="text-sm font-semibold">Today</span></li>
      {items.map((g, k) => (
        <li key={g.label} className="relative grid grid-cols-[2.5rem_1fr] gap-4" style={{ marginTop: Math.min(56, 18 + (g.year - (items[k - 1]?.year ?? year)) * 3) }}>
          <span aria-hidden className="sheet flex size-10 items-center justify-center"><GoalMark kind={g.kind} className="size-8" /></span>
          <span className="block pt-1">{label(g)}</span>
        </li>
      ))}
    </ol>
  </>
}

// What the partner has done, read only from what they did in the app, and whether the two of them agree.
function Together({ family, person, me, partner, events, moves, done, names }) {
  const { pid, worry: theirWorry, choice, sent: asked } = partnerState(events, person, partner)
  const [sent, setSent] = useState(asked)
  const [error, setError] = useState(false)
  const theirs = theirWorry && (theirWorry.id === 'other' ? 'Did not pick a listed worry' : theirWorry.label)
  const mine = events.filter((e) => e.person === person && e.type === 'choice').at(-1)?.payload
  const by = moves.filter((m) => done.has(m.title)).map((m) => ({ m, who: doneBy(events, m.title)?.person === pid ? partner : 'You' }))
  const ask = async () => { const ok = await sendPartnerStory(family, person, partner); setError(!ok); if (ok) setSent(true) }
  return (
    <section aria-labelledby="together" className="cut mt-16 grid gap-x-10 gap-y-4 p-5 sm:p-7 lg:grid-cols-[auto_minmax(0,1fr)]">
      <Household family={{ household: `${me} & ${partner}`, kids: [] }} me={me} className="lg:mt-2" />
      <div className="min-w-0">
      <h2 id="together" className="display text-[1.9rem]">Together with {partner}</h2>
      {theirs
        ? <dl className="mt-3 divide-y divide-ink/15 border-y border-ink/15 text-[0.9375rem]">
            <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5"><dt className="text-ink/70">Worries most about</dt><dd className="first-letter:uppercase">{theirs}</dd></div>
            <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5"><dt className="text-ink/70">Would fund first</dt><dd className="first-letter:uppercase">{choice?.label ?? 'Not chosen yet'}</dd></div>
          </dl>
        : <p className="mt-2 leading-relaxed text-ink/80">{partner} hasn't been through the story yet.</p>}
      {mine && choice && (mine.id === choice.id
        ? <p className="mt-4 border-l-[3px] border-brass pl-3 font-semibold">You agree on what comes first.</p>
        : <p className="mt-4 border-l-2 border-signal-ink pl-3 leading-relaxed"><span className="font-semibold">You see it differently. </span>You would fund “{lower(mine.label, names)}” first, {partner} “{lower(choice.label, names)}”. A good topic for your advisor.</p>)}
      {by.length > 0 && <ul className="mt-4 space-y-1.5 text-[0.9375rem]">
        {by.map(({ m, who }) => <li key={m.title} className="flex items-baseline gap-2"><DonePiece className="size-4 translate-y-0.5" /><span><span className="font-semibold">{who}</span> did: {lower(m.plain ?? m.title, names)}</span></li>)}
      </ul>}
      {!theirs && (sent
        ? <p role="status" className="mt-4 flex min-h-12 items-center gap-2 font-semibold"><Check ring={false} className="size-5 text-brass-ink" />Sent to {partner}'s phone</p>
        : <button onClick={ask} className={`mt-5 ${secondary} sm:w-auto sm:px-8`}>Send {partner} the story</button>)}
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-signal-ink">The message could not be sent. Try again in a minute.</p>}
      </div>
    </section>
  )
}

// The moment after "Yes, it's done": the check draws, the ring takes in the step, then what it is worth.
function Celebration({ cheer, did, total, left, partner, told, onTell, onClose, onUndo }) {
  const box = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })
  useEffect(() => {
    box.current?.focus()
    const esc = (e) => { if (e.key === 'Escape') closeRef.current() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [])
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
      className="fixed inset-0 z-40 flex justify-center bg-ink lg:items-center lg:bg-ink/70 lg:p-8">
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Step done"
        className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-ink px-6 pb-8 pt-16 text-mist outline-none lg:h-auto lg:max-h-full lg:rounded-xl lg:pt-10 lg:shadow-[0_24px_48px_rgba(0,0,0,0.45)]">
        <div className="flex items-center gap-4">
          <Ring value={did} max={total} from={did - 1} size={72} delay={0.5}>
            <Check ring={false} className="w-9 text-brass" delay={0.15} />
          </Ring>
          <p className="text-sm leading-snug text-mist/80"><span className="display block text-[1.75rem] tabular-nums text-mist">
            <ScoreRise from={did - 1} to={did} delay={0.5} duration={0.9} /> of {total}</span>steps done</p>
        </div>
        <h2 className="display mt-8 text-[2.4rem]">Done: {(cheer.plain ?? cheer.title).toLowerCase()}</h2>
        <p className="mt-2 text-sm text-mist/75">Saved on {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}. Your advisor sees it on their sheet.</p>
        {/* what the step is worth in money comes first; the score is the plan's way of counting it */}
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
        <div className="mt-auto lg:mt-8">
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
            : <p className={`${cheer.impact ? 'pt-6' : 'border-t border-mist/20 pt-4'} leading-relaxed text-mist/85`}>This one protects your family. On its own, your plan's health score stays at {cheer.score_before}.</p>}
          {partner && (told
            ? <p role="status" className="mt-8 flex min-h-12 items-center justify-center gap-2 font-semibold"><Check ring={false} className="size-5 text-brass" />Sent to {told}'s phone</p>
            : <button onClick={onTell} className="mt-8 min-h-12 w-full rounded-md border border-mist/50 font-semibold">Tell {partner}</button>)}
          <button onClick={onClose} className={`${partner ? 'mt-3' : 'mt-8'} min-h-12 w-full rounded-md bg-brass font-semibold text-ink`}>
            {left > 0 ? 'See your next step' : 'Back to your goals'}
          </button>
          <button onClick={onUndo} className="mt-2 min-h-11 w-full text-sm text-mist/75 underline decoration-mist/40 underline-offset-4">Undo, I haven't done it yet</button>
        </div>
      </div>
    </motion.div>
  )
}

// "Ask my advisor about it", or that it was asked, with the way to the answer.
function AskAbout({ m, asked, onAsk, base, look = secondary }) {
  return asked
    ? <p role="status" className="flex min-h-12 items-center text-[0.9375rem] text-ink/80">
        Sent to your advisor.&nbsp;<Link to={`${base}/advisor`} className="font-semibold underline decoration-ink/40 underline-offset-4">See the answer in Advisor</Link>
      </p>
    : <button onClick={() => onAsk(m)} className={look}>Ask my advisor about it</button>
}

export default function Goals() {
  const { family, person, data, events, reload } = usePlan()
  const [justDone, setJustDone] = useState([])
  const [undone, setUndone] = useState([]) // steps this person took back with Undo since the page loaded
  const [cheer, setCheer] = useState(null)
  const [told, setTold] = useState(null) // the partner's name once they've been told about the step
  const [remind, setRemind] = useState(null) // "December 2026" once a reminder is set
  const [error, setError] = useState(null)
  const { hash } = useLocation()
  const ready = Boolean(data?.person && events)
  // from the home page's "next step": straight to it
  useEffect(() => { if (ready && (hash === '#next' || hash === '#together')) toNext(hash.slice(1)) }, [ready, hash])
  if (!ready) return <Site data={data} events={events} />

  const base = `/f/${family}/${person}`
  const moves = data.family.moves
  const done = doneSteps(events, person, justDone, undone)
  const pending = moves.filter((m) => !done.has(m.title))
  const [current, ...later] = pending
  const finished = moves.filter((m) => done.has(m.title))
  const did = finished.length
  const partner = data.partners?.[0] // a couple's other adult, by first name
  const score = scoreNow(data.family, done)
  // the reminder already asked for, if any, so a returning person sees it instead of the button
  const asked = remind ?? events.filter((e) => e.person === person && e.type === 'remind_me').at(-1)?.payload?.label
  const questions = advisorThread(events, person).map((t) => t.q)
  const askedAbout = (m) => questions.includes(helpLabel(m))

  // the plan's life goals: still ahead, or their year has come
  // counted from the plan's own year: `now` has begun ("Ethan is in college"), `ahead` is still to come
  const { card: goals, year, now, ahead, left } = planGoals(data)
  const { months, target, state: cushion } = cushionOf(goals)
  const cushionMet = cushion === 'in'
  const names = namesOf(data.family)

  const fail = (what) => setError(`${what} did not go through. Check your connection and try again.`)
  const markDone = async (m) => {
    setError(null)
    const r = await logEvent(family, person, 'step_done', { label: m.title }).catch(() => null) // logged first: telling the partner names this step
    if (!r?.ok) return fail('Marking the step done')
    setJustDone((d) => [...d, m.title])
    setUndone((u) => u.filter((t) => t !== m.title))
    setTold(null)
    setCheer(m)
    reload()
  }
  const undo = async (m) => {
    setError(null)
    if (!(await post('/api/undo', { family, person, label: m.title }))) return fail('Undo')
    setJustDone((d) => d.filter((t) => t !== m.title))
    setUndone((u) => [...u, m.title])
    setCheer(null)
    reload()
  }
  const tell = async () => { if (await post('/api/nudge', { family, person: partner.toLowerCase(), kind: 'partner_done', from: person })) setTold(partner) }
  const remindLater = async () => { const r = await post('/api/remind', { family, person }); if (r) setRemind(r.when); else fail('The reminder') }
  const askAdvisor = async (m) => { if (await post('/api/event', { family, person, type: 'advisor_request', payload: { label: helpLabel(m) } })) reload(); else fail('Your question') }
  const askNext = async () => { if (await post('/api/event', { family, person, type: 'advisor_request', payload: { label: 'I would like to talk about my plan' } })) reload(); else fail('Your question') }
  const generalAsked = questions.includes('I would like to talk about my plan')
  const close = () => { setCheer(null); setTimeout(toNext, 0) }

  return (
    <MotionConfig reducedMotion="user">
      <Site data={data} events={events}>
        <PageHead title="Your steps and goals" aside={
          <div className="flex items-end gap-5">
            <Stairs total={moves.length} did={did} />
            <p className="pb-0.5 text-[0.9375rem] leading-snug">
              <span className="font-semibold">{did} of {moves.length} steps done</span><br />
              <span className="text-ink/75">Health score {score} of 100{score > data.family.score && ` (was ${data.family.score})`}</span>
            </p>
          </div>
        }>The steps your plan asks of you, one at a time, and what it is working toward.</PageHead>
        {error && <p role="alert" className="mt-6 border-l-2 border-signal-ink pl-3 font-semibold text-signal-ink">{error}</p>}

        <div className="mt-10 grid gap-x-16 gap-y-14 lg:mt-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <section aria-labelledby="todo">
            <h2 id="todo" className="flex items-baseline justify-between gap-3">
              <span className="display text-[2rem]">Still to do</span>
              <span className="text-sm text-ink/75">{pending.length} {pending.length === 1 ? 'step' : 'steps'}</span>
            </h2>

            {current
              ? <article aria-labelledby="next" className="cut mt-4 p-5 sm:p-7">
                  <h3 id="next" tabIndex={-1} className="display scroll-mt-24 text-[2rem] outline-none lg:text-[2.4rem]">{current.plain ?? current.title}</h3>
                  <p className="mt-1 text-sm font-semibold text-brass-ink">{did === 0 ? 'Your plan puts this first' : 'Your next step'}</p>
                  <p className="mt-4 leading-relaxed text-ink/80">In plain words: {current.action.replace(/\.$/, '')}.</p>
                  {current.how && <p className="mt-3 text-[0.9375rem] leading-relaxed"><span className="font-semibold">How: </span>{current.how}</p>}
                  {current.impact && <p className="mt-5 border-t border-ink/15 pt-4 leading-snug"><span className="display mr-1.5 text-[1.9rem] leading-none tabular-nums text-brass-ink">{current.impact.amount}</span> {current.impact.text}.</p>}
                  <p className="mt-4 text-[0.9375rem] font-semibold">{gainText(current)}</p>
                  {current.score_after > current.score_before && <Scale value={current.score_after} from={current.score_before} className="mt-3" />}
                  <div className="mt-6">
                    <button onClick={() => markDone(current)} className={primary}>{current.decide ? "Yes, I've agreed it with my advisor" : "Yes, it's done"}</button>
                    <div className="mt-3 flex flex-col gap-x-6 sm:flex-row sm:flex-wrap">
                      {asked
                        ? <p role="status" className="flex min-h-11 items-center text-[0.9375rem] text-ink/80">We'll remind you on WhatsApp in {asked}.</p>
                        : <button onClick={remindLater} className={quiet}>Not yet: remind me next month on WhatsApp</button>}
                      <AskAbout m={current} asked={askedAbout(current)} onAsk={askAdvisor} base={base} look={quiet} />
                    </div>
                  </div>
                </article>
              : <div className="cut mt-4 p-5 sm:p-7">
                  {/* the end of the steps is a recap and a reason to talk to the advisor, not a dead end */}
                  <h3 id="next" tabIndex={-1} className="display text-[1.9rem] outline-none">Every step in your plan is done</h3>
                  <ul className="mt-4 space-y-3 border-l-[3px] border-brass pl-4 text-[0.9375rem] leading-snug">
                    {score > data.family.score && <li>Health score <span className="font-semibold tabular-nums">{score}</span> (was {data.family.score})</li>}
                    {moves.map((m) => m.impact && <li key={m.title}><span className="font-semibold tabular-nums">{m.impact.amount}</span> {m.impact.text}</li>)}
                  </ul>
                  {generalAsked
                    ? <p role="status" className="mt-5 flex min-h-12 items-center gap-2 font-semibold"><Check ring={false} className="size-5 flex-none text-brass-ink" />Sent.&nbsp;<Link to={`${base}/advisor`} className="underline decoration-ink/40 underline-offset-4">See it in Advisor</Link></p>
                    : <button onClick={askNext} className={`mt-6 ${primary}`}>Ask my advisor what comes next</button>}
                </div>}

            {later.length > 0 && <>
              <h3 className="mt-10 font-semibold">After that</h3>
              <ol className="mt-2 divide-y divide-ink/15 border-y border-ink/15">
                {later.map((m) => (
                  <li key={m.title}>
                    <details className="group">
                      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
                        <span aria-hidden className="size-4 flex-none border border-dashed border-ink" />
                        <span className="flex-1">{m.plain ?? m.title}</span>
                        {m.score_after > m.score_before && <span className="flex-none text-sm tabular-nums text-ink/75">score {m.score_before} to {m.score_after}</span>}
                        <svg viewBox="0 0 24 24" className="size-4 flex-none transition-transform group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
                      </summary>
                      <div className="pb-5 pl-7">
                        <p className="leading-relaxed text-ink/80">In plain words: {m.action.replace(/\.$/, '')}.</p>
                        {m.how && <p className="mt-2 text-[0.9375rem] leading-relaxed"><span className="font-semibold">How: </span>{m.how}</p>}
                        {m.impact && <p className="mt-2 text-[0.9375rem]"><span className="font-semibold tabular-nums">{m.impact.amount}</span> {m.impact.text}.</p>}
                        <p className="mt-2 text-[0.9375rem] font-semibold">{gainText(m)}</p>
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          <button onClick={() => markDone(m)} className={secondary}>{m.decide ? "Agreed with my advisor" : "Already done"}</button>
                          <AskAbout m={m} asked={askedAbout(m)} onAsk={askAdvisor} base={base} />
                        </div>
                      </div>
                    </details>
                  </li>
                ))}
              </ol>
            </>}

            {cushion === 'low' && (
              <div className="mt-10 border-l-[3px] border-signal-ink pl-4">
                <h3 className="font-semibold">Build your cash cushion</h3>
                <p className="mt-1 text-[0.9375rem] leading-relaxed text-ink/80">
                  You have <span className="font-semibold tabular-nums text-ink">{months} months</span> of essential spending in cash. Your plan recommends {target[0]} to {target[1]} months.
                </p>
                <div className="mt-3"><Months months={months} upTo={target[0]} /></div>
              </div>
            )}
            {/* more cash than the plan's range is not a step done: the plan reads it as cash with other jobs to do */}
            {cushion === 'above' && (
              <div className="mt-10 border-l-[3px] border-ink/40 pl-4">
                <h3 className="font-semibold">Your cash cushion: above your plan's range</h3>
                <p className="mt-1 text-[0.9375rem] leading-relaxed text-ink/80">
                  You have <span className="font-semibold tabular-nums text-ink">{months} months</span> of essential spending in cash. Your plan recommends {target[0]} to {target[1]} months.
                </p>
                <div className="mt-3"><Months months={months} /></div>
              </div>
            )}
          </section>

          <section aria-labelledby="done">
            <h2 id="done" className="flex items-baseline justify-between gap-3">
              <span className="display text-[2rem]">Done</span>
              <span className="text-sm text-ink/75">{did} of {moves.length} steps</span>
            </h2>
            <div className="mt-4 border-t-[1.5px] border-ink">
            {finished.length === 0 && !cushionMet && (
              <p className="mt-4 border border-dashed border-ink/40 p-5 leading-relaxed text-ink/80">Nothing here yet. When you mark a step done, it moves here, and your advisor sees it.</p>
            )}
            {finished.length > 0 && (
              <ul className="divide-y divide-ink/15">
                {finished.map((m) => {
                  const e = doneBy(events, m.title)
                  const mine = !e || e.person === person // a step marked on this page is this person's until the events are read again
                  const who = mine ? 'You' : partner ?? 'Your household'
                  return (
                    <li key={m.title} className="flex items-start gap-3 py-4">
                      <DonePiece className="mt-0.5 size-6" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{m.plain ?? m.title}</p>
                        <p className="mt-0.5 text-sm text-ink/75">{who} marked it done{e ? ` on ${day(e.created_at)}` : ' today'}</p>
                        {m.impact && <p className="mt-1.5 text-[0.9375rem]"><span className="font-semibold tabular-nums">{m.impact.amount}</span> {m.impact.text}</p>}
                      </div>
                      {mine && <button onClick={() => undo(m)} aria-label={`Undo: ${m.plain ?? m.title}`} className="min-h-11 min-w-11 flex-none px-2 text-sm text-ink/75 underline decoration-ink/40 underline-offset-4">Undo</button>}
                    </li>
                  )
                })}
              </ul>
            )}
            {cushionMet && (
              <div className={`flex items-start gap-3 py-4 ${finished.length ? 'border-t border-ink/15' : ''}`}>
                <DonePiece className="mt-0.5 size-6" />
                <div className="min-w-0">
                  <p className="font-semibold">Your cash cushion is in place</p>
                  <p className="mt-0.5 text-[0.9375rem] text-ink/80"><span className="tabular-nums">{months} months</span> of essential spending in cash. Your plan recommends {target[0]} to {target[1]} months.</p>
                  <div className="mt-2.5"><Months months={months} /></div>
                </div>
              </div>
            )}
            </div>
          </section>
        </div>

        {(ahead.length > 0 || now.length > 0) && (
          <section aria-labelledby="ahead" className="mt-16">
            <h2 id="ahead" className="flex flex-wrap items-baseline justify-between gap-x-3 border-b-[1.5px] border-ink pb-2">
              <span className="display text-[2rem]">Coming up in your plan</span>
              <span className="whitespace-nowrap text-sm text-ink/75">{ahead.length} {ahead.length === 1 ? 'milestone' : 'milestones'}</span>
            </h2>
            {/* goals whose year has come in the plan: in progress (the label says so), or planned for this year; never
                "done" or "under way" without a step the person marked */}
            {now.length > 0 && (
              <ul className="mt-6 divide-y divide-ink/15 border-b border-ink/15">
                {now.map((g) => (
                  <li key={g.label} className="grid grid-cols-[2.5rem_1fr] items-start gap-4 py-3.5">
                    <span aria-hidden className="sheet flex size-10 items-center justify-center"><GoalMark kind={g.kind} className="size-8" /></span>
                    <span>
                      <span className="text-sm text-ink/75">{g.kind === 'college' ? `In progress since ${g.year}` : `Planned for ${g.year}`}</span>
                      <span className="block font-semibold">{goalLabel(g, data.person.name).label}</span>
                      {g.amount != null && <span className="block text-[0.9375rem] text-ink/80"><span className="tabular-nums">{usd(g.amount)}</span> {g.of}, in your plan</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {ahead.length > 0 && <div className="mt-8"><TimeLine items={ahead} year={year} left={left} me={data.person.name} /></div>}
          </section>
        )}

        {partner && <Together family={family} person={person} me={data.person.name} partner={partner} events={events} moves={moves} done={done} names={names} />}

        <AnimatePresence>
          {cheer && <Celebration cheer={cheer} did={did} total={moves.length} left={pending.length} partner={partner} told={told}
            onTell={tell} onClose={close} onUndo={() => undo(cheer)} />}
        </AnimatePresence>
      </Site>
    </MotionConfig>
  )
}
