// The Coach: an AI that explains the plan in plain words. Anything that is a decision goes to the advisor.
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { logEvent } from './shared.jsx'
import { Site, PageHead, Mark } from './Nav.jsx'
import { usePlan, advisorThread, coachStarters, doneSteps } from './person.js'
import { Recognition, listenOnce, sayReply, stopSpeaking } from './voiceio.js'

// Questions to start from, so nobody faces an empty chat: the card they came from, if any, then questions built from
// their own plan (person.js coachStarters).
const STARTERS = {
  how: 'What is holding my score down?',
  tension: 'What happens if I pick the other path?',
  step: 'How do I actually do this step?',
  gain: 'Why does my score change with this step?',
}

// The chat so far, from the events: each Coach answer that says "ask your advisor" keeps the question it answered,
// so it can still be sent on.
const history = (events, person) => {
  const rows = events.filter((e) => e.person === person && (e.type === 'chat_user' || e.type === 'chat_coach'))
  return rows.map((e, k) => ({
    me: e.type === 'chat_user', text: e.payload?.label, advisor: e.payload?.advisor,
    question: e.type === 'chat_coach' && rows[k - 1]?.type === 'chat_user' ? rows[k - 1].payload?.label : undefined,
  }))
}

function Chat({ family, person, events, base, own, voiceAsk, onVoice }) {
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

  // spoken: the question was asked out loud, so the answer is written for the ear and read out loud too
  const ask = async (message, spoken = false) => {
    if (!message.trim() || busy) return
    setBusy(true); setError(null); setText('')
    setLog((l) => [...l, { me: true, text: message, spoken }])
    try {
      const r = await fetch('/api/coach', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ family, person, about, message, ...(spoken && { channel: 'voice' }) }) })
      if (!r.ok) throw new Error(r.status)
      const out = await r.json()
      setLog((l) => [...l, { me: false, text: out.reply, advisor: out.advisor, question: message, spoken, speech: out.speech }])
      if (spoken) { onVoice('speaking'); sayReply(out.reply, out.speech, () => onVoice('idle')) }
    } catch {
      setLog((l) => l.slice(0, -1)); setText(message)
      setError('Your Coach did not answer. Your question is still here: send it again in a moment.')
      if (spoken) onVoice('idle')
    }
    setBusy(false)
    if (!spoken) input.current?.focus()
  }
  // "Ask by voice": each press of the button (voiceAsk counts them) listens once, then asks what it heard
  const [heard, setHeard] = useState('')
  const stopEar = useRef(() => {})
  useEffect(() => {
    if (!voiceAsk) return
    stopSpeaking()
    setError(null); setHeard(''); onVoice('listening')
    stopEar.current = listenOnce({
      onHeard: setHeard,
      onDone: (t) => { setHeard(''); onVoice('thinking'); ask(t, true) },
      onFail: (why) => {
        setHeard(''); onVoice('idle')
        if (why === 'mic') setError('The microphone did not work. Check that this site may use it, or type your question.')
        else if (why === 'silence') setError('I did not hear a question. Press Ask by voice and speak after the tone of your browser.')
      },
    })
    return () => stopEar.current()
  }, [voiceAsk]) // eslint-disable-line react-hooks/exhaustive-deps -- one listen per press
  useEffect(() => () => stopSpeaking(), [])
  const toAdvisor = async (question) => {
    const r = await logEvent(family, person, 'advisor_request', { label: question }).catch(() => null)
    if (r?.ok) setSent((s) => [...s, question])
    else setError('Your question did not reach your advisor. Try again in a moment.')
  }
  const starters = [STARTERS[about], ...own].filter(Boolean).slice(0, 4)

  return (
    <section aria-label="Chat with your Coach" className="flex min-h-[50dvh] flex-col">
      <ul className="space-y-4" aria-live="polite">
        {log.map((m, k) => (
          <li key={k} className={m.me
            ? 'cut-ink ml-10 px-4 py-3 leading-relaxed sm:ml-24'
            : 'cut mr-6 px-4 py-3 leading-relaxed sm:mr-16'}>
            <p className="sr-only">{m.me ? 'You:' : 'Your Coach:'}</p>
            <p className="whitespace-pre-line">{m.text}</p>
            {!m.me && m.spoken && <button onClick={() => { onVoice('speaking'); sayReply(m.text, m.speech, () => onVoice('idle')) }} className="mt-2 text-sm underline decoration-ink/40 underline-offset-4">Say it again</button>}
            {m.advisor && m.question && (sent.includes(m.question)
              ? <p className="mt-3 border-t border-ink/15 pt-3 text-sm"><span className="font-semibold">Sent to your advisor.</span> <Link to={`${base}/advisor`} className="underline decoration-ink/40 underline-offset-4">See the answer in Advisor</Link></p>
              : <button onClick={() => toAdvisor(m.question)} className="btn-line mt-3 min-h-11 text-sm">Send this question to my advisor</button>)}
          </li>
        ))}
        {heard && <li className="cut-ink ml-10 px-4 py-3 italic leading-relaxed opacity-80 sm:ml-24">{heard}…</li>}
        {busy && <li className="mr-6 border border-dashed border-ink/40 px-4 py-3 text-ink/75 sm:mr-16">Reading your plan</li>}
      </ul>

      {/* nobody faces an empty chat: the Coach opens with a slip of questions it can answer from the plan */}
      {log.length === 0 && !busy && (
        <div className="flex items-start gap-4">
          <span className="mt-1 hidden sm:block"><Mark name="coach" on className="size-10" /></span>
          <div className="cut min-w-0 flex-1 px-5 pb-2 pt-4 sm:px-6">
            <p className="text-[0.9375rem] text-ink/80">Start from a question. I answer only from your plan.</p>
            <ul className="mt-2">
              {starters.map((q) => <li key={q} className="border-t border-ink/15 first:border-t-0"><button onClick={() => ask(q)} className="group flex min-h-13 w-full items-center justify-between gap-3 py-3 text-left">
                <span className="display text-[1.3rem] leading-snug italic group-hover:underline group-hover:decoration-ink/40 group-hover:underline-offset-4">{q}</span>
                <svg viewBox="0 0 24 24" className="size-5 flex-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </button></li>)}
            </ul>
          </div>
        </div>
      )}
      <div ref={end} />

      {/* the composer stays in reach: above the tab bar on a phone, at the bottom of the window on a desk */}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] sheet mt-auto border-t border-ink/15 pb-3 pt-4 lg:bottom-0 lg:pb-6">
        {error && <p role="alert" className="mb-3 font-semibold text-signal-ink">{error}</p>}
        <form onSubmit={(e) => { e.preventDefault(); ask(text) }} className="flex gap-2">
          <label className="sr-only" htmlFor="coach-q">Your question</label>
          <input id="coach-q" ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Ask about your plan"
            className="min-h-12 min-w-0 flex-1 rounded-sm border-[1.5px] border-ink/50 bg-stock px-4 placeholder:text-ink/65" />
          <button disabled={busy || !text.trim()} className="cut-ink btn-ink disabled:opacity-40 disabled:shadow-none">Send</button>
        </form>
      </div>
    </section>
  )
}

export default function CoachPage() {
  const { family, person, data, events } = usePlan()
  const [voice, setVoice] = useState('idle') // idle, listening, thinking, speaking
  const [voiceAsk, setVoiceAsk] = useState(0) // presses of "Ask by voice"
  if (!data?.person || !events) return <Site data={data} events={events} />
  const base = `/f/${family}/${person}`
  const own = coachStarters(data, events, person, doneSteps(events, person))
  const side = 'flex h-full min-h-12 items-center gap-3 px-3 py-2.5 lg:px-4 lg:py-3.5'
  const label = { idle: 'Ask by voice', listening: 'Listening… speak now', thinking: 'Reading your plan', speaking: 'Speaking… tap to stop' }[voice]
  const pressVoice = () => {
    if (voice === 'speaking') { stopSpeaking(); return setVoice('idle') }
    if (voice === 'idle') setVoiceAsk((n) => n + 1)
  }
  return (
    <Site data={data} events={events}>
      <PageHead title="Your Coach">An AI that explains your plan in plain words, using only your plan's figures. Decisions stay with you and your advisor.</PageHead>
      <div className="mt-6 grid gap-x-16 gap-y-6 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 lg:max-w-3xl"><Chat family={family} person={person} events={events} base={base} own={own} voiceAsk={voiceAsk} onVoice={setVoice} /></div>
        {/* other ways to understand the plan: beside the chat on a desk, above it on a phone */}
        <aside aria-label="Other ways to understand your plan" className="order-first lg:order-none">
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-1 lg:gap-4">
            {/* ask out loud, right here: the question lands in the chat and the answer is read out loud */}
            <li>{Recognition
              ? <button onClick={pressVoice} disabled={voice === 'thinking' || voice === 'listening'} aria-live="polite"
                  className={`${voice === 'idle' ? 'cut lift' : 'cut-ink'} ${side} w-full text-left disabled:cursor-wait`}>
                  <Mark name="mic" on={voice !== 'idle'} className={`size-6 lg:size-7 ${voice === 'listening' ? 'motion-safe:animate-pulse' : ''}`} />
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{label}</span><span className={`hidden text-sm lg:block ${voice === 'idle' ? 'text-ink/75' : 'opacity-80'}`}>{voice === 'idle' ? 'Speak your question, hear the answer' : 'The words also show in the chat'}</span></span>
                </button>
              : <p className={`cut ${side} text-ink/80`}>
                  <Mark name="mic" className="size-6 lg:size-7" />
                  <span className="min-w-0 flex-1"><span className="block font-semibold">Ask by voice</span><span className="block text-sm">Needs Chrome, Edge or Safari</span></span>
                </p>}</li>
            {data.family.report && <li><a href={`/api/report/${family}`} target="_blank" rel="noreferrer" className={`cut lift ${side}`}>
              <Mark name="doc" className="size-6 lg:size-7" />
              <span className="min-w-0 flex-1"><span className="block font-semibold">Full plan<span className="font-normal text-ink/75"> (PDF)</span></span><span className="hidden text-sm text-ink/75 lg:block">Opens in a new tab</span></span>
            </a></li>}
            <li className="hidden lg:block"><Link to={`${base}/advisor`} className={`border-t-[1.5px] border-ink ${side} mt-2 hover:bg-ink/[0.03]`}>
              <Mark name="advisor" className="size-7" />
              <span className="min-w-0 flex-1"><span className="block font-semibold">A decision to make?</span><span className="block text-sm text-ink/75">Ask your advisor</span></span>
            </Link></li>
          </ul>
        </aside>
      </div>
    </Site>
  )
}
