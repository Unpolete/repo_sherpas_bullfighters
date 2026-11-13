// The cards of the Wrapped, one idea each. Type and the plan's own figures carry every card; nothing is decoration.
import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.div>, which this lint setup does not see
import { useApi, ScoreRise, Scale, Check } from '../shared.jsx'
export { Years } from './years.jsx'

const names = (kids) => kids.map((k) => k.name).join(' and ')
const variant = (card, worry) => card.variants?.[worry.id] ?? card.variants?.other

// 1. The question, asked plainly, with whom the plan was prepared for at the foot of the page.
export function Worry({ card, data, onWorry }) {
  const f = data.family
  const calm = useReducedMotion()
  const [picked, setPicked] = useState(null)
  // The answer is confirmed with a check before the story moves on: long enough to see, short enough not to wait.
  const pick = (o) => { if (picked) return; setPicked(o.id); setTimeout(() => onWorry(o), calm ? 120 : 520) }
  return (
    <>
      <h1 className="display text-[2.6rem]">{card.title}</h1>
      <ul className="relative z-10 mt-8 border-t border-current/20">
        {card.options.map((o) => (
          <li key={o.id} className="border-b border-current/20">
            <button onClick={() => pick(o)} aria-pressed={picked === o.id}
              className={`group flex min-h-14 w-full items-center justify-between gap-5 py-3 text-left text-[1.0625rem] leading-snug transition-opacity duration-300 ${picked && picked !== o.id ? 'opacity-40' : ''}`}>
              {o.label}
              <span className={`relative size-6 flex-none rounded-full border transition-colors duration-200 ${picked === o.id ? 'border-brass bg-brass text-ink' : 'border-current/50 group-hover:border-brass'}`}>
                {picked === o.id && <Check ring={false} className="absolute inset-0.5" />}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <footer className="mt-auto pt-6 text-sm leading-relaxed text-mist/70">
        <p className="text-balance">Prepared for {f.household}{f.kids.length > 0 && `, with ${names(f.kids)}`}</p>
        <p>{f.city}</p>
      </footer>
    </>
  )
}

// Each area of the plan as a bar as long as the points it can earn, filled to the points it has. The weakest is marked.
function Pillars({ pillars }) {
  const rows = pillars.map((p) => { const [got, max] = p.points.split('/').map(Number); return { ...p, got, max } })
  const most = Math.max(...rows.map((r) => r.max))
  const weak = rows.reduce((a, b) => (b.got / b.max < a.got / a.max ? b : a))
  return (
    <ul className="space-y-3.5">
      {rows.map((r, n) => (
        <li key={r.name} className={r === weak ? 'text-signal' : ''}>
          <div className="flex items-baseline justify-between gap-4 text-[0.9375rem]">
            <span>{r.name}</span>
            <span className="tabular-nums"><ScoreRise from={0} to={r.got} delay={0.25 + n * 0.22} duration={0.55} /><span className="opacity-70">/{r.max}</span></span>
          </div>
          <div className="mt-1.5 h-2 bg-current/20" style={{ width: `${(r.max / most) * 100}%` }}>
            <motion.div className="h-full origin-left bg-current" style={{ width: `${(r.got / r.max) * 100}%` }}
              initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.55, delay: 0.25 + n * 0.22, ease: 'easeOut' }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

// 2. Their own words first, then the plan's areas, and the score last as context.
export function How({ card, worry }) {
  const v = variant(card, worry)
  return (
    <>
      {worry.label && worry.id !== 'other' && (
        <blockquote className="mb-6 border-l-2 border-brass pl-4">
          <p className="display text-[1.5rem] italic"><span className="sr-only">You said: </span>“{worry.label}”</p>
        </blockquote>
      )}
      <h1 className="display text-[2.1rem]">{v.headline}</h1>
      <p className="mt-3 leading-relaxed text-mist/85">{v.text}</p>
      <div className="mt-7"><Pillars pillars={card.pillars} /></div>
      <div className="mt-auto pt-6">
        <div className="flex items-baseline justify-between text-[0.9375rem]">
          <span>Your health score</span><span className="tabular-nums">{card.score} <span className="opacity-70">of 100</span></span>
        </div>
        <Scale value={card.score} slide delay={0.25 + card.pillars.length * 0.22} className="mt-2" />
      </div>
    </>
  )
}

// 3. Two uses of the same money, side by side. The plan's view appears once they have chosen.
export function Tension({ card, worry, path, onPath }) {
  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      <p className="mt-3 leading-relaxed text-mist/85">{variant(card, worry)}</p>
      <div className="relative z-10 mt-7 grid grid-cols-[1fr_auto_1fr] items-stretch gap-2.5">
        {card.paths.map((p, k) => [
          k > 0 && <span key="or" className="display self-center text-lg italic text-mist/70">or</span>,
          <button key={p.id} aria-pressed={path === p.id} onClick={() => onPath(p)}
            className={`relative flex min-h-32 flex-col justify-between overflow-hidden rounded-md border p-3.5 text-left transition-[opacity,border-color,color] duration-300 ${
              path === p.id ? 'border-brass text-ink' : `border-current/35 ${path ? 'opacity-60' : ''}`}`}>
            {path === p.id && <motion.span aria-hidden className="absolute inset-0 origin-bottom bg-brass" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.3, ease: 'easeOut' }} />}
            <span className="display relative text-[1.3rem] leading-tight">{p.label}</span>
            <span className="relative mt-3 flex items-center gap-2 text-sm">
              {path === p.id ? <><Check className="size-5" delay={0.2} />Your choice</> : 'Choose'}
            </span>
          </button>,
        ])}
      </div>
      {path
        ? (
          <motion.section key={path} className="mt-7 border-t border-current/20 pt-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.3 }}>
            <h2 className="text-sm font-semibold">What your plan says</h2>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-mist/85">{card.detail}</p>
          </motion.section>
        )
        : <p className="mt-5 text-sm text-mist/70">If only one could come first.</p>}
    </>
  )
}

// 4. The step, in plain words and in the plan's words, with what it does to the score.
export function Step({ card, data, worry, path }) {
  const m = data.family.moves.find((x) => x.title === card.move)
  // what the plan answers to the path they picked on the previous card
  const said = data.person.cards.find((c) => c.type === 'tension')?.paths.find((p) => p.id === path)?.said
  return (
    <>
      <h1 className="display text-[2.1rem]">{card.title}</h1>
      <div className="mt-6 border-l-2 border-brass pl-4">
        <p className="display text-[2rem]">{card.move_plain ?? card.move}</p>
      </div>
      {said && <p className="mt-5 font-medium leading-relaxed">{said}</p>}
      <p className={`${said ? 'mt-3' : 'mt-5'} leading-relaxed text-ink/80`}>{variant(card, worry)}</p>
      <dl className="mt-7 divide-y divide-ink/15 border-y border-ink/15 text-[0.9375rem]">
        <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-3"><dt className="text-ink/70">In your plan</dt><dd>{card.action}</dd></div>
        {card.effort && <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-3"><dt className="text-ink/70">Effort</dt><dd className="first-letter:uppercase">{card.effort}</dd></div>}
        {m && <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-3"><dt className="text-ink/70">Health score</dt>
          <dd className="tabular-nums">{m.score_after > m.score_before ? `${m.score_before} to ${m.score_after}` : `Stays at ${m.score_before} on its own`}</dd></div>}
      </dl>
    </>
  )
}

// Every step of the plan on the score's own 0 to 100 axis, from where they are to where the step takes them.
// A step that leaves the score where it is protects what they have, so it says so instead of drawing nothing.
function Moves({ moves, first }) {
  const gain = (m) => m.score_after - m.score_before
  const big = moves.reduce((a, b) => (gain(b) > gain(a) ? b : a))
  return (
    <ol className="space-y-3.5">
      {moves.map((m, n) => {
        const lead = m.title === first
        return (
          <li key={m.title}>
            <div className="flex items-baseline justify-between gap-3 text-[0.9375rem] leading-snug">
              <span className={lead ? 'font-semibold' : ''}>{m.plain ?? m.title}</span>
              <span className="flex-none text-sm tabular-nums text-ink/70">{gain(m) > 0 ? `${m.score_before} to ${m.score_after}` : 'Protection'}</span>
            </div>
            {gain(m) > 0
              ? <div className="relative mt-1.5 h-2.5 bg-ink/10">
                  <div className="absolute inset-y-0 left-0 bg-ink/25" style={{ width: `${m.score_before}%` }} />
                  <motion.div className={`absolute inset-y-0 origin-left ${lead ? 'bg-brass' : 'bg-ink'}`} style={{ left: `${m.score_before}%`, width: `${gain(m)}%` }}
                    initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.6, delay: 2 + n * 0.25, ease: 'easeOut' }} />
                </div>
              : <p className="mt-1 text-sm text-ink/70">Protects what you have. No change to the score on its own.</p>}
            {(lead || m === big) && gain(m) > 0 && (
              <p className={`mt-1 text-sm font-semibold ${lead ? 'text-brass-ink' : ''}`}>
                {lead && m === big ? 'Your first step, and the biggest change' : lead ? 'Your first step' : 'The biggest change'}
              </p>
            )}
          </li>
        )
      })}
    </ol>
  )
}

// 5. Before and after, then every step of the plan side by side, the first one in brass.
export function Gain({ card, data }) {
  const first = data.person.cards.find((c) => c.type === 'step')?.move
  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      <div className="mt-5 grid grid-cols-2 gap-6 border-t border-ink/15 pt-3">
        <div>
          <p className="text-sm text-ink/70">Today</p>
          <p className="display mt-1 text-[3.75rem] leading-none tabular-nums text-ink/70">{card.score_before}</p>
        </div>
        <div>
          <p className="text-sm text-ink/70">After your first step</p>
          <p className="display mt-1 text-[3.75rem] leading-none tabular-nums"><ScoreRise from={card.score_before} to={card.score_after} /></p>
        </div>
      </div>
      <Scale value={card.score_after} from={card.score_before} className="mt-4" />
      <h2 className="mt-7 text-sm font-semibold">Every step in your plan, out of 100</h2>
      <div className="mt-3"><Moves moves={data.family.moves} first={first} /></div>
    </>
  )
}

// 6. The two of them side by side, row by row, and the one step they share.
export function Couple({ card, data, family, person }) {
  const events = useApi(`/api/events/${family}`)
  const last = (who, type) => events?.filter((e) => e.person === who && e.type === type).at(-1)?.payload?.label
  const id = (p) => p.name.toLowerCase()
  const cols = [...card.profiles].sort((a, b) => (id(a) === person) - (id(b) === person)) // the partner on the left, you on the right
  const rows = [
    ['Worried most about', (p) => last(id(p), 'worry') ?? 'Not answered yet'],
    ['Would fund first', (p) => last(id(p), 'choice') ?? 'Not answered yet'],
    ['Comfort with risk', (p) => p.risk_profile],
  ]
  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      <div className="mt-7 grid grid-cols-2 gap-x-5 border-b border-ink/15 pb-2">
        {cols.map((p) => <p key={p.name} className="display text-[1.6rem]">{id(p) === person ? 'You' : p.name}</p>)}
      </div>
      <dl>
        {rows.map(([label, get]) => (
          <div key={label} className="border-b border-ink/15 py-3">
            <dt className="text-sm text-ink/70">{label}</dt>
            <div className="mt-1 grid grid-cols-2 gap-x-5 text-[0.9375rem] leading-snug">
              {cols.map((p) => <dd key={p.name} className="first-letter:uppercase">{get(p)}</dd>)}
            </div>
          </div>
        ))}
      </dl>
      <div className="mt-auto border-l-2 border-brass pl-4 pt-1">
        <p className="text-sm text-ink/70">One step for both of you</p>
        <p className="display mt-1 text-[1.75rem]">{card.move_plain ?? card.move}</p>
        {(() => {
          // the plan's answer to this person's own pick, so their choice and the shared step read as one story
          const mine = last(person, 'choice')
          const said = data?.person.cards.find((c) => c.type === 'tension')?.paths.find((p) => p.label === mine)?.said
          return said && <p className="mt-2 text-[0.9375rem] leading-snug text-ink/80">{said}</p>
        })()}
      </div>
    </>
  )
}

// The close of the story: what they told it and what it gave back, in four lines, each settling in turn.
export function End({ data, worry, path }) {
  const cards = data.person.cards
  const step = cards.find((c) => c.type === 'step'), gain = cards.find((c) => c.type === 'gain')
  const chosen = cards.find((c) => c.type === 'tension')?.paths.find((p) => p.id === path)
  const rows = [
    worry.label && worry.id !== 'other' && ['What keeps you up', worry.label],
    chosen && ['What you would fund first', chosen.label],
    step && ['Your first step', step.move_plain ?? step.move],
    gain && ['Your health score', `${gain.score_before} to ${gain.score_after}`],
  ].filter(Boolean)
  return (
    <>
      <Check className="w-12 text-brass" delay={0.25} />
      <h1 className="display mt-7 text-[2.5rem]">Your story, {data.person.name}</h1>
      <dl className="mt-7 border-t border-current/20">
        {rows.map(([k, v], n) => (
          <motion.div key={k} className="grid grid-cols-[7.5rem_1fr] gap-4 border-b border-current/20 py-3.5"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.55 + n * 0.18, duration: 0.35 }}>
            <dt className="text-sm text-mist/70">{k}</dt><dd className={k === 'Your first step' ? 'display text-[1.35rem] leading-tight' : ''}>{v}</dd>
          </motion.div>
        ))}
      </dl>
    </>
  )
}
