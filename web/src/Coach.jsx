import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence, MotionConfig } from 'motion/react'
import { useApi, logEvent, ScoreRise } from './shared.jsx'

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
    <section ref={box} className="mt-10 scroll-mt-6" aria-label="Your Coach">
      <h2 className="display text-3xl">Ask your Coach</h2>
      <p className="mt-2">It explains your plan in plain words. Decisions stay with you and your advisor.</p>

      <ul className="mt-4 space-y-3" aria-live="polite">
        {log.map((m, k) => (
          <li key={k} className={m.me ? 'ml-10 rounded-3xl rounded-br-md bg-midnight px-4 py-3 text-paper' : 'mr-10 rounded-3xl rounded-bl-md bg-sky/50 px-4 py-3'}>
            <p>{m.text}</p>
            {m.advisor && m.question && (sent.includes(m.question)
              ? <p className="mt-2 font-semibold">Sent to your advisor.</p>
              : <button onClick={() => toAdvisor(m.question)} className="mt-2 rounded-full bg-midnight px-4 py-2 font-semibold text-paper">Send this question to my advisor</button>)}
          </li>
        ))}
        {busy && <li className="mr-10 rounded-3xl rounded-bl-md bg-sky/50 px-4 py-3">Reading your plan…</li>}
      </ul>

      {log.length === 0 && <div className="mt-4 flex flex-col items-start gap-2">
        {starters.map((q) => <button key={q} onClick={() => ask(q)} className="rounded-full border border-midnight/40 px-4 py-2 text-left">{q}</button>)}
      </div>}

      {error && <p role="alert" className="mt-3 font-semibold text-rose">{error}</p>}
      <form onSubmit={(e) => { e.preventDefault(); ask(text) }} className="mt-4 flex gap-2">
        <label className="sr-only" htmlFor="coach-q">Your question</label>
        <input id="coach-q" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Ask about your plan"
          className="min-w-0 flex-1 rounded-full border border-midnight/40 bg-white px-4 py-3" />
        <button disabled={busy || !text.trim()} className="rounded-full bg-midnight px-5 py-3 font-semibold text-paper disabled:opacity-40">Send</button>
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
  if (!data || !events) return null
  const moves = data.family.moves
  // steps belong to the family: either partner can mark one done
  const done = new Set([...events.filter((e) => e.type === 'step_done').map((e) => e.payload?.label), ...justDone])
  const current = moves.find((m) => !done.has(m.title))
  const left = moves.filter((m) => !done.has(m.title)).length
  const markDone = (m) => {
    logEvent(family, person, 'step_done', { label: m.title })
    setJustDone((d) => [...d, m.title])
    setCheer(m)
  }

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative mx-auto min-h-dvh max-w-md bg-paper px-6 py-10 text-midnight">
        <h1 className="display text-5xl">{current ? 'Your next step' : 'You did every step in your plan'}</h1>
        <p className="mt-3 text-lg">
          {current ? `${left} of ${moves.length} ${left === 1 ? 'step' : 'steps'} left, ${data.person.name}.` : 'Your advisor can see it. Talk to them about what comes after.'}
        </p>

        {current && (
          <section className="mt-8 rounded-[2rem] bg-apricot p-6">
            <h2 className="display text-3xl">{current.plain ?? current.title}</h2>
            <p className="mt-3 text-lg leading-snug">In your plan's words: {current.action}.</p>
            <p className="mt-3 font-semibold">{gainText(current)}</p>
            <p className="mt-6 font-semibold">Have you done it?</p>
            <button onClick={() => markDone(current)} className="mt-2 w-full rounded-full bg-midnight py-3 font-semibold text-paper">Yes, it's done</button>
          </section>
        )}

        <ol className="mt-8 divide-y divide-midnight/15 border-y border-midnight/15">
          {moves.map((m, k) => (
            <li key={m.title} className={`flex gap-3 py-4 ${m === current ? 'font-semibold' : done.has(m.title) ? '' : 'opacity-50'}`}>
              <span className="w-6 tabular-nums">{k + 1}.</span>
              <span className="flex-1">{m.plain ?? m.title}</span>
              <span>{done.has(m.title) ? 'Done' : m === current ? 'Now' : 'Later'}</span>
            </li>
          ))}
        </ol>

        <Chat family={family} person={person} events={events} />

        <Link className="mt-8 inline-block underline underline-offset-4" to={`/f/${family}/${person}/story`}>See your story again</Link>

        <AnimatePresence>
          {cheer && (
            <motion.div role="dialog" aria-label="Step done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-30 mx-auto flex max-w-md flex-col justify-between overflow-clip bg-daylight px-6 py-10 text-midnight">
              <motion.div aria-hidden initial={{ top: '70%' }} animate={{ top: '8%' }} transition={{ duration: 1.4, ease: 'easeOut' }}
                className="absolute -right-24 aspect-square w-80 rounded-full bg-[#fff0a8]" />
              <div className="relative">
                <h2 className="display text-5xl">Done: {(cheer.plain ?? cheer.title).toLowerCase()}</h2>
                {cheer.score_after > cheer.score_before
                  ? <><p className="display mt-8 text-[5.5rem]"><ScoreRise from={cheer.score_before} to={cheer.score_after} /></p>
                      <p className="text-lg">Your plan's health score for this step. Before it was {cheer.score_before}.</p></>
                  : <p className="mt-6 text-lg">This one protects your family. Your plan counts it toward your score together with your other steps.</p>}
              </div>
              <button onClick={() => setCheer(null)} className="relative rounded-full bg-midnight py-3 font-semibold text-paper">
                {left > 0 ? 'See your next step' : 'Back to your plan'}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </MotionConfig>
  )
}
