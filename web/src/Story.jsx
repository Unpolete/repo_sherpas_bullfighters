import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { motion, AnimatePresence, MotionConfig } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.main>, which this lint setup does not see
import { useApi, logEvent, ThemeToggle } from './shared.jsx'
import { tellFrame } from './Presentation.jsx'
import { Worth, Money, Worry, How, Years, Tension, Step, Gain, Couple, End } from './wrapped/cards.jsx'
import { usd, storyCards } from './wrapped/plan.js'

const INK = 'var(--color-ink)', MIST = 'var(--color-mist)' // Sherpas navy and white, through the theme tokens
// Two settings, not one colour per card: the deep base while the story is about where you stand,
// the light base once it turns to what you do about it. The cards themselves are in wrapped/cards.jsx.
const DARK = { bg: INK, fg: MIST, dark: true }, LIGHT = { bg: MIST, fg: INK, dark: false }
const SKY = {
  worth: { ...DARK, card: Worth }, // the cover: who the plan is for, and what they own and owe
  money: { ...DARK, card: Money },
  // goals: no card of their own any more; the years chart marks them and the hub shows the cash cushion
  worry: { ...DARK, card: Worry },
  how: { ...DARK, card: How },
  years: { ...DARK, card: Years },
  tension: { ...DARK, card: Tension },
  step: { ...LIGHT, card: Step },
  gain: { ...LIGHT, card: Gain },
  couple: { ...LIGHT, card: Couple },
  end: { ...DARK, card: End }, // the closing summary, back on the deep base
}
const button = 'flex min-h-12 flex-1 items-center justify-center rounded-md px-4 text-center font-semibold'
const tab = 'flex min-h-24 flex-col items-center justify-center gap-1 rounded-md border border-ink/25 px-2 py-3 text-center font-semibold leading-tight'
// Small drawn marks for the three ways in: a page, a voice, a speech bubble.
const mark = { viewBox: '0 0 24 24', className: 'mb-1 size-6', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
const Doc = () => <svg {...mark}><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M10 12h5M10 16h5" /></svg>
const Wave = () => <svg {...mark}><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" /></svg>
const Bubble = () => <svg {...mark}><path d="M4 5h16v11H9l-5 4z" /></svg>

// A card always fits above its buttons, whatever the phone and the browser's bars leave of the screen:
// laid out at its real height, as designed (charts that can shrink do), and if it still runs past it, scaled down
// just enough to fit, never below MIN so the text stays readable. Measured again when the card, its answers or the
// screen change, and shortly after, once fonts and data have arrived. No scrolling: on a phone a vertical swipe on
// a card opens Go deeper.
const MIN = 0.6
function Fit({ children, again }) {
  const outer = useRef(null), inner = useRef(null)
  useLayoutEffect(() => {
    const o = outer.current, n = inner.current
    const set = (W, H, k) => { n.style.width = `${W / k}px`; n.style.height = `${H / k}px`; n.style.transform = k < 1 ? `scale(${k})` : '' }
    const measure = () => {
      const W = o.clientWidth, H = o.clientHeight
      if (!W || !H) return
      set(W, H, 1)
      // How far the card runs past its space: past its foot, or inside it, where a part squeezed by the others
      // (a min-h-0 column) spills over the next piece, which does not show at the foot (the couple card, on a short
      // window). Measured at the layout size, before the scale.
      const over = () => {
        let d = n.scrollHeight - n.clientHeight
        for (const el of n.querySelectorAll('*')) {
          if (!(el instanceof HTMLElement) || !el.clientHeight) continue
          const spill = el.scrollHeight - el.clientHeight
          // a few pixels are drawn past their row on purpose (the zero tick under the money bars): only a real spill counts
          if (spill > d && spill > 6 && getComputedStyle(el).overflowY === 'visible') d = spill
        }
        return d
      }
      // scaling widens the lines, so text wraps less, but a chart drawn to the width stays as tall: settle in a few passes
      let k = 1
      for (let pass = 0, d = over(); pass < 8 && k > MIN && d > 1; pass++, d = over()) { k = Math.max(MIN, H / (H / k + d)); set(W, H, k) }
    }
    let frame = 0
    const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure) }
    measure()
    const ro = new ResizeObserver(soon)
    ro.observe(o)
    // the card's own content can change after it is shown (the couple card's answers arrive from the server)
    const mo = new MutationObserver(soon)
    mo.observe(n, { childList: true, subtree: true, characterData: true })
    const late = [setTimeout(measure, 400), setTimeout(measure, 1200)]
    document.fonts?.ready.then(measure)
    return () => { ro.disconnect(); mo.disconnect(); cancelAnimationFrame(frame); late.forEach(clearTimeout) }
  }, [again])
  return (
    // The scale makes the card its own layer, which would sit under the tap zones that move the story: the card layer
    // goes above them instead, but lets every tap through except on its own controls (see .fit-layer in index.css).
    <div ref={outer} className="fit-layer relative z-10 min-h-0 flex-1 overflow-x-visible overflow-y-clip">
      <div ref={inner} className="flex origin-top-left flex-col pt-9">{children}</div>
    </div>
  )
}

// Part 1: the Wrapped. Tap the right side for the next card, the left side to go back, swipe up for more detail.
export default function Story() {
  const { family, person } = useParams()
  const data = useApi(`/api/story/${family}/${person}`)
  const [i, setI] = useState(0)
  const [dir, setDir] = useState(1) // 1 forward, -1 back: which side the next card comes in from
  const late = useRef(data == null) // the story had to wait for its plan: its first card fades in, it does not pop
  const [worry, setWorry] = useState({ id: 'other' })
  const [path, setPath] = useState(null)
  const [sheet, setSheet] = useState(false)
  const swiped = useRef(false)
  const pull = useRef(null) // a pull-down starting on the open sheet
  const navigate = useNavigate()
  // Listen, from Go deeper: the card's own recording plays over the card itself (web/public/audio/<family>/<person>/<card>.mp3,
  // scripts in assets/narration-cards.md). Pause holds it where it is and Play goes on from there; moving to another card or leaving the story ends it.
  // Nothing plays by itself.
  const tape = useRef(null)
  const [playing, setPlaying] = useState(null) // the card type being explained, while its audio plays
  const [heard, setHeard] = useState(0) // 0..1, how far through it is
  const [paused, setPaused] = useState(false)
  const hush = () => { if (tape.current) { tape.current.pause(); tape.current.removeAttribute('src'); tape.current = null } setPlaying(null); setHeard(0); setPaused(false) }
  useEffect(() => hush, [i]) // another card, or leaving the story: stop
  const keys = useRef(null) // the latest key handler, so the listener below is added once
  // On a computer: right arrow (or space) for the next card, left arrow for the previous one, Escape closes Go deeper.
  // Ignored while typing in a field, so the arrows still move the cursor there.
  useEffect(() => {
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return
      keys.current?.(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // on a big screen, the page around the phone says which card this is
  useEffect(() => {
    if (!data?.person) return
    const shown = storyCards(data.person.cards), c = shown[i]
    tellFrame({ name: data.person.name, where: `Card ${i + 1} of ${shown.length}`, title: c.title ?? `Your story, ${data.person.name}` })
  }, [data, i])
  // while the plan is read: the story's own frame in the first card's colour, never an empty page in another colour
  if (!data) return <main data-sky="dark" style={{ backgroundColor: DARK.bg }} className="paper relative mx-auto h-dvh max-w-md" aria-busy="true" />
  const cards = storyCards(data.person.cards)
  const card = cards[i]
  const sky = SKY[card.type], Card = sky.card
  // The plan's own text arrives as "- " lines: one list item each.
  const detail = card.type === 'gain' ? data.family.moves
    : card.type === 'worth' ? [...card.own.map((g) => ({ ...g, owe: false })), ...card.owe.map((g) => ({ ...g, owe: true }))]
    : card.type !== 'tension' && card.detail ? card.detail.split(/^- /m).map((s) => s.trim()).filter(Boolean) : null
  // Swipe up to go deeper, from any card but the question: the plan's detail when the card has one,
  // and always the three ways in: the full PDF, the plan explained out loud, and the written Coach.
  const deeper = card.type !== 'worry'
  const go = (d) => {
    if (swiped.current) return void (swiped.current = false) // a swipe ends in a click on the tap zone: ignore it
    setDir(d < 0 ? -1 : 1)
    setI((n) => Math.min(cards.length - 1, Math.max(0, n + d)))
  }
  const listen = () => {
    hush()
    const type = card.type
    const el = new Audio(`/audio/${family}/${person}/${type}.mp3`)
    // no recording for this card: the listening page explains it instead, as before
    const elsewhere = () => { if (tape.current === el) { hush(); navigate(`/f/${family}/${person}/voice?about=${type}`) } }
    el.addEventListener('error', elsewhere, { once: true })
    el.addEventListener('timeupdate', () => { if (el.duration) setHeard(el.currentTime / el.duration) })
    el.addEventListener('ended', () => { if (tape.current === el) { tape.current = null; setPlaying(null); setHeard(0) } })
    tape.current = el
    setSheet(false); setPlaying(type); setHeard(0); setPaused(false)
    el.play().catch((err) => { if (err?.name !== 'AbortError') elsewhere() })
  }
  // pause keeps the place; play carries on from it
  const toggle = () => {
    const el = tape.current
    if (!el) return
    if (el.paused) { el.play().then(() => setPaused(false)).catch(() => {}) } else { el.pause(); setPaused(true) }
  }
  keys.current = (e) => {
    if (e.key === 'Escape' && playing) return hush()
    if (e.key === 'Escape' && sheet) return setSheet(false)
    if (sheet) return
    // the question card needs an answer before moving on; going back is always fine
    if ((e.key === 'ArrowRight' || (e.key === ' ' && e.target === document.body)) && card.type !== 'worry') { e.preventDefault(); go(1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) }
  }
  const onPanEnd = (_, info) => {
    if (Math.abs(info.offset.y) < 60 || Math.abs(info.offset.y) < Math.abs(info.offset.x)) return
    swiped.current = true
    setTimeout(() => (swiped.current = false), 300)
    if (deeper) setSheet(info.offset.y < 0)
  }
  // The open sheet scrolls its detail, so the browser keeps vertical moves that start on it and the pan above never
  // ends: pulling it down closes it, but only from its top, so a long detail still scrolls back up first.
  const sheetTouch = {
    onTouchStart: (e) => { pull.current = { y: e.touches[0].clientY, x: e.touches[0].clientX, top: e.currentTarget.scrollTop <= 0 } },
    onTouchEnd: (e) => {
      const p = pull.current, t = e.changedTouches[0]
      pull.current = null
      if (p?.top && t.clientY - p.y > 70 && t.clientY - p.y > Math.abs(t.clientX - p.x)) setSheet(false)
    },
  }

  return (
    <MotionConfig reducedMotion="user">
      {/* The page colour is a CSS transition, not a JS animation: in light or dark mode the theme swaps the colour tokens
          the instant the card's sky changes, and an animation started from the token's old reading flashed the other
          colour for a frame. A CSS transition always starts from the colour actually on screen. */}
      <motion.main onPanEnd={onPanEnd} style={{ backgroundColor: sky.bg, color: sky.fg }}
        data-card={card.type} data-sky={sky.dark ? 'dark' : 'light'} className="paper relative mx-auto flex h-dvh max-w-md touch-pan-x flex-col overflow-clip px-6 pb-6 pt-4 transition-colors duration-500 ease-out motion-reduce:transition-none">
        <div className="relative z-10 flex items-center gap-2">
          <div className="flex flex-1 gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={cards.length} aria-valuenow={i + 1} aria-label="Story progress">
            {cards.map((_, k) => <div key={k} className={`h-0.5 flex-1 bg-current ${k <= i ? '' : 'opacity-25'}`} />)}
          </div>
          <ThemeToggle className="-my-4" />
          {/* out of the story, back to the person's plan */}
          <Link to={`/f/${family}/${person}`} aria-label="Close the story and go to your plan" className="-mr-3 -my-4 flex size-11 flex-none items-center justify-center">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
          </Link>
        </div>

        {/* One card leaves, the next comes in from the side you are moving to: a short slide with the fade, never a jump.
            The leaving card keeps its own sky, so its colours stay its own while it fades instead of flipping at once. */}
        <AnimatePresence mode="wait" initial={late.current} custom={dir}>
          <motion.div key={i} custom={dir} data-sky={sky.dark ? 'dark' : 'light'}
            variants={{ in: (d) => ({ opacity: 0, x: 18 * d }), on: { opacity: 1, x: 0 }, out: (d) => ({ opacity: 0, x: -18 * d }) }}
            initial="in" animate="on" exit="out" transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
            className="relative flex min-h-0 flex-1 flex-col">
            <Fit again={`${i}|${worry.id}|${path}`}>
              <Card card={card} data={data} family={family} person={person} worry={worry} path={path}
                onWorry={(o) => { logEvent(family, person, 'worry', o); setWorry(o); go(1) }}
                onPath={(p) => { logEvent(family, person, 'choice', p); setPath(p.id) }} />
            </Fit>
          </motion.div>
        </AnimatePresence>

        {card.type !== 'worry' && <>
          <button aria-label="Previous card" onClick={() => go(-1)} className="absolute inset-y-0 left-0 w-1/3" />
          <button aria-label="Next card" onClick={() => go(1)} className="absolute inset-y-0 right-0 w-2/3" />
        </>}

        {/* while the card is being explained aloud: what is playing, how far, and pause / play */}
        {playing && (
          <div className="relative z-10 mt-5 flex min-h-12 items-center gap-3 rounded-md border border-brass bg-brass/15 pl-3">
            <svg {...mark} className="size-5 flex-none"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" /></svg>
            <span className="min-w-0 flex-1">
              <span role="status" className="block text-sm font-semibold">{paused ? 'Paused' : 'Explaining this card'}</span>
              <span aria-hidden className="mt-1 block h-0.5 w-full bg-current/20"><span className="block h-full bg-current" style={{ width: `${Math.round(heard * 100)}%` }} /></span>
            </span>
            <button onClick={toggle} aria-label={paused ? 'Play the explanation' : 'Pause the explanation'}
              className="flex min-h-12 flex-none items-center gap-2 px-4 text-sm font-semibold">
              <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>{paused ? <path d="M8 5v14l11-7z" /> : <path d="M7 5h4v14H7zM13 5h4v14h-4z" />}</svg>
              {paused ? 'Play' : 'Pause'}
            </button>
          </div>
        )}

        <div className={`relative z-10 mt-5 flex gap-3 empty:hidden ${playing ? 'hidden' : ''}`}>
          {deeper && <button onClick={() => setSheet(true)} aria-label="Go deeper (or swipe up)" className={`${button} gap-2 border border-current/40 ${i === cards.length - 1 ? 'flex-none' : ''}`}>
            <svg viewBox="0 0 24 24" className="size-4 flex-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 15l6-6 6 6" /></svg>Go deeper</button>}
          {i === cards.length - 1 && <Link to={`/f/${family}/${person}/goals#next`} className={`${button} ${sky.dark ? 'bg-brass text-ink' : 'bg-ink text-mist'}`}>Start with this step</Link>}
        </div>

        <AnimatePresence>
          {sheet && deeper && <>
            <motion.button key="scrim" aria-label="Close the detail" onClick={() => setSheet(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 bg-[rgb(11_15_46/.55)]" />
            <motion.div key="sheet" data-sky="light" role="dialog" aria-label="Detail from your plan" {...sheetTouch} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'tween', duration: 0.3 }}
              className="absolute inset-x-0 bottom-0 z-20 max-h-[80%] touch-pan-y overflow-y-auto overscroll-contain rounded-t-xl bg-white px-6 pb-8 pt-3 text-ink">
              <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-ink/20" aria-hidden />
              {/* the three ways to go deeper, as tabs that open each mode */}
              <nav aria-label="Go deeper" className="grid grid-cols-3 gap-2">
                {data.family.report
                  ? <a href={`/api/report/${family}`} target="_blank" rel="noreferrer" className={tab}><Doc />Full plan<span className="text-xs font-normal text-ink/70">PDF</span></a>
                  : <span className={`${tab} opacity-50`} aria-disabled="true"><Doc />Full plan<span className="text-xs font-normal text-ink/70">Not available</span></span>}
                <button onClick={listen} className={`${tab} border-brass bg-brass/15`}><Wave />Listen<span className="text-xs font-normal text-ink/70">Explained aloud</span></button>
                <Link to={`/f/${family}/${person}/coach?about=${card.type}`} className={tab}><Bubble />Chat<span className="text-xs font-normal text-ink/70">Ask in writing</span></Link>
              </nav>
              {detail && <>
              <h2 className="display mt-7 text-[1.75rem]">{card.type === 'gain' ? 'Every step in your plan' : card.type === 'worth' ? 'Everything in your plan' : 'From your plan'}</h2>
              {card.type === 'worth'
                ? [false, true].map((owe) => detail.some((g) => g.owe === owe) && (
                  <section key={String(owe)} className="mt-5">
                    <h3 className="font-semibold">{owe ? 'What you owe' : 'What you own'}</h3>
                    <ul className="mt-2 divide-y divide-ink/15 border-y border-ink/15 text-[0.9375rem]">
                      {detail.filter((g) => g.owe === owe).flatMap((g) => g.parts.map((part) => (
                        <li key={g.label + part.name} className="flex items-baseline justify-between gap-4 py-2.5">
                          <span>{part.name}</span><span className="tabular-nums">{usd(part.amount)}</span>
                        </li>
                      )))}
                    </ul>
                  </section>
                ))
                : card.type === 'gain'
                ? <ol className="mt-4 divide-y divide-ink/15 border-y border-ink/15">{detail.map((m, k) => (
                  <li key={m.title} className="grid grid-cols-[1.5rem_1fr_auto] items-baseline gap-3 py-3 text-[0.9375rem]">
                    <span className="tabular-nums text-ink/70">{k + 1}</span>
                    <span>{m.plain ?? m.title}</span>
                    <span className="tabular-nums">{m.score_after > m.score_before ? `${m.score_before} to ${m.score_after}` : <span className="text-ink/70">Protection</span>}</span>
                  </li>
                ))}</ol>
                : <ul className="mt-4 space-y-3 text-[0.9375rem] leading-relaxed">{detail.map((d) => <li key={d} className="border-l-2 border-ink/15 pl-3">{d}</li>)}</ul>}
              </>}
              <button onClick={() => setSheet(false)} className="mt-6 min-h-12 w-full rounded-md border border-ink/40 px-5 font-semibold">Close</button>
            </motion.div>
          </>}
        </AnimatePresence>
      </motion.main>
    </MotionConfig>
  )
}
