// The Coach: an AI that explains the plan in plain words. Anything that is a decision goes to the advisor.
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { flag, logEvent } from './shared.jsx'
import { Site, PageHead, Icon } from './Nav.jsx'
import { usePlan, advisorThread } from './person.js'

// Questions to start from, so nobody faces an empty chat. The first depends on the card they came from.
const STARTERS = {
  how: 'What is holding my score down?',
  tension: 'What happens if I pick the other path?',
  step: 'How do I actually do this step?',
  gain: 'Why does my score change with this step?',
}
const COMMON = ['What should I do first, and why?', 'What happens if I do nothing this year?']

// The chat so far, from the events: each Coach answer that says "ask your advisor" keeps the question it answered,
// so it can still be sent on.
const history = (events, person) => {
  const rows = events.filter((e) => e.person === person && (e.type === 'chat_user' || e.type === 'chat_coach'))
  return rows.map((e, k) => ({
    me: e.type === 'chat_user', text: e.payload?.label, advisor: e.payload?.advisor,
    question: e.type === 'chat_coach' && rows[k - 1]?.type === 'chat_user' ? rows[k - 1].payload?.label : undefined,
  }))
}

function Chat({ family, person, events, base }) {
  const [params] = useSearchParams()
  const about = params.get('about') || undefined
  const [log, setLog] = useState(() => history(events, person))
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [sent, setSent] = useState(() => advisorThread(events, person).map((t) => t.q))
  const end = useRef(null)
  const input = useRef(null)
  // keep the latest message in view
  useEffect(() => {
    if (log.length || busy) end.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [log.length, busy])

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
    input.current?.focus()
  }
  const toAdvisor = async (question) => {
    const r = await logEvent(family, person, 'advisor_request', { label: question }).catch(() => null)
    if (r?.ok) setSent((s) => [...s, question])
    else setError('Your question did not reach your advisor. Try again in a moment.')
  }
  const starters = [STARTERS[about], ...COMMON].filter(Boolean)

  return (
    <section aria-label="Chat with your Coach" className="flex min-h-[50dvh] flex-col">
      <ul className="space-y-3" aria-live="polite">
        {log.map((m, k) => (
          <li key={k} className={m.me
            ? 'ml-10 rounded-xl rounded-br-sm bg-ink px-4 py-3 leading-relaxed text-mist sm:ml-24'
            : 'mr-6 rounded-xl rounded-bl-sm border border-ink/15 bg-white px-4 py-3 leading-relaxed sm:mr-16'}>
            <p className="sr-only">{m.me ? 'You:' : 'Your Coach:'}</p>
            <p className="whitespace-pre-line">{m.text}</p>
            {m.advisor && m.question && (sent.includes(m.question)
              ? <p className="mt-3 border-t border-ink/15 pt-3 text-sm"><span className="font-semibold">Sent to your advisor.</span> <Link to={`${base}/advisor`} className="underline decoration-ink/40 underline-offset-4">See the answer in Advisor</Link></p>
              : <button onClick={() => toAdvisor(m.question)} className="mt-3 min-h-11 rounded-md border border-ink/40 px-4 text-sm font-semibold">Send this question to my advisor</button>)}
          </li>
        ))}
        {busy && <li className="mr-6 rounded-xl rounded-bl-sm border border-ink/15 bg-white px-4 py-3 text-ink/75">Reading your plan</li>}
      </ul>

      {log.length === 0 && !busy && <>
        <p className="font-semibold">Start from a question</p>
        <ul className="mt-2 border-t border-ink/15">
          {starters.map((q) => <li key={q} className="border-b border-ink/15"><button onClick={() => ask(q)} className="flex min-h-12 w-full items-center justify-between gap-3 py-3 text-left">{q}<span aria-hidden className="text-ink/60">→</span></button></li>)}
        </ul>
      </>}
      <div ref={end} />

      {/* the composer stays in reach: above the tab bar on a phone, at the bottom of the window on a desk */}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] mt-auto bg-mist pb-3 pt-4 lg:bottom-0 lg:pb-6">
        {error && <p role="alert" className="mb-3 font-semibold text-signal-ink">{error}</p>}
        <form onSubmit={(e) => { e.preventDefault(); ask(text) }} className="flex gap-2">
          <label className="sr-only" htmlFor="coach-q">Your question</label>
          <input id="coach-q" ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Ask about your plan"
            className="min-h-12 min-w-0 flex-1 rounded-md border border-ink/30 bg-white px-4 placeholder:text-ink/60" />
          <button disabled={busy || !text.trim()} className="min-h-12 rounded-md bg-ink px-5 font-semibold text-mist disabled:opacity-40">Send</button>
        </form>
      </div>
    </section>
  )
}

export default function CoachPage() {
  const { family, person, data, events } = usePlan()
  if (!data?.person || !events) return <Site data={data} events={events} />
  const base = `/f/${family}/${person}`
  const listenKey = `yfs.listenSeen.${family}.${person}`
  const side = 'flex h-full min-h-12 items-center gap-3 rounded-md border border-ink/15 bg-white px-3 py-2.5 hover:border-ink/40 lg:px-4 lg:py-3'
  return (
    <Site data={data} events={events}>
      <PageHead title="Your Coach">An AI that explains your plan in plain words, using only your plan's figures. Decisions stay with you and your advisor.</PageHead>
      <div className="mt-6 grid gap-x-14 gap-y-6 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 lg:max-w-3xl"><Chat family={family} person={person} events={events} base={base} /></div>
        {/* other ways to understand the plan: beside the chat on a desk, above it on a phone */}
        <aside aria-label="Other ways to understand your plan" className="order-first lg:order-none">
          <ul className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            <li><Link to={`${base}/voice`} onClick={() => flag.set(listenKey)} className={side}>
              <Icon name="listen" className="size-5 flex-none text-brass-ink" />
              <span className="min-w-0 flex-1"><span className="block font-semibold">Listen instead{!flag.get(listenKey) && <span className="ml-1.5 rounded-sm bg-brass px-1.5 py-0.5 text-xs text-ink">New</span>}</span><span className="hidden text-sm text-ink/75 lg:block">Your plan explained out loud</span></span>
            </Link></li>
            {data.family.report && <li><a href={`/api/report/${family}`} target="_blank" rel="noreferrer" className={side}>
              <Icon name="doc" className="size-5 flex-none text-brass-ink" />
              <span className="min-w-0 flex-1"><span className="block font-semibold">Full plan<span className="font-normal text-ink/75"> (PDF)</span></span><span className="hidden text-sm text-ink/75 lg:block">Opens in a new tab</span></span>
            </a></li>}
            <li className="hidden lg:block"><Link to={`${base}/advisor`} className={side}>
              <Icon name="advisor" className="size-5 flex-none text-brass-ink" />
              <span className="min-w-0 flex-1"><span className="block font-semibold">A decision to make?</span><span className="block text-sm text-ink/75">Ask your advisor</span></span>
            </Link></li>
          </ul>
        </aside>
      </div>
    </Site>
  )
}
