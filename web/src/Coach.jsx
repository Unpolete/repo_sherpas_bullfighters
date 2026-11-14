import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence, MotionConfig } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.div>, which this lint setup does not see
import { useApi, logEvent, ScoreRise, Scale, Ring, Check } from './shared.jsx'

const gainText = (m) => m.score_after > m.score_before
  ? `Takes your health score from ${m.score_before} to ${m.score_after}.`
  : 'No change to your score on its own. It counts together with your other steps.'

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
    <section ref={box} className="mt-14 scroll-mt-6 border-t border-ink/15 pt-8" aria-label="Your Coach">
      <h2 className="display text-[2rem]">Ask your Coach</h2>
      <p className="mt-2 leading-relaxed text-ink/80">It explains your plan in plain words. Decisions stay with you and your advisor.</p>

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

// Part 2: the steps of the plan, one at a time, and the Coach.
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
  const askAdvisor = async (m) => { if (await post('/api/event', { person, type: 'advisor_request', payload: { label: `Help me with: ${(m.plain ?? m.title).toLowerCase()}` } })) setAskedAdvisor(m.title) }
  // the celebration's Undo: removes the "done" just logged and closes the celebration
  const undo = async (m) => {
    if (!(await post('/api/undo', { person, label: m.title }))) return
    setJustDone((d) => d.filter((t) => t !== m.title))
    setUndone((u) => [...u, m.title])
    setCheer(null)
  }

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative mx-auto min-h-dvh max-w-md bg-mist px-6 pb-12 pt-10 text-ink">
        <div className="flex items-start justify-between gap-5">
          <h1 className="display text-[2.6rem]">{current ? 'Your next step' : 'You did every step in your plan'}</h1>
          <Ring value={did} max={moves.length} size={64}>
            <span className="text-center text-xs leading-tight"><span className="display block text-xl tabular-nums">{did}/{moves.length}</span>done</span>
          </Ring>
        </div>
        {/* the ring already counts the steps: this line says what to do with them */}
        <p className="mt-3 leading-relaxed text-ink/80">
          {!current ? 'Your advisor can see it. Talk to them about what comes after.'
            : did === 0 ? `One at a time, ${data.person.name}. This is the one your plan puts first.` : `One at a time, ${data.person.name}. This is your plan's next step.`}
        </p>

        {current && (
          <section className="mt-8 border-l-2 border-brass pl-5">
            <h2 className="display text-[1.9rem]">{current.plain ?? current.title}</h2>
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
          </section>
        )}

        <h2 className="mt-12 text-sm font-semibold">Every step in your plan</h2>
        <ol className="mt-2 divide-y divide-ink/15 border-y border-ink/15">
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

        <Chat family={family} person={person} events={events} />

        <Link className="mt-10 inline-flex min-h-11 items-center underline decoration-ink/40 underline-offset-4" to={`/f/${family}/${person}/story`}>See your story again</Link>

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
