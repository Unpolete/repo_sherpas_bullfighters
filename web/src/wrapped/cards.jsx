// The six cards of the Wrapped. One material throughout: cut paper, printed slightly off register.
// Handwriting appears only on things a family writes by hand: a jar label, a note, a pencil mark on a door frame.
import { motion, useReducedMotion } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.div>, which this lint setup does not see
import { useApi, ScoreRise } from '../shared.jsx'
import { Drawing } from './drawings.jsx'

const CUT = 'polygon(0 3%, 99% 0, 100% 97%, 1.5% 100%)'
// A slip torn off a printer roll: this shape always carries the plan's own words.
const SLIP = `polygon(0 0, 100% 1%, ${Array.from({ length: 25 }, (_, k) => `${100 - k * (100 / 24)}% ${k % 2 ? '100%' : 'calc(100% - 6px)'}`).join(', ')})`

// A piece of cut paper lying on the card: not quite square, with a hard shadow.
function Paper({ turn = 0, cut = CUT, className = '', children }) {
  return (
    <div className="drop-shadow-[3px_3px_0_rgb(27_31_75/0.3)]" style={{ rotate: `${turn}deg` }}>
      <div className={`bg-paper text-midnight ${className}`} style={{ clipPath: cut }}>{children}</div>
    </div>
  )
}

// 1. Night. The family's street: the children asleep by name, one window still lit.
function NightStreet({ family }) {
  const kids = family.kids.slice(0, 2) // shortcut: the house has room for two children's windows, widen it for a third
  const sign = family.city.length * 6.7 + 18
  return (
    <div className="relative -mx-6 -mb-6 min-h-28 flex-1 overflow-hidden" aria-hidden>
      <svg viewBox="0 0 375 230" className="absolute inset-x-0 bottom-0 w-full" fill="none">
        <path d="M62 14A24 24 0 1 0 84 50 19 19 0 0 1 62 14Z" fill="#ffe98a" />
        <path d="M65 12A24 24 0 1 0 87 48 19 19 0 0 1 65 12Z" stroke="#fffdf5" strokeWidth="1.6" opacity=".7" />
        <path d="M130 18v8M126 22h8M322 30v6M319 33h6M352 84v6M349 87h6M108 60v5M105.500 62.500h5" stroke="#fffdf5" strokeWidth="1.6" strokeLinecap="round" opacity=".7" />
        <path d="M-10 230V132L30 102 70 131V230Z" fill="#262b62" />
        <path d="M335 230V146L362 124 392 146V230Z" fill="#262b62" />
        <path d="M150 94H345V214H150Z" fill="#45306e" />
        <path d="M136 97 247 36 359 97Z" fill="#33245a" />
        <path d="M290 60V44H306V70Z" fill="#33245a" />
        <path d="M139 95 250 34 362 95M153 95V212M348 95V212" stroke="#fffdf5" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity=".5" />
        <rect x="160" y="108" width="50" height="42" fill="#ffd95c" />
        <path d="M163 106H213V148H163ZM188 106V148M163 127H213" stroke="#1b1f4b" strokeWidth="2" />
        <text x="185" y="168" textAnchor="middle" fill="#ffd95c" className="font-hand" fontSize="15">you</text>
        {kids.map((k, n) => (
          <g key={k.name} transform={`translate(${222 + n * 62} 0)`}>
            <rect y="108" width="50" height="42" fill="#1b1f4b" />
            <path d="M3 106H53V148H3Z" stroke="#fffdf5" strokeWidth="1.6" opacity=".5" />
            <text x="25" y="134" textAnchor="middle" fill="#fffdf5" opacity=".75" className="font-hand" fontSize="15">z z z</text>
            <text x="25" y="168" textAnchor="middle" fill="#fffdf5" className="font-hand" fontSize="15">{k.name}, {k.age}</text>
          </g>
        ))}
        <rect x="160" y="180" width="62" height="24" fill="#1b1f4b" />
        <path d="M296 214V174H326V214Z" fill="#b8436f" />
        <path d="M299 212V172H329V212M322 194v2" stroke="#fffdf5" strokeWidth="1.6" strokeLinecap="round" opacity=".6" />
        <path d="M0 212 375 207V230H0Z" fill="#12153a" />
        <path d="M32 118V211" stroke="#fffdf5" strokeWidth="3" strokeLinecap="round" opacity=".8" />
        <rect x="14" y="124" width={sign} height="23" fill="#9ad0ee" transform="rotate(-1.5 14 124)" />
        <text x="23" y="140.500" fill="#1b1f4b" fontSize="13" fontWeight="700" transform="rotate(-1.5 14 124)">{family.city}</text>
      </svg>
    </div>
  )
}

export function Worry({ card, data, onWorry }) {
  return (
    <>
      <h1 className="display text-[2.6rem]">{card.title}</h1>
      <ul className="relative z-10 mt-4">
        {card.options.map((o) => (
          <li key={o.id}>
            <button onClick={() => onWorry(o)} className="flex min-h-[3.25rem] w-full items-center gap-4 py-1 text-left text-[1.15rem] leading-tight">
              <Drawing of={o.id} className="w-10 flex-none" />{o.label}
            </button>
          </li>
        ))}
      </ul>
      <NightStreet family={data.family} />
    </>
  )
}

const TICKS = Array.from({ length: 101 }, (_, k) => `M${k} 10V${k % 10 ? 6 : 0}`).join('')

// 2. Before dawn. What they said first, then each area as a strip of its points: one square a point, inked if earned.
export function How({ card, worry }) {
  const v = card.variants[worry.id] ?? card.variants.other
  const rows = card.pillars.map((p) => { const [got, max] = p.points.split('/').map(Number); return { ...p, got, max } })
  const most = Math.max(...rows.map((r) => r.max))
  const weak = rows.reduce((a, b) => (b.got / b.max < a.got / a.max ? b : a))
  return (
    <>
      {worry.label && worry.id !== 'other' && (
        <div className="mb-4 self-start">
          <Paper turn={-1.5} className="flex items-center gap-3 py-2 pl-3 pr-5">
            <Drawing of={worry.id} className="w-10 flex-none" />
            <p><span className="block text-sm leading-none">You said</span><span className="font-hand text-xl font-bold leading-tight">{worry.label}</span></p>
          </Paper>
        </div>
      )}
      <h1 className="display text-[2.1rem]">{v.headline}</h1>
      <p className="mt-3 text-[1.05rem] leading-snug">{v.text}</p>
      <ul className="mt-5 space-y-2.5">
        {rows.map((r, n) => (
          <li key={r.name} className={r === weak ? 'text-daylight' : ''}>
            <div className="flex items-baseline justify-between"><span>{r.name}</span><span className="font-hand text-lg leading-none">{r.got} of {r.max}</span></div>
            <div className="mt-1 grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${most}, 1fr)` }}>
              {Array.from({ length: r.max }, (_, k) => k < r.got
                ? <motion.i key={k} className="h-3.5 origin-bottom bg-current" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.3 + n * 0.15 + k * 0.02, duration: 0.2 }} />
                : <i key={k} className="h-3.5 border-[1.5px] border-current/50" />)}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-4">
        <div className="flex items-baseline justify-between"><span>Your health score today</span><span className="font-hand text-lg leading-none">{card.score} of 100</span></div>
        <div className="relative mt-2 h-4">
          <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            <path d={TICKS} stroke="currentColor" vectorEffect="non-scaling-stroke" opacity=".6" />
          </svg>
          <span className="absolute -top-1.5 h-7 w-[3px] -translate-x-1/2 rotate-6 bg-daylight" style={{ left: `${card.score}%` }} />
        </div>
      </div>
    </>
  )
}

// 3. Dawn. One dollar, two jars with the family's own labels. The bill drops into the jar they tap.
export function Tension({ card, worry, path, onPath }) {
  const calm = useReducedMotion()
  const at = card.paths.findIndex((p) => p.id === path) // -1 until a jar is picked
  const drop = calm ? { duration: 0 } : { type: 'spring', stiffness: 170, damping: 17 }
  return (
    <>
      <h1 className="display text-[2.4rem]">{card.title}</h1>
      <p className="mt-3 text-[1.05rem] leading-snug">{card.variants[worry.id] ?? card.variants.other}</p>
      <div className="relative mt-4 min-h-52 max-h-80 flex-1">
        <motion.div aria-hidden className="absolute -ml-10 w-20" initial={false} transition={drop}
          animate={at < 0 ? { left: '50%', bottom: 200 } : { left: at ? '77%' : '23%', bottom: 104 }}>
          <motion.svg viewBox="0 0 80 38" initial={false} animate={{ rotate: at < 0 ? -8 : at ? 96 : 84 }} transition={drop}>
            <path d="M1 3 78 1 79 36 2 37Z" fill="#fffdf5" />
            <path d="M4 5 77 4 76 34 5 35ZM33 19a7 9 0 1 0 14 0 7 9 0 1 0-14 0M11 12v14M69 12v14" fill="none" stroke="#1b1f4b" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
            <text x="40" y="24" textAnchor="middle" fontSize="13" fontWeight="800" fill="#1b1f4b">$</text>
          </motion.svg>
        </motion.div>
        <div className="absolute inset-x-0 bottom-0 flex h-56 items-end justify-between">
          {card.paths.map((p) => (
            <button key={p.id} aria-pressed={path === p.id} onClick={() => onPath(p)} className="relative z-10 h-full w-[46%]">
              <svg viewBox="0 0 150 160" className="absolute inset-x-0 bottom-2 w-full" fill="none" aria-hidden>
                <path d="M39 24Q17 32 17 54V138Q17 154 33 154H111Q127 154 127 138V54Q127 32 105 24Z" fill="#fffdf5" opacity=".25" />
                <path d="M42 22Q20 30 20 52V136Q20 152 36 152H114Q130 152 130 136V52Q130 30 108 22M38 12H112V22H38ZM31 58V112" stroke="#fffdf5" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className={`absolute inset-x-[19%] bottom-6 flex min-h-[4.25rem] -rotate-2 items-center justify-center px-1 py-1.5 font-hand text-[1.05rem] font-bold leading-[1.15] text-midnight ${path === p.id ? 'bg-daylight' : 'bg-paper'}`}>{p.label}</span>
            </button>
          ))}
        </div>
        <div className="absolute -inset-x-6 bottom-0 h-2 bg-midnight/70" />
      </div>
      {at < 0
        ? <p className="mt-4 font-hand text-xl">Which comes first? Tap a jar.</p>
        : (
          <motion.div className="mt-5" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: calm ? 0 : 0.5 }}>
            <Paper cut={SLIP} turn={0.6} className="px-4 pb-5 pt-3 text-[0.95rem] leading-snug">
              <p className="font-bold">What your plan says</p>
              <p className="mt-1">{card.detail}</p>
            </Paper>
          </motion.div>
        )}
    </>
  )
}

// 4. Sunrise. One note, taped up where the family will see it, with the step in their own hand.
export function Step({ card, worry }) {
  const move = card.move_plain ?? card.move
  return (
    <>
      <h1 className="display text-[2rem]">{card.title}</h1>
      <div className="mt-6 px-1">
        <Paper turn={-2} className="relative px-5 pb-6 pt-9">
          <span className="absolute left-1/2 top-0 h-6 w-24 -translate-x-1/2 -rotate-2 bg-sky/80" />
          <Drawing of={card.move} className="float-right -mr-2 ml-1 w-28" />
          <p className={`font-hand font-bold leading-[1.05] ${move.length > 28 ? 'text-[1.75rem]' : 'text-[2.3rem]'}`}>{move}</p>
          {card.effort && <p className="mt-4 inline-block -rotate-3 border-2 border-rose px-2 py-0.5 text-sm font-bold text-rose first-letter:uppercase">{card.effort} effort</p>}
        </Paper>
      </div>
      <p className="mt-7 text-[1.15rem] leading-snug">{card.variants[worry.id] ?? card.variants.other}</p>
      <div className="mt-8">
        <Paper cut={SLIP} turn={0.8} className="px-4 pb-5 pt-3 text-[0.95rem] leading-snug">
          <p className="font-bold">In your plan's words</p>
          <p className="mt-1">{card.action}</p>
        </Paper>
      </div>
    </>
  )
}

function Pencil({ className }) {
  return (
    <svg viewBox="0 0 160 8" preserveAspectRatio="none" className={`absolute left-0 -top-1 h-2 ${className}`} fill="none" aria-hidden>
      <path d="M0 4Q40 1 80 4.500T160 3" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

// 5. Morning. The door frame where a family marks how the children have grown: today's mark, and the next one up.
export function Gain({ card }) {
  const calm = useReducedMotion()
  const rise = calm ? { duration: 0 } : { duration: 1.6, delay: 0.5, ease: 'easeOut' } // in step with ScoreRise
  return (
    <>
      <h1 className="display text-[2.75rem]">{card.title}</h1>
      <div className="relative -mx-6 mt-5 min-h-0 flex-1">
        <div className="absolute inset-y-0 left-0 w-16 bg-sky" />
        <div className="absolute bottom-4 left-16 top-0 w-12 bg-paper shadow-[4px_0_0_rgb(27_31_75/0.25)]">
          <svg viewBox="0 0 10 100" preserveAspectRatio="none" className="h-full w-full" aria-hidden>
            <path d={Array.from({ length: 101 }, (_, k) => `M0 ${k}H${k % 10 ? 3 : 6}`).join('')} stroke="#1b1f4b" vectorEffect="non-scaling-stroke" opacity=".55" />
          </svg>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-4 bg-midnight" />
        {/* shortcut: the labels assume a score between about 8 and 88 so they stay inside the frame, move them beside the mark if a plan goes beyond */}
        <div className="absolute bottom-4 left-16 right-6 top-0">
          <div className="absolute inset-x-0" style={{ bottom: `${card.score_before}%` }}>
            <Pencil className="w-28" />
            <p className="absolute left-16 top-2 font-hand text-xl leading-none">today <b className="text-2xl">{card.score_before}</b></p>
          </div>
          <motion.div className="absolute inset-x-0" initial={{ bottom: `${card.score_before}%` }} animate={{ bottom: `${card.score_after}%` }} transition={rise}>
            <Pencil className="w-full text-rose" />
            <p className="absolute bottom-2 left-16 flex items-end gap-3">
              <span className="display text-[4.5rem]"><ScoreRise from={card.score_before} to={card.score_after} /></span>
              <span className="w-28 pb-1 font-hand text-xl leading-[1.1]">after your first step</span>
            </p>
          </motion.div>
        </div>
      </div>
    </>
  )
}

function Partner({ p, mine, worry, choice }) {
  return (
    <div className={`leading-snug ${mine ? 'text-right' : ''}`}>
      <p className="font-hand text-[1.7rem] font-bold leading-none">{mine ? 'You' : p.name}</p>
      {worry ? <p className="mt-1"><span className="opacity-75">Kept up by</span> {worry.toLowerCase()}</p> : <p className="mt-1">Has not opened the story yet</p>}
      {choice && <p><span className="opacity-75">Would fund first</span> {choice.toLowerCase()}</p>}
      <p><span className="opacity-75">Comfort with risk</span> {p.risk_profile.toLowerCase()}</p>
    </div>
  )
}

// 6. Day. The kitchen table from above: the partner across from you, your two mugs, the one note between you.
export function Couple({ card, family, person }) {
  const events = useApi(`/api/events/${family}`)
  const last = (who, type) => events?.filter((e) => e.person === who && e.type === type).at(-1)?.payload?.label
  const side = (p) => { const id = p.name.toLowerCase(); return <Partner key={id} p={p} mine={id === person} worry={last(id, 'worry')} choice={last(id, 'choice')} /> }
  const mine = card.profiles.filter((p) => p.name.toLowerCase() === person)
  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      <div className="mt-5">{card.profiles.filter((p) => !mine.includes(p)).map(side)}</div>
      <div className="flex flex-1 items-center"><div className="relative my-4 h-44 w-full">
        <svg viewBox="0 0 327 176" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" fill="none" aria-hidden>
          <path d="M17 22Q160 6 303 18 322 88 307 156 160 172 15 158-1 90 17 22Z" fill="#f28a4b" />
          <path d="M21 19Q164 3 307 15 326 85 311 153 164 169 19 155 3 87 21 19Z" stroke="#1b1f4b" strokeWidth="2.2" />
          <g stroke="#1b1f4b" strokeWidth="2.2">
            <path d="M66 28a11 11 0 1 0-20 0M281 148a11 11 0 1 0 20 0" strokeLinecap="round" />
            <circle cx="56" cy="46" r="21" fill="#fffdf5" /><circle cx="56" cy="46" r="14" fill="#45306e" />
            <circle cx="271" cy="130" r="21" fill="#fffdf5" /><circle cx="271" cy="130" r="14" fill="#45306e" />
          </g>
        </svg>
        <div className="absolute left-1/2 top-1/2 w-44 -translate-x-1/2 -translate-y-1/2">
          <Paper turn={3} className="px-4 pb-4 pt-3 text-center">
            <p className="text-sm">For both of you</p>
            <p className="mt-0.5 font-hand text-[1.35rem] font-bold leading-[1.1]">{card.move_plain ?? card.move}</p>
          </Paper>
        </div>
      </div></div>
      <div>{mine.map(side)}</div>
    </>
  )
}
