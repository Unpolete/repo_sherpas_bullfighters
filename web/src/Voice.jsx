import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.div>, which this lint setup does not see
import { useApi, logEvent } from './shared.jsx'

// What the Coach is first asked to say aloud, by the card the person swiped up on.
const OPENERS = {
  worth: 'Talk me through what we own and what we owe.',
  money: 'Talk me through where a year of our money goes.',
  goals: 'Talk me through the goals in our plan and when they come.',
  how: 'Talk me through where my plan stands and what holds it back.',
  years: 'Talk me through what my savings do over the years.',
  tension: 'Talk me through the choice between the two uses of our money.',
  step: 'Talk me through the first step and how I would actually do it.',
  gain: 'Talk me through what the first step changes.',
  couple: 'Talk me through the step we share as a couple.',
}
const OPENER = 'Talk me through my plan in a few sentences.'

// The browser's own voice and ears: no extra service, no extra key. Speech recognition is Chrome, Edge and Safari only.
const Recognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window
// A calm English voice when the device has one; the default voice otherwise.
const pickVoice = () => {
  const vs = speechSynthesis.getVoices().filter((v) => v.lang?.startsWith('en'))
  return vs.find((v) => /natural|google us english|samantha|aria|jenny/i.test(v.name)) ?? vs.find((v) => v.lang === 'en-US') ?? vs[0]
}

// Behind the voice: the family's photo when there is one (web/public/voice/<family>.jpg, or default.jpg for all),
// otherwise a cut-paper scene in the story's own palette, so the page never waits on an image.
function Backdrop({ family }) {
  const [src, setSrc] = useState(0)
  const photos = [`/voice/${family}.jpg`, '/voice/default.jpg']
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      {src < photos.length
        ? <img src={photos[src]} alt="" onError={() => setSrc((n) => n + 1)} className="h-full w-full object-cover" />
        : (
          <svg viewBox="0 0 375 812" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
            <rect width="375" height="812" fill="#102a2c" />
            <path d="M0 520 C90 470 170 500 240 470 S340 430 375 450 V812 H0Z" fill="#1d3b3d" />
            <path d="M0 600 C110 560 200 610 290 570 S360 548 375 556 V812 H0Z" fill="#d4ddd9" opacity=".18" />
            <path d="M0 680 C120 650 230 700 375 660 V812 H0Z" fill="#06191a" />
          </svg>
        )}
      {/* the scrim keeps every caption at 4.5:1 or better over any photo */}
      <div className="absolute inset-0 bg-gradient-to-b from-ink/55 via-ink/70 to-ink/95" />
    </div>
  )
}

// Rings that breathe while the Coach speaks and pulse while it listens: the one moving thing on the page.
function Presence({ state }) {
  const calm = useReducedMotion()
  const live = state === 'speaking' || state === 'listening'
  return (
    <div aria-hidden className="relative mx-auto size-40">
      {[0, 1, 2].map((k) => (
        <motion.span key={k} className={`absolute inset-0 rounded-full border-2 ${state === 'listening' ? 'border-mist' : 'border-brass'}`}
          animate={live && !calm ? { scale: [1, 1.35 + k * 0.12], opacity: [0.7, 0] } : { scale: 1, opacity: 0.35 - k * 0.1 }}
          transition={live && !calm ? { duration: 1.8, repeat: Infinity, delay: k * 0.5, ease: 'easeOut' } : { duration: 0.3 }} />
      ))}
      <span className={`absolute inset-6 rounded-full ${state === 'listening' ? 'bg-mist' : 'bg-brass'}`} />
    </div>
  )
}

// The talking mode: the Coach explains the part of the plan they were on, out loud, over a photo, and answers by voice.
// Every reply is the same Coach as the chat (same plan, same figure guard); the caption shows what is said.
export default function Voice() {
  const { family, person } = useParams()
  const [params] = useSearchParams()
  const about = params.get('about') || undefined
  const data = useApi(`/api/story/${family}/${person}`)
  const [state, setState] = useState('idle') // idle, thinking, speaking, listening
  const [said, setSaid] = useState(null) // { q, a, advisor }
  const [heard, setHeard] = useState('')
  const [typed, setTyped] = useState('')
  const [error, setError] = useState(null)
  const [sent, setSent] = useState(false)
  const ear = useRef(null)
  useEffect(() => () => { if (canSpeak) speechSynthesis.cancel(); ear.current?.abort() }, [])

  const speak = (text) => {
    if (!canSpeak) return setState('idle')
    speechSynthesis.cancel()
    const voice = pickVoice()
    // sentence by sentence: some browsers stop a single long utterance part way
    const parts = text.match(/[^.!?]+[.!?]*/g) ?? [text]
    parts.forEach((t, k) => {
      const u = new SpeechSynthesisUtterance(t.trim())
      if (voice) u.voice = voice
      u.lang = voice?.lang ?? 'en-US'
      u.rate = 0.98
      if (k === parts.length - 1) u.onend = () => setState('idle')
      u.onerror = () => setState('idle')
      speechSynthesis.speak(u)
    })
    setState('speaking')
  }
  const ask = async (q) => {
    if (!q.trim()) return
    setError(null); setSent(false); setState('thinking'); setSaid({ q, a: null })
    try {
      const r = await fetch('/api/coach', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ family, person, about, message: q, channel: 'voice' }) })
      if (!r.ok) throw new Error(r.status)
      const out = await r.json()
      setSaid({ q, a: out.reply, advisor: out.advisor })
      speak(out.reply)
    } catch {
      setState('idle')
      setError('Your Coach did not answer just now. Try again in a moment.')
    }
  }
  const listen = () => {
    if (!Recognition) return
    if (canSpeak) speechSynthesis.cancel()
    const rec = new Recognition()
    rec.lang = 'en-US'; rec.interimResults = true; rec.maxAlternatives = 1
    rec.onresult = (e) => {
      const t = [...e.results].map((x) => x[0].transcript).join(' ')
      setHeard(t)
      if (e.results[e.results.length - 1].isFinal) { rec.stop(); setHeard(''); ask(t) }
    }
    rec.onerror = (e) => { setState('idle'); if (e.error !== 'aborted' && e.error !== 'no-speech') setError('The microphone did not pick that up. Check it is allowed, or type your question.') }
    rec.onend = () => setState((s) => (s === 'listening' ? 'idle' : s))
    ear.current = rec
    setHeard(''); setState('listening')
    rec.start()
  }
  const stop = () => { if (canSpeak) speechSynthesis.cancel(); ear.current?.abort(); setState('idle') }

  if (!data) return null
  const opener = OPENERS[about] ?? OPENER
  const status = { idle: said?.a ? 'Ask anything else about your plan' : `Your plan, explained out loud, ${data.person.name}`, thinking: 'Reading your plan', speaking: 'Your Coach is speaking', listening: 'Listening' }[state]

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative mx-auto flex h-dvh max-w-md flex-col overflow-hidden px-6 pb-6 pt-5 text-mist">
        <Backdrop family={family} />
        <header className="relative flex items-center justify-between gap-4">
          <Link to={`/f/${family}/${person}/story`} className="inline-flex min-h-11 items-center text-sm underline decoration-mist/50 underline-offset-4">Back to your story</Link>
          {state !== 'idle' && <button onClick={stop} className="min-h-11 rounded-md border border-mist/50 px-4 text-sm font-semibold">Stop</button>}
        </header>

        <section className="relative mt-6">
          <Presence state={state} />
          <p role="status" className="mt-6 text-center text-sm text-mist/85">{status}</p>
        </section>

        {/* captions: what was asked and what the Coach says, so it works with the sound off too */}
        <section aria-live="polite" className="relative mt-5 min-h-0 flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            {said
              ? (
                <motion.div key={said.q} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <p className="text-sm text-mist/75">You asked: “{said.q}”</p>
                  {said.a && <p className="display mt-3 text-[1.3rem] leading-snug">{said.a}</p>}
                  {said.a && said.advisor && (sent
                    ? <p className="mt-4 text-sm font-semibold">Sent to your advisor</p>
                    : <button onClick={() => { logEvent(family, person, 'advisor_request', { label: said.q }); setSent(true) }}
                        className="mt-4 min-h-11 rounded-md border border-mist/50 px-4 text-sm font-semibold">Send this question to my advisor</button>)}
                </motion.div>
              )
              : <p key="hint" className="display text-center text-[1.6rem] leading-snug">“{opener}”</p>}
          </AnimatePresence>
          {heard && <p className="mt-4 text-center italic text-mist/85">{heard}</p>}
          {error && <p role="alert" className="mt-4 font-semibold text-signal">{error}</p>}
        </section>

        <footer className="relative mt-4 space-y-3">
          {!said
            ? <button onClick={() => ask(opener)} disabled={state === 'thinking'} className="min-h-14 w-full rounded-md bg-brass text-lg font-semibold text-ink disabled:opacity-60">Explain it to me</button>
            : Recognition && <button onClick={listen} disabled={state === 'thinking' || state === 'listening'} className="min-h-14 w-full rounded-md bg-brass text-lg font-semibold text-ink disabled:opacity-60">
                {state === 'listening' ? 'Listening…' : 'Ask by voice'}
              </button>}
          {said?.a && state === 'idle' && canSpeak && <button onClick={() => speak(said.a)} className="min-h-12 w-full rounded-md border border-mist/50 font-semibold">Say it again</button>}
          {said && (
            <form onSubmit={(e) => { e.preventDefault(); ask(typed); setTyped('') }} className="flex gap-2">
              <label className="sr-only" htmlFor="voice-q">Or type your question</label>
              <input id="voice-q" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={1000} placeholder={Recognition ? 'Or type it' : 'Type your question'}
                className="min-h-12 min-w-0 flex-1 rounded-md border border-mist/40 bg-ink/60 px-4 text-mist placeholder:text-mist/60" />
              <button disabled={!typed.trim() || state === 'thinking'} className="min-h-12 rounded-md border border-mist/50 px-4 font-semibold disabled:opacity-50">Ask</button>
            </form>
          )}
          {!canSpeak && <p className="text-sm text-mist/75">This browser cannot speak aloud: the answers show as text.</p>}
        </footer>
      </main>
    </MotionConfig>
  )
}
