import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { motion, AnimatePresence, MotionConfig } from 'motion/react'
import { useApi, logEvent } from './shared.jsx'
import { Worry, How, Tension, Step, Gain, Couple } from './wrapped/cards.jsx'

const INK = '#1b1f4b', PAPER = '#fffdf5'
// One hour of sky per card: night at the worry, full daylight at the kitchen table. The cards themselves are in wrapped/cards.jsx.
const SKY = {
  worry: { bg: '#1b1f4b', fg: PAPER, card: Worry },
  how: { bg: '#45306e', fg: PAPER, card: How },
  tension: { bg: '#b8436f', fg: PAPER, card: Tension },
  step: { bg: '#f28a4b', fg: INK, card: Step },
  gain: { bg: '#ffd95c', fg: INK, card: Gain },
  couple: { bg: '#9ad0ee', fg: INK, card: Couple },
}
const button = 'flex-1 rounded-md py-3 text-center font-semibold'

// Part 1: the Wrapped. Tap the right side for the next card, the left side to go back, swipe up for more detail.
export default function Story() {
  const { family, person } = useParams()
  const data = useApi(`/api/story/${family}/${person}`)
  const [i, setI] = useState(0)
  const [worry, setWorry] = useState({ id: 'other' })
  const [path, setPath] = useState(null)
  const [sheet, setSheet] = useState(false)
  const swiped = useRef(false)
  if (!data) return null
  const cards = data.person.cards
  const card = cards[i]
  const sky = SKY[card.type], Card = sky.card
  // The plan's own text arrives as "- " lines: one list item each.
  const detail = card.type === 'gain' ? data.family.moves
    : card.type !== 'tension' && card.detail ? card.detail.split(/^- /m).map((s) => s.trim()).filter(Boolean) : null
  const go = (d) => {
    if (swiped.current) return void (swiped.current = false) // a swipe ends in a click on the tap zone: ignore it
    setI((n) => Math.min(cards.length - 1, Math.max(0, n + d)))
  }
  const onPanEnd = (_, info) => {
    if (Math.abs(info.offset.y) < 60 || Math.abs(info.offset.y) < Math.abs(info.offset.x)) return
    swiped.current = true
    setTimeout(() => (swiped.current = false), 300)
    if (detail) setSheet(info.offset.y < 0)
  }

  return (
    <MotionConfig reducedMotion="user">
      <motion.main onPanEnd={onPanEnd} animate={{ backgroundColor: sky.bg, color: sky.fg }} transition={{ duration: 0.6 }}
        className="grain relative mx-auto flex h-dvh max-w-md touch-pan-x flex-col overflow-clip px-6 pb-6 pt-4">
        <div className="relative flex gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={cards.length} aria-valuenow={i + 1} aria-label="Story progress">
          {cards.map((_, k) => <div key={k} className={`h-1 flex-1 bg-current ${k <= i ? '' : 'opacity-30'}`} />)}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
            className="relative flex min-h-0 flex-1 flex-col pt-8">
            <Card card={card} data={data} family={family} person={person} worry={worry} path={path}
              onWorry={(o) => { logEvent(family, person, 'worry', o); setWorry(o); go(1) }}
              onPath={(p) => { logEvent(family, person, 'choice', p); setPath(p.id) }} />
          </motion.div>
        </AnimatePresence>

        {card.type !== 'worry' && <>
          <button aria-label="Previous card" onClick={() => go(-1)} className="absolute inset-y-0 left-0 w-1/3" />
          <button aria-label="Next card" onClick={() => go(1)} className="absolute inset-y-0 right-0 w-2/3" />
        </>}

        <div className="relative z-10 flex gap-3 empty:hidden mt-4">
          {detail && <button onClick={() => setSheet(true)} className={`${button} border-2 border-current`}>See the detail</button>}
          {i === cards.length - 1 && <Link to={`/f/${family}/${person}/coach`} className={`${button} bg-midnight text-paper shadow-[3px_3px_0_var(--color-rose)]`}>See your first step</Link>}
        </div>

        <AnimatePresence>
          {sheet && detail && <>
            <motion.button key="scrim" aria-label="Close the detail" onClick={() => setSheet(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 bg-midnight/50" />
            <motion.div key="sheet" role="dialog" aria-label="Detail from your plan" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'tween', duration: 0.3 }}
              className="absolute inset-x-0 bottom-0 z-20 max-h-[80%] overflow-y-auto bg-paper px-6 pb-8 pt-8 text-midnight [clip-path:polygon(0_10px,38%_0,71%_7px,100%_2px,100%_100%,0_100%)]">
              <h2 className="display text-2xl">{card.type === 'gain' ? 'Every step in your plan' : 'From your plan'}</h2>
              {card.type === 'gain'
                ? <ul className="mt-4 space-y-3">{detail.map((m) => (
                  <li key={m.title} className="flex items-baseline justify-between gap-4">
                    <span>{m.plain ?? m.title}</span>
                    <span className="flex-none font-hand text-lg leading-none">{m.score_after > m.score_before ? `${m.score_before} to ${m.score_after}` : 'no change alone'}</span>
                  </li>
                ))}</ul>
                : <ul className="mt-4 list-disc space-y-3 pl-5 leading-snug marker:text-rose">{detail.map((d) => <li key={d}>{d}</li>)}</ul>}
              <div className="mt-6 flex gap-3">
                <Link to={`/f/${family}/${person}/coach?about=${card.type}`} className={`${button} bg-midnight text-paper`}>Ask your Coach about this</Link>
                <button onClick={() => setSheet(false)} className="rounded-md border-2 border-midnight px-5 py-3 font-semibold">Close</button>
              </div>
            </motion.div>
          </>}
        </AnimatePresence>
      </motion.main>
    </MotionConfig>
  )
}
