// Goals: the plan's steps and what the plan is working toward, as "Still to do" and "Done".
// Marking a step done, its celebration and Undo, the reminder, telling the partner and asking the advisor all live here.
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion, AnimatePresence, MotionConfig } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.div>, which this lint setup does not see
import { logEvent, ScoreRise, Scale, Ring, Check, scoreNow } from './shared.jsx'
import { usd } from './charts.jsx'
import { Site, PageHead } from './Nav.jsx'
import { usePlan, post, last, lower, doneSteps, doneBy, day, advisorThread } from './person.js'

const gainText = (m) => m.score_after > m.score_before
  ? `Takes your health score from ${m.score_before} to ${m.score_after}.`
  : 'Protection: your plan counts it together with your other steps.'
const helpLabel = (m) => `Help me with: ${(m.plain ?? m.title).toLowerCase()}`
const years = (n) => (n === 1 ? 'next year' : `in ${n} years`)

// scroll to the next step (or the recap once all are done) and move focus to its heading
const toNext = () => {
  const h = document.getElementById('next')
  h?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
  h?.focus({ preventScroll: true })
}

const primary = 'min-h-12 w-full rounded-md bg-ink px-4 font-semibold text-mist'
const secondary = 'min-h-12 w-full rounded-md border border-ink/40 px-4 font-semibold'

// What the partner has done, read only from what they did in the app, and whether the two of them agree.
function Together({ family, person, partner, events, moves, done }) {
  const pid = partner.toLowerCase()
  const asked = events.some((e) => e.person === pid && e.type === 'nudge_sent' && e.payload?.kind === 'partner' && e.payload?.from === person)
  const [sent, setSent] = useState(asked)
  const [error, setError] = useState(false)
  const theirWorry = last(events, pid, 'worry')
  const theirs = theirWorry && (theirWorry.id === 'other' ? 'Did not pick a listed worry' : theirWorry.label), mine = last(events, person, 'choice'), choice = last(events, pid, 'choice')
  const by = moves.filter((m) => done.has(m.title)).map((m) => ({ m, who: doneBy(events, m.title)?.person === pid ? partner : 'You' }))
  const ask = async () => {
    const r = await post('/api/nudge', { family, person: pid, kind: 'partner', from: person })
    setError(!r); if (r) setSent(true)
  }
  return (
    <section aria-labelledby="together" className="mt-14 border-t border-ink pt-5 lg:max-w-3xl">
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
        : <button onClick={ask} className={`mt-4 ${secondary} sm:w-auto sm:px-8`}>Ask {partner}</button>)}
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-signal-ink">The message could not be sent. Try again in a minute.</p>}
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
            : <p className={`${cheer.impact ? 'pt-6' : 'border-t border-mist/20 pt-4'} leading-relaxed text-mist/85`}>This one protects your family. Your plan counts it toward your score together with your other steps.</p>}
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
function AskAbout({ m, asked, onAsk, base }) {
  return asked
    ? <p role="status" className="flex min-h-12 items-center text-[0.9375rem] text-ink/80">
        Sent to your advisor.&nbsp;<Link to={`${base}/advisor`} className="font-semibold underline decoration-ink/40 underline-offset-4">See the answer in Advisor</Link>
      </p>
    : <button onClick={() => onAsk(m)} className={secondary}>Ask my advisor about it</button>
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
  useEffect(() => { if (ready && hash === '#next') toNext() }, [ready, hash])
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
  const asked = remind ?? last(events, person, 'remind_me')?.label
  const questions = advisorThread(events, person).map((t) => t.q)
  const askedAbout = (m) => questions.includes(helpLabel(m))

  // the plan's life goals: still ahead, or their year has come
  const goals = data.person.cards.find((c) => c.type === 'goals')
  const year = new Date().getFullYear()
  const items = [...(goals?.items ?? [])].sort((a, b) => a.year - b.year)
  const ahead = items.filter((g) => g.year > year), reached = items.filter((g) => g.year <= year)
  const months = goals?.cushion_months, target = goals?.cushion_target
  const cushionMet = months != null && target && months >= target[0]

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
        <div className="flex flex-wrap items-end justify-between gap-6">
          <PageHead title="Your goals">The steps your plan asks of you, one at a time, and what it is working toward.</PageHead>
          <div className="flex items-center gap-4">
            <Ring value={did} max={moves.length} size={64}>
              <span className="text-center text-xs leading-tight"><span className="display block text-xl tabular-nums">{did}/{moves.length}</span>done</span>
            </Ring>
            <p className="text-[0.9375rem] leading-snug">
              <span className="font-semibold">{did} of {moves.length} steps done</span><br />
              <span className="text-ink/75">Health score {score > data.family.score ? <>{data.family.score} to at least {score}</> : <>{score}</>} of 100</span>
            </p>
          </div>
        </div>
        {error && <p role="alert" className="mt-6 border-l-2 border-signal-ink pl-3 font-semibold text-signal-ink">{error}</p>}

        <div className="mt-10 grid gap-x-14 gap-y-12 lg:grid-cols-2">
          <section aria-labelledby="todo">
            <h2 id="todo" className="flex items-baseline justify-between gap-3 border-b border-ink pb-2">
              <span className="display text-[2rem]">Still to do</span>
              <span className="text-sm text-ink/75">{pending.length} {pending.length === 1 ? 'step' : 'steps'}, {ahead.length} {ahead.length === 1 ? 'milestone' : 'milestones'}</span>
            </h2>

            {current
              ? <article aria-labelledby="next" className="mt-6 rounded-lg border border-ink/15 bg-white p-5 lg:p-6">
                  <p className="text-sm font-semibold text-brass-ink">{did === 0 ? 'Your plan puts this first' : 'Your next step'}</p>
                  <h3 id="next" tabIndex={-1} className="display mt-2 scroll-mt-24 text-[1.9rem] outline-none">{current.plain ?? current.title}</h3>
                  <p className="mt-3 leading-relaxed text-ink/80">In your plan's words: {current.action.replace(/\.$/, '')}.</p>
                  {current.how && <p className="mt-3 text-[0.9375rem] leading-relaxed"><span className="font-semibold">How: </span>{current.how}</p>}
                  {current.impact && <p className="mt-4 text-[0.9375rem]"><span className="font-semibold tabular-nums">{current.impact.amount}</span> {current.impact.text}.</p>}
                  {did === 0
                    ? <>
                        <p className="mt-4 text-[0.9375rem] font-semibold">{gainText(current)}</p>
                        {current.score_after > current.score_before && <Scale value={current.score_after} from={current.score_before} className="mt-3" />}
                      </>
                    : <p className="mt-4 text-[0.9375rem] font-semibold">Your plan counts it together with the step{did > 1 ? 's' : ''} you've done.</p>}
                  <div className="mt-6 space-y-3">
                    <button onClick={() => markDone(current)} className={primary}>{current.decide ? "Yes, I've agreed it with my advisor" : "Yes, it's done"}</button>
                    {asked
                      ? <p role="status" className="flex min-h-12 items-center text-[0.9375rem] text-ink/80">We'll remind you in {asked}.</p>
                      : <button onClick={remindLater} className={secondary}>Not yet: remind me next month</button>}
                    <AskAbout m={current} asked={askedAbout(current)} onAsk={askAdvisor} base={base} />
                  </div>
                </article>
              : <div className="mt-6 rounded-lg border border-ink/15 bg-white p-5">
                  {/* the end of the steps is a recap and a reason to talk to the advisor, not a dead end */}
                  <h3 id="next" tabIndex={-1} className="display text-[1.75rem] outline-none">Every step in your plan is done</h3>
                  <ul className="mt-4 space-y-3 border-l-2 border-brass pl-4 text-[0.9375rem] leading-snug">
                    {score > data.family.score && <li><span className="font-semibold tabular-nums">{data.family.score} to at least {score}</span> on your plan's health score</li>}
                    {moves.map((m) => m.impact && <li key={m.title}><span className="font-semibold tabular-nums">{m.impact.amount}</span> {m.impact.text}</li>)}
                  </ul>
                  {generalAsked
                    ? <p role="status" className="mt-5 flex min-h-12 items-center gap-2 font-semibold"><Check ring={false} className="size-5 flex-none text-brass-ink" />Sent.&nbsp;<Link to={`${base}/advisor`} className="underline decoration-ink/40 underline-offset-4">See it in Advisor</Link></p>
                    : <button onClick={askNext} className={`mt-5 ${primary}`}>Ask my advisor what comes next</button>}
                </div>}

            {later.length > 0 && <>
              <h3 className="mt-8 font-semibold">After that</h3>
              <ol className="mt-2 divide-y divide-ink/15 border-y border-ink/15">
                {later.map((m) => (
                  <li key={m.title}>
                    <details className="group">
                      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden">
                        <span>{m.plain ?? m.title}</span>
                        <svg viewBox="0 0 24 24" className="size-4 flex-none transition-transform group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
                      </summary>
                      <div className="pb-4">
                        <p className="leading-relaxed text-ink/80">In your plan's words: {m.action.replace(/\.$/, '')}.</p>
                        {m.how && <p className="mt-2 text-[0.9375rem] leading-relaxed"><span className="font-semibold">How: </span>{m.how}</p>}
                        {m.impact && <p className="mt-2 text-[0.9375rem]"><span className="font-semibold tabular-nums">{m.impact.amount}</span> {m.impact.text}.</p>}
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

            {months != null && target && !cushionMet && (
              <div className="mt-8 border-l-2 border-signal-ink pl-4">
                <h3 className="font-semibold">Build your cash cushion</h3>
                <p className="mt-1 text-[0.9375rem] leading-relaxed text-ink/80">
                  You have <span className="font-semibold tabular-nums text-ink">{months} months</span> of essential spending in cash. Your plan recommends {target[0]} to {target[1]} months.
                </p>
              </div>
            )}

            {ahead.length > 0 && <>
              <h3 className="mt-8 font-semibold">Coming up in your plan</h3>
              <ol className="mt-2 divide-y divide-ink/15 border-y border-ink/15">
                {ahead.map((g) => (
                  <li key={g.label} className="grid grid-cols-[4.5rem_1fr] gap-4 py-3.5">
                    <span><span className="display block text-[1.6rem] leading-none tabular-nums">{g.year}</span><span className="mt-1 block text-sm text-ink/75">{years(g.year - year)}</span></span>
                    <span>
                      <span className="block font-semibold">{g.label}</span>
                      {g.amount != null && <span className="block text-[0.9375rem] text-ink/80"><span className="tabular-nums">{usd(g.amount)}</span> {g.of}, in your plan</span>}
                      {g.note && <span className="block text-[0.9375rem] text-ink/80">{g.note.charAt(0).toUpperCase() + g.note.slice(1)}</span>}
                    </span>
                  </li>
                ))}
              </ol>
            </>}
          </section>

          <section aria-labelledby="done">
            <h2 id="done" className="flex items-baseline justify-between gap-3 border-b border-ink pb-2">
              <span className="display text-[2rem]">Done</span>
              <span className="text-sm text-ink/75">{did} of {moves.length} steps</span>
            </h2>
            {finished.length === 0 && reached.length === 0 && !cushionMet && (
              <p className="mt-6 leading-relaxed text-ink/80">Nothing here yet. When you mark a step done, it moves here, and your advisor sees it.</p>
            )}
            {finished.length > 0 && (
              <ul className="mt-4 divide-y divide-ink/15">
                {finished.map((m) => {
                  const e = doneBy(events, m.title)
                  const mine = !e || e.person === person // a step marked on this page is this person's until the events are read again
                  const who = mine ? 'You' : partner ?? 'Your household'
                  return (
                    <li key={m.title} className="flex items-start gap-3 py-4">
                      <Check ring={false} className="mt-0.5 size-6 flex-none text-brass-ink" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{m.plain ?? m.title}</p>
                        <p className="mt-0.5 text-sm text-ink/75">{who} marked it done{e ? ` on ${day(e.created_at)}` : ' today'}</p>
                        {m.impact && <p className="mt-1.5 text-[0.9375rem]"><span className="font-semibold tabular-nums">{m.impact.amount}</span> {m.impact.text}</p>}
                      </div>
                      {mine && <button onClick={() => undo(m)} aria-label={`Undo: ${m.plain ?? m.title}`} className="min-h-11 flex-none px-2 text-sm text-ink/75 underline decoration-ink/40 underline-offset-4">Undo</button>}
                    </li>
                  )
                })}
              </ul>
            )}
            {cushionMet && (
              <div className={`flex items-start gap-3 py-4 ${finished.length ? 'border-t border-ink/15' : 'mt-2'}`}>
                <Check ring={false} className="mt-0.5 size-6 flex-none text-brass-ink" />
                <div>
                  <p className="font-semibold">Your cash cushion is in place</p>
                  <p className="mt-0.5 text-[0.9375rem] text-ink/80"><span className="tabular-nums">{months} months</span> of essential spending in cash. Your plan recommends {target[0]} to {target[1]} months.</p>
                </div>
              </div>
            )}
            {reached.length > 0 && <>
              <h3 className="mt-8 font-semibold">Reached or under way</h3>
              <ul className="mt-2 divide-y divide-ink/15 border-y border-ink/15">
                {reached.map((g) => (
                  <li key={g.label} className="grid grid-cols-[4.5rem_1fr] gap-4 py-3.5">
                    <span><span className="display block text-[1.6rem] leading-none tabular-nums">{g.year}</span><span className="mt-1 block text-sm text-ink/75">{g.year === year ? 'This year' : 'Under way'}</span></span>
                    <span>
                      <span className="block font-semibold">{g.label}</span>
                      {g.amount != null && <span className="block text-[0.9375rem] text-ink/80"><span className="tabular-nums">{usd(g.amount)}</span> {g.of}, in your plan</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </>}
          </section>
        </div>

        {partner && <Together family={family} person={person} partner={partner} events={events} moves={moves} done={done} />}

        <AnimatePresence>
          {cheer && <Celebration cheer={cheer} did={did} total={moves.length} left={pending.length} partner={partner} told={told}
            onTell={tell} onClose={close} onUndo={() => undo(cheer)} />}
        </AnimatePresence>
      </Site>
    </MotionConfig>
  )
}
