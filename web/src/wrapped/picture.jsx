// The two opening cards: where the family stands (what they own against what they owe) and a year of their money.
// Both are cut paper: flat pieces with a cut between them, sized by the plan's own figures, never by decoration.
import { useLayoutEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.rect>, which this lint setup does not see

import { usd } from './plan.js'

const MIST = '#f1f3f2', PAPER = '#d4ddd9', INK = '#102a2c', SHADE = '#06191a'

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
  const W = 327, H = 370, TOP = 40, BASE = H - 2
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
      <text x={OX - 12} y="18" textAnchor="end" fontSize="14.5" fontWeight="600" fill={MIST}>What you own</text>
      {/* the right column is debts on top of what's yours: the heading names both, so the brass block is never read as owed */}
      <text x={RX + CW + 12} y="18" fontSize="14.5" fontWeight="600" fill={MIST}>{card.debts > 0 ? 'Owed, then yours' : 'All yours'}</text>

      {own.map((g, n) => piece(OX, g.y, g.h, n % 2 ? PAPER : MIST, g.label))}
      {owe.map((g) => g.h > 2.5 && (
        <rect key={g.label} x={RX + 1} y={g.y + 1} width={CW - 2} height={g.h - 4} fill="url(#owe-hatch)" stroke={MIST} strokeOpacity=".7" />
      ))}
      {net && <>
        <rect x={RX + 2} y={net.y + 2} width={CW} height={net.h} fill={SHADE} />
        <motion.rect x={RX} y={net.y} width={CW} height={net.h} fill="var(--color-brass)"
          style={{ transformBox: 'fill-box', transformOrigin: 'bottom' }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }}
          transition={{ duration: 0.9, delay: 0.35, ease: [0.3, 0.1, 0.2, 1] }} />
      </>}
      <line x1={OX - 6} x2={RX + CW + 6} y1={BASE + 1} y2={BASE + 1} stroke={MIST} strokeOpacity=".5" />

      {left.map(({ g, top }) => (
        <g key={g.label}>
          {leader(OX - 2, g.y + g.h / 2, OX - 8, top + 18)}
          <text x={OX - 12} y={top + 15} textAnchor="end" fontSize="16" fill={MIST}>{g.label}</text>
          <text x={OX - 12} y={top + 34} textAnchor="end" fontSize="15" fill={MIST} fillOpacity=".8" style={{ fontVariantNumeric: 'tabular-nums' }}>{usd(g.amount)}</text>
        </g>
      ))}
      {right.map(({ g, net: isNet, top }) => isNet
        ? (
          <g key="net">
            {leader(RX + CW + 2, net.y + net.h / 2, RX + CW + 8, top + 24)}
            <text x={RX + CW + 12} y={top + 16} fontSize="15" fontWeight="600" fill="var(--color-brass)">What's yours</text>
            <text x={RX + CW + 12} y={top + 46} fontSize="26" fill="var(--color-brass)" style={{ fontFamily: 'var(--font-serif)' }}>{usd(card.net_worth)}</text>
          </g>
        )
        : (
          <g key={g.label}>
            {leader(RX + CW + 2, g.y + g.h / 2, RX + CW + 8, top + 18)}
            <text x={RX + CW + 12} y={top + 15} fontSize="16" fill={MIST}>{g.label}</text>
            <text x={RX + CW + 12} y={top + 34} fontSize="15" fill={MIST} fillOpacity=".8" style={{ fontVariantNumeric: 'tabular-nums' }}>{usd(g.amount)}</text>
          </g>
        ))}
      {owe.length === 0 && <text x={RX + CW + 12} y={TOP + 14} fontSize="16" fill={MIST} fillOpacity=".8">Nothing owed</text>}
      {card.net_worth < 0 && (
        <text x={RX + CW + 12} y={BASE - 6} fontSize="15" fontWeight="600" fill="var(--color-signal)">{usd(card.net_worth)} more owed than owned</text>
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

// 2. A year of their money as a paper slip as long as what comes in, cut into what goes out.
// At its head, what comes in: each earner as a piece as wide as their pay, under one bracket that carries the year's income.
// What is left sits at the end in brass. When more goes out than comes in, the pieces run past the torn end of the slip, in the signal colour.
// The slip is as long as the space the card leaves it, so it fills a tall screen instead of stopping short.
function Slip({ card }) {
  const calm = useReducedMotion()
  const box = useRef(null)
  const [room, setRoom] = useState(null) // the figure's height in the drawing's own units
  const W = 327
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => { const r = el.getBoundingClientRect(); if (r.width) setRoom((r.height * W) / r.width) }
    fit()
    const ro = new ResizeObserver(fit); ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const pair = card.earners?.length > 1
  const PIECE = 38, HEAD = pair ? 30 + PIECE + 8 : PIECE + 8
  const outs = card.out.reduce((a, o) => a + o.amount, 0)
  const total = Math.max(card.income, outs)
  const short = card.left < 0
  const top = HEAD + 6
  const G = short ? 16 : 0 // the tear: what goes out past the year's income is a separate scrap below it
  // lay the slip out for a given length; the tail below it depends on whether a cut band needs its label under the scrap
  const lay = (SLIP) => {
    const k = SLIP / total
    const end = top + card.income * k // where the year's income runs out
    let y = top
    const bands = [...card.out, ...(card.left > 0 ? [{ label: 'Left over', amount: card.left, left: true }] : [])]
      .map((o) => { const h = o.amount * k; const b = { ...o, y, h }; y += h; return b })
    // each band's label sits in its piece; when the tear cuts a band, in the larger part, or under the scrap when neither part has room
    const place = (b) => {
      const on = Math.min(Math.max(end - b.y, 0), b.h), off = b.h - on
      if (on > 0 && off > 0 && Math.max(on, off) < 20) return null
      return on >= off ? { mid: b.y + on / 2, h: on } : { mid: end + G + off / 2 - 1, h: off }
    }
    const cut = bands.find((b) => !place(b))
    return { end, bands, place, cut, bottom: y, tail: short ? G + (cut ? 62 : 40) : 4 }
  }
  const fitted = (n) => Math.min(620, Math.max(300, (room ?? 0) - top - n))
  let L = lay(room ? fitted(short ? G + 40 : 4) : 410)
  if (room && L.cut) L = lay(fitted(L.tail))
  const { end, bands, place, cut, bottom } = L
  const H = bottom + L.tail
  // a torn edge across the slip at height `at`, as a zigzag; `back` runs it right to left to close a shape
  const tear = (at, back) => Array.from({ length: 28 }, (_, n) => (back ? 27 - n : n))
    .map((n) => `L${((W / 27) * n).toFixed(1)} ${(at + (n % 2 ? 2.5 : -1.5)).toFixed(1)}`).join('')
  const paper = `M0 ${top}H${W}V${end}${tear(end, true)}Z`
  const scrap = `M0 ${end + G}${tear(end + G)}V${bottom + G}H0Z`
  const reveal = calm ? { duration: 0 } : { duration: 1.3, delay: 0.2, ease: [0.3, 0.1, 0.25, 1] }
  const earners = pair ? card.earners : [{ name: 'Your pay', amount: card.income }]
  const py = pair ? 30 : 0 // where the earner pieces start
  return (
    <svg ref={box} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMin meet" className="absolute inset-0 h-full w-full overflow-visible" role="img"
      aria-label={`${usd(card.income)} comes in each year${pair ? `: ${card.earners.map((e) => `${e.name} ${usd(e.amount)}`).join(', ')}` : ''}. ${card.out.map((o) => `${o.label} ${usd(o.amount)}`).join(', ')}. ${short ? `${usd(card.left)} more goes out than comes in.` : `${usd(card.left)} is left over.`}`}>
      <defs>
        <clipPath id="slip-paper"><path d={paper} /></clipPath>
        <clipPath id="slip-over"><path d={scrap} /></clipPath>
        <clipPath id="slip-roll"><motion.rect x="-4" y="0" width={W + 8} initial={{ height: calm ? H + 40 : HEAD + 6 }} animate={{ height: H + 40 }} transition={reveal} /></clipPath>
      </defs>

      {pair && <g fill={MIST}>
        {/* the bracket over both pieces holds the year's income: theirs together */}
        <path d={`M1 ${py - 2}V${py - 8}H${W - 1}V${py - 2}`} stroke={MIST} strokeOpacity=".55" fill="none" />
        <text x="0" y="14" fontSize="15">Together, each year</text>
        <text x={W} y="15" textAnchor="end" fontSize="21" fill="var(--color-brass)" style={{ fontFamily: 'var(--font-serif)', fontVariantNumeric: 'tabular-nums' }}>{usd(card.income)}</text>
      </g>}
      {(() => {
        let x = 0
        return earners.map((e, n) => {
          const w = (e.amount / card.income) * W, at = x; x += w
          return (
            <g key={e.name}>
              <rect x={at + 2} y={py + 2} width={w - 3} height={PIECE} fill={SHADE} />
              <rect x={at} y={py} width={w - 3} height={PIECE} fill={n ? PAPER : MIST} />
              <text x={at + 10} y={py + PIECE / 2 + 5} fontSize={pair ? 13 : 15} fill={INK}><tspan fontWeight="600">{e.name}</tspan></text>
              <text x={at + w - 13} y={py + PIECE / 2 + 5} textAnchor="end" fontSize={pair ? 13 : 16} fontWeight={pair ? 400 : 600} fill={INK} style={{ fontVariantNumeric: 'tabular-nums' }}>
                {usd(e.amount)}{pair ? '' : ' a year'}
              </text>
            </g>
          )
        })
      })()}

      <g clipPath="url(#slip-roll)">
        <path d={paper} fill={SHADE} transform="translate(2 2)" />
        <g clipPath="url(#slip-paper)">
          {bands.map((b, n) => (
            <rect key={b.label} x="0" y={b.y} width={W} height={Math.max(0, b.h - 2)} fill={b.left ? 'var(--color-brass)' : n % 2 ? PAPER : MIST} />
          ))}
        </g>
        {short && <>
          <path d={scrap} fill={SHADE} transform="translate(2 2)" />
          <g clipPath="url(#slip-over)">
            {bands.map((b) => <rect key={b.label} x="0" y={b.y + G} width={W} height={Math.max(0, b.h - 2)} fill="var(--color-signal)" />)}
          </g>
        </>}
        {bands.map((b) => {
          if (!place(b)) return null
          const { mid, h } = place(b)
          return (
            <g key={b.label} fontSize={h >= 22 ? 16 : 14} fill={INK}>
              <text x="12" y={mid + 5} fontWeight={b.left ? 600 : 400}>{b.label}</text>
              <text x={W - 12} y={mid + 5} textAnchor="end" style={{ fontVariantNumeric: 'tabular-nums' }}>{usd(b.amount)}</text>
            </g>
          )
        })}
        {cut && <g fontSize="15" fill={MIST}>
          <path d={`M12 ${bottom + G + 3}v8`} stroke={MIST} strokeOpacity=".6" />
          <text x="0" y={bottom + G + 26}>{cut.label}</text>
          <text x={W} y={bottom + G + 26} textAnchor="end" style={{ fontVariantNumeric: 'tabular-nums' }}>{usd(cut.amount)}</text>
        </g>}
        {short && <text x="0" y={bottom + G + (cut ? 50 : 26)} fontSize="16" fontWeight="600" fill="var(--color-signal)">{usd(card.left)} more goes out than comes in</text>}
      </g>
    </svg>
  )
}

export function Money({ card }) {
  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      {card.said && <p className="mt-2 leading-relaxed text-mist/85">{card.said}</p>}
      <figure className="relative mt-5 min-h-72 flex-1"><Slip card={card} /></figure>
    </>
  )
}

// 3. What the plan is working toward: each dated goal on one line of time, from today to the last goal.
// The line is drawn once; each goal settles on it in turn. Set in HTML, not SVG, so the type keeps its size on a phone.
// Under it, the cash cushion as months in a row of cut squares: the plan's own months-covered figure.
export function Goals({ card }) {
  const calm = useReducedMotion()
  const appear = (n) => (calm ? { duration: 0 } : { duration: 0.4, delay: 0.3 + n * 0.16, ease: 'easeOut' })
  const months = card.cushion_months
  const full = months != null ? Math.floor(Math.min(months, 18)) : 0
  const part = months != null && months < 18 ? months - Math.floor(months) : 0
  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      <p className="mt-2 text-[1.0625rem] leading-relaxed text-mist/85">Every goal in your plan, in the order it comes.</p>
      <ol className="relative mt-6 flex-1 space-y-4 pl-7">
        <motion.span aria-hidden className="absolute bottom-1 left-[7px] top-2 w-[2px] origin-top bg-mist/35"
          initial={{ scaleY: calm ? 1 : 0 }} animate={{ scaleY: 1 }} transition={calm ? { duration: 0 } : { duration: 0.8, ease: 'easeOut' }} />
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
