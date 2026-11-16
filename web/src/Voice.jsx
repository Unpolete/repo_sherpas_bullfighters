import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.div>, which this lint setup does not see
import { useApi, logEvent, ThemeToggle } from './shared.jsx'
import { usd } from './wrapped/plan.js'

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
            <rect width="375" height="812" fill="var(--color-ink)" />
            <path d="M0 520 C90 470 170 500 240 470 S340 430 375 450 V812 H0Z" style={{ fill: 'color-mix(in srgb, var(--color-ink) 88%, var(--color-brass))' }} />
            <path d="M0 600 C110 560 200 610 290 570 S360 548 375 556 V812 H0Z" fill="var(--color-paper)" opacity=".18" />
            <path d="M0 680 C120 650 230 700 375 660 V812 H0Z" fill="var(--color-shade)" />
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

// The technical sheet: the figures the recorded voice reads, as one card over the photo.
// Each line brightens as the narration reaches it; with the sound off it still reads as one sheet of the plan.
// Every number on it comes from the story the plan built, never from the audio itself.
function TechSheet({ data, frac }) {
  const c = Object.fromEntries(data.person.cards.map((k) => [k.type, k]))
  const { worth, money, goals, how, step, gain } = c
  const rows = [
    worth && { at: 0.02, label: 'You own', value: usd(worth.assets), sub: worth.debts > 0 ? `and owe ${usd(worth.debts)}` : 'and owe nothing' },
    worth && { at: 0.05, label: "What's yours", value: usd(worth.net_worth), brass: true },
    money && { at: 0.16, label: 'Comes in each year', value: usd(money.income), sub: money.left >= 0 ? `${usd(money.left)} to spare` : `${usd(-money.left)} short` },
    goals?.cushion_months != null && { at: 0.24, label: 'Cash covers', value: `${goals.cushion_months} months` },
    ...(goals?.items ?? []).slice(0, 5).map((g, k) => ({ at: 0.3 + k * 0.045, label: g.label, value: String(g.year), small: true })),
    how && { at: 0.56, label: 'Health score', value: `${how.score} / 100`, sub: how.band },
    step && { at: 0.72, label: 'First step', value: step.move_plain ?? step.move, sub: gain && gain.score_after > gain.score_before ? `score ${gain.score_before} to ${gain.score_after}` : null, brass: true },
  ].filter(Boolean)
  return (
    <figure aria-label="The figures in your plan, as the voice reads them" className="rounded-lg border border-mist/25 bg-ink/55 px-4 py-2 backdrop-blur-sm">
      {rows.map((r) => (
        <div key={r.label} className={`flex items-baseline justify-between gap-3 border-b border-mist/10 py-1.5 transition-opacity duration-500 last:border-0 ${frac >= r.at ? 'opacity-100' : 'opacity-20'}`}>
          <span className={`${r.small ? 'text-[0.8125rem]' : 'text-sm'} text-mist/80`}>{r.label}</span>
          <span className="text-right">
            <span className={`font-semibold tabular-nums ${r.small ? 'text-[0.8125rem]' : ''} ${r.brass ? 'text-brass' : ''}`}>{r.value}</span>
            {r.sub && <span className="block text-xs text-mist/70">{r.sub}</span>}
          </span>
        </div>
      ))}
    </figure>
  )
}

// The talking mode: the Coach explains the part of the plan they were on, out loud, over a photo, and answers by voice.
// Every reply is the same Coach as the chat (same plan, same figure guard); the caption shows what is said.
// The first explanation is a recorded minute per person, read by a studio voice (made with ElevenLabs; the scripts,
// built only from each plan's own figures, are in assets/narration.md). Files: web/public/audio/<family>/<person>.mp3.
// When the file is missing the live Coach explains instead, exactly as before.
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

  // the recorded minute: none (no file), ready, playing, done
  const [narr, setNarr] = useState('none')
  const [frac, setFrac] = useState(0)
  const tape = useRef(null)
  // From a card's "Listen" (?about=<card>), its own recording comes first: web/public/audio/<family>/<person>/<card>.mp3
  // (scripts in assets/narration-cards.md). Without one, the person's recorded minute; without that, the live Coach.
  const [card, setCard] = useState(false) // true while the tape is the card's own recording
  useEffect(() => {
    const tapes = [about && `/audio/${family}/${person}/${encodeURIComponent(about)}.mp3`, `/audio/${family}/${person}.mp3`].filter(Boolean)
    let el, gone = false
    const load = (k) => {
      el = new Audio(tapes[k])
      el.preload = 'auto'
      setCard(Boolean(about) && k === 0)
      el.addEventListener('error', () => { if (!gone && k + 1 < tapes.length) { el.removeAttribute('src'); load(k + 1) } }, { once: true })
      el.addEventListener('canplaythrough', () => setNarr((s) => (s === 'none' ? 'ready' : s)), { once: true })
      el.addEventListener('timeupdate', () => { if (el.duration) setFrac(el.currentTime / el.duration) })
      el.addEventListener('ended', () => { setNarr('done'); setState('idle') })
      tape.current = el
    }
    load(0)
    return () => { gone = true; el.pause(); el.removeAttribute('src') }
  }, [family, person, about])
  const playTape = () => {
    if (!tape.current) return
    if (canSpeak) speechSynthesis.cancel()
    tape.current.currentTime = 0
    setFrac(0); setNarr('playing'); setState('speaking')
    tape.current.play().catch(() => { setNarr('none'); ask(opener) })
  }

  // The Coach's answer in the studio voice when the server offers one (ElevenLabs through our backend: no key here);
  // if it is off, fails or is slow to start, the browser's own voice reads the same words.
  const studio = useRef(null)
  useEffect(() => () => studio.current?.pause(), [])
  const say = (text, id) => {
    if (!id) return speak(text)
    if (canSpeak) speechSynthesis.cancel()
    studio.current?.pause()
    const el = new Audio(`/api/speak/${id}`)
    studio.current = el
    let fell = false
    const fallback = () => { if (!fell && studio.current === el) { fell = true; el.pause(); speak(text) } }
    el.addEventListener('ended', () => { if (studio.current === el) setState('idle') })
    el.addEventListener('error', fallback, { once: true })
    setState('speaking')
    el.play().catch(fallback)
  }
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
      setSaid({ q, a: out.reply, advisor: out.advisor, speech: out.speech })
      say(out.reply, out.speech)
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
  const stop = () => {
    if (canSpeak) speechSynthesis.cancel()
    ear.current?.abort()
    studio.current?.pause()
    if (tape.current && !tape.current.paused) { tape.current.pause(); setNarr('done') }
    setState('idle')
  }

  if (!data) return null
  const opener = OPENERS[about] ?? OPENER
  const sheet = narr === 'playing' || (narr === 'done' && !said)
  const status = { idle: said?.a || narr === 'done' ? 'Ask anything else about your plan' : `Your plan, explained out loud, ${data.person.name}`, thinking: 'Reading your plan', speaking: 'Your Coach is speaking', listening: 'Listening' }[state]

  return (
    <MotionConfig reducedMotion="user">
      <main data-sky="dark" className="relative mx-auto flex h-dvh max-w-md flex-col overflow-hidden px-6 pb-6 pt-5 text-mist">
        <Backdrop family={family} />
        <header className="relative flex items-center justify-between gap-4">
          <Link to={`/f/${family}/${person}`} className="inline-flex min-h-11 items-center text-sm underline decoration-mist/50 underline-offset-4">Back to your plan</Link>
          <ThemeToggle className="ml-auto" />
          {state !== 'idle' && <button onClick={stop} className="min-h-11 rounded-md border border-mist/50 px-4 text-sm font-semibold">Stop</button>}
        </header>

        <section className="relative mt-6">
          <Presence state={state} />
          <p role="status" className="mt-6 text-center text-sm text-mist/85">{status}</p>
        </section>

        {/* captions: what was asked and what the Coach says, so it works with the sound off too */}
        <section aria-live="polite" className="relative mt-5 min-h-0 flex-1 overflow-y-auto">
          {/* the sheet's timing follows the recorded minute; a card's own recording shows it whole */}
          {sheet && <TechSheet data={data} frac={narr === 'done' || card ? 1 : frac} />}
          <AnimatePresence mode="wait">
            {sheet
              ? null
              : said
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
          {!said && narr !== 'done'
            ? <button onClick={() => (narr === 'ready' ? playTape() : ask(opener))} disabled={state === 'thinking' || narr === 'playing'} className="min-h-14 w-full rounded-md bg-brass text-lg font-semibold text-ink disabled:opacity-60">Explain it to me</button>
            : Recognition && <button onClick={listen} disabled={state === 'thinking' || state === 'listening'} className="min-h-14 w-full rounded-md bg-brass text-lg font-semibold text-ink disabled:opacity-60">
                {state === 'listening' ? 'Listening…' : 'Ask by voice'}
              </button>}
          {narr === 'done' && !said && state === 'idle' && <button onClick={playTape} className="min-h-12 w-full rounded-md border border-mist/50 font-semibold">Hear it again</button>}
          {said?.a && state === 'idle' && (canSpeak || said.speech) && <button onClick={() => say(said.a, said.speech)} className="min-h-12 w-full rounded-md border border-mist/50 font-semibold">Say it again</button>}
          {(said || narr === 'done') && (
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
