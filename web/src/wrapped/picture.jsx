// The two opening cards: where the family stands (what they own against what they owe) and a year of their money.
// Both are cut paper: flat pieces with a cut between them, sized by the plan's own figures, never by decoration.
import { motion, useReducedMotion } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.rect>, which this lint setup does not see

import { usd, minus, ROLE, NUM, useTween } from '../charts.jsx'

// the brand's colours through the theme tokens, so the drawings follow light and dark
const MIST = 'var(--color-mist)', PAPER = 'var(--color-paper)', INK = 'var(--color-ink)', SHADE = 'var(--color-shade)'

// Labels beside a column want to sit at the middle of their piece; push them apart so none overlap, inside [min, max].
function spread(items, gap, min, max) {
  const s = [...items].sort((a, b) => a.want - b.want)
  let next = min
  for (const it of s) { it.top = Math.max(it.want - it.h / 2, next); next = it.top + it.h + gap }
  next = max
  for (let k = s.length - 1; k >= 0; k--) { s[k].top = Math.min(s[k].top, next - s[k].h); next = s[k].top - gap }
  return items
}

// The household as paper figures, each child sized by age, the person reading in brass.
function Family({ data }) {
  const f = data.family
  const adults = f.household.split(/\s*&\s*|\s+and\s+/).filter(Boolean)
  const people = [...adults.map((name) => ({ name, s: 1 })), ...f.kids.map((k) => ({ name: k.name, s: Math.min(0.94, 0.56 + k.age * 0.024) }))]
  const slot = 54, base = 50
  return (
    <div className="flex items-end justify-between gap-4">
      <svg viewBox={`0 0 ${people.length * slot} 70`} width={people.length * slot} height="70" aria-hidden className="flex-none overflow-visible">
        <rect x="2" y={base} width={people.length * slot - 8} height="3" fill={MIST} opacity=".35" />
        {people.map((p, k) => {
          const cx = k * slot + slot / 2 - 2, bw = 11 * p.s, body = 28 * p.s, r = 7 * p.s
          const top = base - body, you = p.name === data.person.name
          const fill = you ? 'var(--color-brass)' : MIST
          const shape = `M${cx - bw} ${base} V${top + bw} A${bw} ${bw} 0 0 1 ${cx + bw} ${top + bw} V${base} Z`
          return (
            <g key={p.name}>
              <path d={shape} fill={SHADE} transform="translate(1.5 1.5)" />
              <circle cx={cx + 1.5} cy={top - r - 1.5} r={r} fill={SHADE} />
              <path d={shape} fill={fill} />
              <circle cx={cx} cy={top - r - 3} r={r} fill={fill} />
              <text x={cx} y={base + 17} textAnchor="middle" fontSize="12" fill={MIST} fillOpacity={you ? 1 : 0.8} fontWeight={you ? 600 : 400}>{p.name}</text>
            </g>
          )
        })}
      </svg>
      <p className="pb-1 text-right text-sm leading-snug text-mist/75">{f.city}</p>
    </div>
  )
}

// What they own as one column of pieces; beside it a column of the same height: what they owe on top, what is theirs below.
// The brass piece, what is theirs, is the result and the one thing that moves: it rises from the base when the card opens.
function Balance({ card }) {
  const tween = useTween()
  const W = 327, H = 380, TOP = 58, BASE = H - 2
  const OX = 118, RX = 164, CW = 42 // own column, right column, column width (wider label room: the type is set large enough to read on a phone)
  const scale = Math.max(card.assets, card.debts)
  const k = (BASE - TOP) / scale
  let y = BASE
  const own = card.own.map((g) => { const h = g.amount * k; y -= h; return { ...g, y, h } })
  y = BASE - (card.net_worth > 0 ? card.net_worth * k : 0)
  const net = card.net_worth > 0 ? { y, h: card.net_worth * k } : null
  const oweTop = card.net_worth > 0 ? BASE - card.assets * k : BASE - card.debts * k
  y = oweTop
  const owe = card.owe.map((g) => { const h = g.amount * k; const p = { ...g, y, h }; y += h; return p })
  const left = spread(own.map((g) => ({ g, want: g.y + g.h / 2, h: 38 })), 3, TOP, BASE)
  const right = spread([
    ...owe.map((g) => ({ g, want: g.y + g.h / 2, h: 38 })),
    ...(net ? [{ net: true, want: net.y + net.h / 2, h: 56 }] : []),
  ], 4, TOP, BASE)
  const piece = (x, top, h, fill, key) => h > 2.5 && (
    <g key={key}>
      <rect x={x + 2} y={top + 2} width={CW} height={h - 2} fill={SHADE} />
      <rect x={x} y={top} width={CW} height={h - 2} fill={fill} />
    </g>
  )
  const leader = (x0, mid, x1, ly) => <path d={`M${x0} ${mid}H${(x0 + x1) / 2}L${x1} ${ly}`} stroke={MIST} strokeOpacity=".45" fill="none" />
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax meet" className="absolute inset-0 h-full w-full overflow-visible" role="img"
      aria-label={`You own ${usd(card.assets)} and owe ${usd(card.debts)}. ${card.net_worth >= 0 ? `${usd(card.net_worth)} is yours after debts.` : `You owe ${usd(card.net_worth)} more than you own.`}`}>
      <defs>
        <pattern id="owe-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill={INK} /><line x1="0" x2="0" y1="0" y2="6" stroke={MIST} strokeOpacity=".55" strokeWidth="2" />
        </pattern>
      </defs>
      {/* each column carries its total, like the two sides of a balance sheet */}
      <text x={OX - 12} y="18" textAnchor="end" fontSize="14.5" fontWeight="600" fill={MIST}>What you own</text>
      <text x={OX - 12} y="37" textAnchor="end" fontSize="14.5" fill={MIST} fillOpacity=".8" style={NUM}>{usd(card.assets)}</text>
      {/* the right column is debts on top of what's yours: the heading names both, so the brass block is never read as owed */}
      <text x={RX + CW + 12} y="18" fontSize="14.5" fontWeight="600" fill={MIST}>{card.debts > 0 ? 'Owed, then yours' : 'All yours'}</text>
      {card.debts > 0 && <text x={RX + CW + 12} y="37" fontSize="14.5" fill={MIST} fillOpacity=".8" style={NUM}>{usd(card.debts)} owed</text>}

      {own.map((g, n) => piece(OX, g.y, g.h, n % 2 ? PAPER : MIST, g.label))}
      {owe.map((g) => g.h > 2.5 && (
        <rect key={g.label} x={RX + 1} y={g.y + 1} width={CW - 2} height={Math.max(0, g.h - 4)} fill="url(#owe-hatch)" stroke={MIST} strokeOpacity=".7" />
      ))}
      {net && <>
        <rect x={RX + 2} y={net.y + 2} width={CW} height={net.h} fill={SHADE} />
        <motion.rect x={RX} y={net.y} width={CW} height={net.h} fill={ROLE.dark.yours}
          style={{ transformBox: 'fill-box', transformOrigin: 'bottom' }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }}
          transition={tween(0.15, 0.5)} />
      </>}
      <line x1={OX - 6} x2={RX + CW + 6} y1={BASE + 1} y2={BASE + 1} stroke={MIST} strokeOpacity=".5" />

      {left.map(({ g, top }) => (
        <g key={g.label}>
          {leader(OX - 2, g.y + g.h / 2, OX - 8, top + 18)}
          <text x={OX - 12} y={top + 15} textAnchor="end" fontSize="16" fill={MIST}>{g.label}</text>
          <text x={OX - 12} y={top + 34} textAnchor="end" fontSize="15" fill={MIST} fillOpacity=".8" style={NUM}>{usd(g.amount)}</text>
        </g>
      ))}
      {right.map(({ g, net: isNet, top }) => isNet
        ? (
          <g key="net">
            {leader(RX + CW + 2, net.y + net.h / 2, RX + CW + 8, top + 24)}
            <text x={RX + CW + 12} y={top + 16} fontSize="15" fontWeight="600" fill={ROLE.dark.yours}>What's yours</text>
            <text x={RX + CW + 12} y={top + 46} fontSize="26" fill={ROLE.dark.yours} style={{ fontFamily: 'var(--font-serif)' }}>{usd(card.net_worth)}</text>
          </g>
        )
        : (
          <g key={g.label}>
            {leader(RX + CW + 2, g.y + g.h / 2, RX + CW + 8, top + 18)}
            <text x={RX + CW + 12} y={top + 15} fontSize="16" fill={MIST}>{g.label}</text>
            <text x={RX + CW + 12} y={top + 34} fontSize="15" fill={MIST} fillOpacity=".8" style={NUM}>{usd(g.amount)}</text>
          </g>
        ))}
      {owe.length === 0 && <text x={RX + CW + 12} y={TOP + 14} fontSize="16" fill={MIST} fillOpacity=".8">Nothing owed</text>}
      {card.net_worth < 0 && (
        <text x={RX + CW + 12} y={BASE - 6} fontSize="15" fontWeight="600" fill={ROLE.dark.short}>{usd(card.net_worth)} more owed than owned</text>
      )}
    </svg>
  )
}

// 1. The cover and where they stand: who the plan is for, then what they own against what they owe.
export function Worth({ card, data }) {
  const f = data.family
  return (
    <>
      <Family data={data} />
      <p className="sr-only">Prepared for {f.household}{f.kids.length > 0 && `, with ${f.kids.map((x) => x.name).join(' and ')}`}, in {f.city}</p>
      <h1 className="display mt-5 text-[2.15rem]">{card.title}</h1>
      {card.said && <p className="mt-2 leading-relaxed text-mist/85">{card.said}</p>}
      <figure className="relative mt-5 min-h-56 flex-1"><Balance card={card} /></figure>
    </>
  )
}

// 2. A year of their money as a waterfall: what comes in at the top, each use of it stepping down, and what is left at the foot.
// Out of the year's income, each bar starts where the one above ended. When more goes out than comes in, the bars run past
// the zero line, and what is past it is in the signal colour; the last row says how short the year is, in words and in red.
// Set in HTML, not SVG, so the type keeps its size on a phone; values are printed in place and never wait for the bars.
function Waterfall({ card }) {
  const tween = useTween()
  const C = ROLE.dark
  const short = card.left < 0, pair = card.earners?.length > 1
  const lo = Math.min(0, card.left), hi = card.income
  const pct = (v) => ((v - lo) / (hi - lo)) * 100
  // a bar from `from` to `to`; the part below zero is a shortfall
  const bar = (from, to, fill) => from >= 0 ? [{ from, to, fill }]
    : [{ from, to: Math.min(to, 0), fill: C.short }, ...(to > 0 ? [{ from: 0, to, fill }] : [])]
  let run = card.income
  const steps = card.out.map((o) => { const s = { key: o.label, label: o.label, value: minus(o.amount), parts: bar(run - o.amount, run, C.neutral), out: true }; run -= o.amount; return s })
  let x = 0
  const rows = [
    { key: 'in', label: pair ? 'Your pay together' : 'Your pay', value: usd(card.income),
      parts: (pair ? card.earners : [{ amount: card.income }]).map((e, n) => { const p = { from: x, to: x + e.amount, fill: n ? PAPER : MIST }; x += e.amount; return p }),
      note: pair ? card.earners.map((e) => `${e.name} ${usd(e.amount)}`).join(' · ') : null },
    ...steps,
    { key: 'left', label: short ? 'Short each year' : 'Left over each year', value: short ? minus(-card.left) : usd(card.left),
      parts: [{ from: Math.min(0, card.left), to: Math.max(0, card.left), fill: short ? C.short : C.yours }], total: true },
  ]
  return (
    <div className="relative">
      <p className="text-sm text-mist/70">Each year, from your plan</p>
      <ol className="relative mt-2">
        {rows.map((r, n) => (
          <li key={r.key} className={r.total ? 'mt-2 border-t border-mist/35 pt-2.5' : 'py-2'}>
            <div className={`flex items-baseline justify-between gap-3 text-[0.9375rem] ${r.total ? 'font-semibold' : ''}`}>
              <span>{r.label}</span>
              <span className={`tabular-nums ${r.total && short ? 'text-signal' : r.total ? 'text-brass' : ''}`}>{r.value}</span>
            </div>
            {r.note && <p className="text-[0.8125rem] tabular-nums text-mist/70">{r.note}</p>}
            <div className="relative mt-1.5 h-3.5" aria-hidden>
              {/* the zero line, through every bar's row but never through its words, so a shortfall reads as past it */}
              <span className="absolute -inset-y-1 w-px bg-mist/50" style={{ left: `${pct(0)}%` }} />
              {r.parts.map((p, k) => (
                <motion.span key={k} className={`absolute inset-y-0 rounded-[2px] ${r.out ? 'origin-right' : 'origin-left'}`}
                  style={{ left: `calc(${pct(p.from)}% + ${k ? 2 : 0}px)`, width: `calc(${pct(p.to) - pct(p.from)}% - ${k ? 2 : 0}px)`, background: p.fill }}
                  initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={tween(n * 0.04, 0.4)} />
              ))}
            </div>
          </li>
        ))}
      </ol>
      <div className="relative mt-1 h-4 text-xs text-mist/70" aria-hidden>
        <span className="absolute -translate-x-1/2 tabular-nums" style={{ left: `max(0.75rem, ${pct(0)}%)` }}>$0</span>
      </div>
    </div>
  )
}

export function Money({ card }) {
  const short = card.left < 0
  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      {card.said && <p className="mt-2 leading-relaxed text-mist/85">{card.said}</p>}
      <figure className="mt-5" role="img"
        aria-label={`${usd(card.income)} comes in each year. ${card.out.map((o) => `${o.label} ${usd(o.amount)}`).join(', ')}. ${short ? `${usd(card.left)} more goes out than comes in.` : `${usd(card.left)} is left over.`}`}>
        <Waterfall card={card} />
      </figure>
    </>
  )
}

// 3. What the plan is working toward: each dated goal on one line of time, from today to the last goal.
// The line is drawn once; each goal settles on it in turn. Set in HTML, not SVG, so the type keeps its size on a phone.
// Under it, the cash cushion as months in a row of cut squares: the plan's own months-covered figure.
export function Goals({ card }) {
  const calm = useReducedMotion()
  const appear = (n) => (calm ? { duration: 0 } : { duration: 0.35, delay: Math.min(0.1 + n * 0.06, 0.4), ease: 'easeOut' })
  const months = card.cushion_months
  const full = months != null ? Math.floor(Math.min(months, 18)) : 0
  const part = months != null && months < 18 ? months - Math.floor(months) : 0
  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      <p className="mt-2 text-[1.0625rem] leading-relaxed text-mist/85">Every goal in your plan, in the order it comes.</p>
      <ol className="relative mt-6 flex-1 space-y-4 pl-7">
        <motion.span aria-hidden className="absolute bottom-1 left-[7px] top-2 w-[2px] origin-top bg-mist/35"
          initial={{ scaleY: calm ? 1 : 0 }} animate={{ scaleY: 1 }} transition={calm ? { duration: 0 } : { duration: 0.5, ease: 'easeOut' }} />
        {card.items.map((g, n) => (
          <motion.li key={`${g.year}-${g.label}`} className="relative" initial={{ opacity: calm ? 1 : 0, x: calm ? 0 : -6 }} animate={{ opacity: 1, x: 0 }} transition={appear(n)}>
            <span aria-hidden className={`absolute -left-7 top-1.5 block size-4 border-2 ${g.kind === 'retire' ? 'border-brass bg-brass' : 'border-mist bg-ink'}`} />
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[1.125rem] font-semibold leading-snug">{g.label}</p>
              <p className="display flex-none text-[1.5rem] tabular-nums">{g.year}</p>
            </div>
            <p className="mt-0.5 text-[0.9375rem] leading-snug text-mist/80">
              {g.in_years <= 1 ? 'Next year' : `In ${g.in_years} years`}
              {g.amount ? <> · <span className="tabular-nums text-mist">{usd(g.amount)}</span> {g.of}</> : null}
              {g.note ? ` · ${g.note}` : null}
            </p>
          </motion.li>
        ))}
      </ol>
      {months != null && (
        <motion.section className="mt-6 border-t border-mist/25 pt-4" initial={{ opacity: calm ? 1 : 0 }} animate={{ opacity: 1 }} transition={appear(card.items.length)}>
          <p className="text-[1.0625rem] leading-snug">
            Your cash covers <span className="font-semibold tabular-nums">{months} {months === 1 ? 'month' : 'months'}</span> of essential spending
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1" aria-hidden>
            {Array.from({ length: full }, (_, k) => <span key={k} className="block h-4 w-4 bg-mist" />)}
            {part > 0 && <span className="relative block h-4 w-4 bg-mist/20"><span className="absolute inset-y-0 left-0 bg-mist" style={{ width: `${part * 100}%` }} /></span>}
            {months > 18 && <span className="ml-1 text-sm text-mist/70">and more</span>}
          </div>
        </motion.section>
      )}
    </>
  )
}
