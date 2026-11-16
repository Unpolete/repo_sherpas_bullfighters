// The cards of the Wrapped, one idea each. Type and the plan's own figures carry every card; nothing is decoration.
import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.div>, which this lint setup does not see
import { useApi, ScoreRise, Scale, Check } from '../shared.jsx'
export { Years } from './years.jsx'
export { Worth, Money, Goals } from './picture.jsx'
import { pathsFor } from './plan.js'
import { ROLE, useTween } from '../charts.jsx'

const variant = (card, worry) => card.variants?.[worry.id] ?? card.variants?.other
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  .then((r) => (r.ok ? r.json() : Promise.reject(r)))

// 3. The question, asked plainly, once they have seen the whole picture.
export function Worry({ card, onWorry }) {
  const calm = useReducedMotion()
  const [picked, setPicked] = useState(null)
  // The answer is confirmed with a check before the story moves on: long enough to see, short enough not to wait.
  const pick = (o) => { if (picked) return; setPicked(o.id); setTimeout(() => onWorry(o), calm ? 120 : 520) }
  return (
    <>
      {/* the question at the top, its answers filling the rest of the card down to the thumb: no empty half screen
          on a tall phone or a computer; each row grows with the space, up to a comfortable height */}
      <h1 className="display text-[2.9rem]">{card.title}</h1>
      <ul className="relative z-10 mt-8 flex flex-1 flex-col border-t border-current/20">
        {card.options.map((o) => (
          <li key={o.id} className="flex max-h-36 flex-1 border-b border-current/20">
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
    </>
  )
}

// Each area of the plan as a bar as long as the points it can earn, filled to the points it has.
// The area they asked about (its `worry` matches the one they picked) is drawn in brass with a mark beside it;
// the weakest area is in the signal colour. When one area is both, it says both.
function Pillars({ pillars, worry }) {
  const tween = useTween()
  const rows = pillars.map((p) => { const [got, max] = p.points.split('/').map(Number); return { ...p, got, max } })
  const most = Math.max(...rows.map((r) => r.max))
  const weak = rows.reduce((a, b) => (b.got / b.max < a.got / a.max ? b : a))
  const asked = worry?.id && worry.id !== 'other' ? rows.find((r) => r.worry && r.worry === worry.id) : null
  const note = (r) => (r === asked && r === weak ? 'What you asked about, and the weakest area' : r === asked ? 'What you asked about' : r === weak ? 'The weakest area' : null)
  return (
    <ul className="space-y-3">
      {rows.map((r, n) => (
        <li key={r.name} className={`relative ${r === asked ? '-mx-3 rounded-sm bg-mist/[0.07] px-3 py-2' : ''} ${r === weak ? 'text-signal' : r === asked ? 'text-brass' : ''}`}>
          <div className="flex items-baseline justify-between gap-4 text-[0.9375rem]">
            <span className={r === asked ? 'font-semibold' : ''}>{r.plain ?? r.name}</span>
            <span className="tabular-nums"><ScoreRise from={0} to={r.got} delay={0.1 + n * 0.05} duration={0.4} /><span className="opacity-70">/{r.max}</span></span>
          </div>
          <div className={`mt-1.5 bg-current/20 ${r === asked ? 'h-3' : 'h-2'}`} style={{ width: `${(r.max / most) * 100}%` }}>
            <motion.div className="h-full origin-left bg-current" style={{ width: `${(r.got / r.max) * 100}%` }}
              initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={tween(0.1 + n * 0.05, 0.4)} />
          </div>
          {note(r) && <p className="mt-1 text-[0.8125rem]">{note(r)}</p>}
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
        <blockquote className="mb-4 border-l-2 border-brass pl-4">
          <p className="display text-[1.3rem] leading-snug italic"><span className="sr-only">You said: </span>“{worry.label}”</p>
        </blockquote>
      )}
      <h1 className="display text-[1.95rem]">{v.headline}</h1>
      <p className="mt-2 leading-relaxed text-mist/85">{v.text}</p>
      <div className="mt-5"><Pillars pillars={card.pillars} worry={worry} /></div>
      <div className="mt-auto pt-4">
        <div className="flex items-baseline justify-between text-[0.9375rem]">
          <span>Your health score</span><span className="tabular-nums">{card.score} <span className="opacity-70">of 100</span></span>
        </div>
        <Scale value={card.score} slide delay={0.1 + card.pillars.length * 0.05} className="mt-2" />
      </div>
    </>
  )
}

// One line of money that splits into two roads, each ending over its choice. A pick draws its road in brass, once.
function Fork({ paths, path }) {
  const calm = useReducedMotion()
  const ends = [23, 77] // over the middle of each choice
  const road = (x) => `M50 0V38C50 66 ${x} 62 ${x} 92V100`
  const k = paths.findIndex((p) => p.id === path)
  return (
    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="my-4 min-h-10 w-full flex-1 text-mist/45">
      {ends.map((x) => <path key={x} d={road(x)} fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />)}
      {/* the road is uncovered from the top: a stretched drawing cannot draw its own length */}
      {k >= 0 && <g key={path}>
        <clipPath id="fork-reveal"><motion.rect x="-5" y="-5" width="110" initial={{ height: calm ? 110 : 0 }} animate={{ height: 110 }} transition={calm ? { duration: 0 } : { duration: 0.7, ease: 'easeInOut' }} /></clipPath>
        <path d={road(ends[k])} clipPath="url(#fork-reveal)" fill="none" stroke="var(--color-brass)" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </g>}
    </svg>
  )
}

// 3. Two uses of the same money, side by side, low where a thumb reaches them. The plan's view appears above them once they have chosen.
export function Tension({ card, worry, path, onPath }) {
  const said = pathsFor(card, worry).find((p) => p.id === path)?.said
  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      <p className="mt-3 leading-relaxed text-mist/85">{variant(card, worry)}</p>
      <Fork paths={pathsFor(card, worry)} path={path} />
      <div>
        {path
          ? (
            <motion.section key={path} className="border-t border-current/20 pt-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.3 }}>
              <h2 className="text-sm font-semibold">What your plan says</h2>
              <p className="mt-2 text-[1.0625rem] leading-relaxed">{said ?? card.detail}</p>
            </motion.section>
          )
          : <p className="display text-[1.5rem] italic">Pick the one you would fund first. Your plan answers.</p>}
        <div className="relative z-10 mt-5 grid grid-cols-[1fr_auto_1fr] items-stretch gap-2.5">
          {pathsFor(card, worry).map((p, k) => [
            k > 0 && <span key="or" className="display self-center text-lg italic text-mist/70">or</span>,
            <button key={p.id} aria-pressed={path === p.id} onClick={() => onPath(p)}
              className={`relative flex min-h-36 flex-col justify-between overflow-hidden rounded-md border p-3.5 text-left transition-[opacity,border-color,color] duration-300 ${
                path === p.id ? 'border-brass text-ink' : `border-current/35 ${path ? 'opacity-60' : ''}`}`}>
              {path === p.id && <motion.span aria-hidden className="absolute inset-0 origin-bottom bg-brass" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.3, ease: 'easeOut' }} />}
              <span className="display relative text-[1.3rem] leading-tight">{p.label}</span>
              <span className="relative mt-3 flex items-center gap-2 text-sm">
                {path === p.id ? <><Check className="size-5" delay={0.2} />Your choice</> : 'Choose'}
              </span>
            </button>,
          ])}
        </div>
      </div>
    </>
  )
}

// 4. The step, large, in plain words; why it answers their worry; then the plan's own words, low on the card.
export function Step({ card, data, worry, family, person }) {
  const m = data.family.moves.find((x) => x.title === card.move)
  // a partner may already have done the plan's first step: say so, and point at the next open one
  const events = useApi(`/api/events/${family}`)
  const doneBy = (title) => events?.filter((e) => e.type === 'step_done' && e.payload?.label === title).at(-1)
  const did = doneBy(card.move)
  const next = did && data.family.moves.find((x) => !doneBy(x.title))
  const who = did && (did.person === person ? 'You' : did.person[0].toUpperCase() + did.person.slice(1))
  return (
    <>
      <h1 className="display text-[2.1rem]">{card.title}</h1>
      <div className="mt-6 border-l-2 border-brass pl-4">
        <p className={`display text-[2.4rem] leading-tight ${did ? 'line-through decoration-ink/40' : ''}`}>{card.move_plain ?? card.move}</p>
        {did && <p className="mt-2 flex items-center gap-2 text-[0.9375rem] font-semibold"><Check ring={false} className="size-5 flex-none text-brass-ink" />
          {who} marked this done{did.created_at ? ` on ${new Date(did.created_at + 'Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}` : ''}.
          {next ? ` Next: ${(next.plain ?? next.title).toLowerCase()}.` : ''}</p>}
      </div>
      <p className="display my-auto py-4 text-[1.2rem] leading-snug text-ink/85">{variant(card, worry)}</p>
      {/* the plan's own wording stays behind Go deeper; here: how to do it, what it's worth, what it moves */}
      <dl className="divide-y divide-ink/15 border-y border-ink/15 text-[0.875rem] leading-snug">
        {m?.how && <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-2"><dt className="text-ink/70">How</dt><dd>{m.how}</dd></div>}
        {m?.impact && <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-2"><dt className="text-ink/70">What it's worth</dt>
          <dd><span className="font-semibold tabular-nums">{m.impact.amount}</span> {m.impact.text}</dd></div>}
        {m && <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-2"><dt className="text-ink/70">Health score</dt>
          <dd className="tabular-nums">{m.score_after > m.score_before ? `${m.score_before} to ${m.score_after}` : `Stays at ${m.score_before} on its own`}</dd></div>}
      </dl>
      {/* act here, or hand it to the advisor: "not now" is always a respectable answer */}
      <div className="relative z-10 mt-3 grid grid-cols-2 gap-3">
        <a href={`/f/${family}/${person}/goals#next`} className="flex min-h-12 items-center justify-center rounded-md bg-ink px-3 text-center font-semibold text-mist">
          {did ? 'See your next step' : 'Start with this step'}
        </a>
        <Once send={() => post('/api/event', { family, person, type: 'advisor_request', payload: { label: `Help me with: ${(card.move_plain ?? card.move).toLowerCase()}` } })}
          done={() => 'Your advisor will see it'}>
          Ask my advisor
        </Once>
      </div>
    </>
  )
}

// Every step of the plan on the score's own 0 to 100 axis: the same track for each, so the points each step adds
// compare by length. The first step is in brass. A step that leaves the score where it is protects what they have:
// it is drawn as protection, with a shield and what it covers, never as an empty bar. What a step is worth in money sits under it.
const Shield = () => (
  <svg viewBox="0 0 16 16" className="size-4 flex-none" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
    <path d="M8 1.75 13.25 3.5v4c0 3.2-2.2 5.6-5.25 6.75C4.95 13.1 2.75 10.7 2.75 7.5v-4z" />
  </svg>
)
function Moves({ moves, first, worth }) {
  const tween = useTween()
  const C = ROLE.light
  const gain = (m) => m.score_after - m.score_before
  const big = moves.reduce((a, b) => (gain(b) > gain(a) ? b : a))
  return (
    <ol className="space-y-3">
      {moves.map((m, n) => {
        const lead = m.title === first, g = gain(m)
        return (
          <li key={m.title}>
            <div className="flex items-baseline justify-between gap-3 text-[0.9375rem] leading-snug">
              <span className={lead ? 'font-semibold' : ''}>{m.plain ?? m.title}</span>
              {g > 0
                ? <span className="flex-none text-sm tabular-nums"><span className="font-semibold">+{g} points</span><span className="sr-only">, from {m.score_before} to {m.score_after}</span></span>
                : <span className="flex flex-none items-center gap-1 text-sm font-semibold"><Shield />Protection<span className="sr-only">: no change to the score on its own</span></span>}
            </div>
            {g > 0
              ? <div className="relative mt-1.5 h-2.5 rounded-[2px]" style={{ background: C.track }} aria-hidden>
                  <div className="absolute inset-y-0 left-0 rounded-l-[2px] bg-ink/25" style={{ width: `${m.score_before}%` }} />
                  <motion.div className="absolute inset-y-0 origin-left rounded-r-[2px]" style={{ left: `calc(${m.score_before}% + 2px)`, width: `calc(${g}% - 2px)`, background: lead ? C.yours : C.own }}
                    initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={tween(n * 0.05, 0.45)} />
                </div>
              : !m.impact && <p className="mt-1 text-sm text-ink/70">Protection: the plan counts it with your other steps.</p>}
            {/* the first step's worth already leads the card: not said twice */}
            {m.impact && !(lead && worth) && <p className="mt-1 text-sm text-ink/75"><span className="font-semibold tabular-nums text-ink">{m.impact.amount}</span> {m.impact.text}</p>}
            {(lead || (m === big && g > 0)) && (
              <p className={`mt-1 text-sm font-semibold ${lead ? 'text-brass-ink' : ''}`}>
                {lead && m === big && g > 0 ? 'Your first step, and the biggest change' : lead ? 'Your first step' : 'The biggest change'}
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
  const worth = data.family.moves.find((m) => m.title === first)?.impact
  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      {/* what the step is worth in money leads; the score is the plan's way of counting it */}
      {worth && (
        <div className="mt-5 border-t border-ink/15 pt-3">
          <p className="display text-[3rem] leading-none tabular-nums text-brass-ink">{worth.amount}</p>
          <p className="mt-1.5 text-[1.0625rem] leading-snug">{worth.text}</p>
        </div>
      )}
      {/* with a money figure leading, the score is one line under it; without one, the score is the headline */}
      {worth
        ? <p className="mt-4 flex items-baseline justify-between gap-3 text-[0.9375rem]"><span className="text-ink/75">Health score after your first step</span>
            <span className="tabular-nums"><span className="text-ink/70">{card.score_before} to </span><span className="display text-[1.75rem] leading-none"><ScoreRise from={card.score_before} to={card.score_after} /></span></span></p>
        : <div className="mt-5 grid grid-cols-2 gap-6 border-t border-ink/15 pt-3">
            <div>
              <p className="text-sm text-ink/70">Today</p>
              <p className="display mt-1 text-[3.75rem] leading-none tabular-nums text-ink/70">{card.score_before}</p>
            </div>
            <div>
              <p className="text-sm text-ink/70">After your first step</p>
              <p className="display mt-1 text-[3.75rem] leading-none tabular-nums"><ScoreRise from={card.score_before} to={card.score_after} /></p>
            </div>
          </div>}
      <Scale value={card.score_after} from={card.score_before} className={`${worth ? 'mt-2' : 'mt-4'} flex-none`} />
      <h2 className="mt-5 text-sm font-semibold">Points each step adds to your health score</h2>
      <div className="mt-3"><Moves moves={data.family.moves} first={first} worth={worth} /></div>
    </>
  )
}

// A button that sends one request and then gives way to what it did. Above the tap zones, so a tap on it stays on the card.
function Once({ send, done, children, className = '' }) {
  const [state, setState] = useState('idle') // idle, busy, a result, or failed
  if (state !== 'idle' && state !== 'busy' && state !== 'failed') {
    return <p role="status" className={`relative z-10 flex min-h-12 items-center gap-2.5 ${className}`}><Check className="size-6 flex-none text-current" delay={0.1} />{done(state)}</p>
  }
  return (
    <div className={`relative z-10 ${className}`}>
      <button disabled={state === 'busy'} onClick={() => { setState('busy'); send().then(setState, () => setState('failed')) }}
        className="flex min-h-12 w-full items-center justify-center rounded-md border border-current/45 px-4 font-semibold disabled:opacity-60">
        {state === 'busy' ? 'Sending…' : children}
      </button>
      {state === 'failed' && <p role="alert" className="mt-2 text-sm">That did not go through. Try again in a moment.</p>}
    </div>
  )
}

// The plan's risk profiles in words a parent would use.
const RISK = {
  conservative: 'Conservative: wants to keep what they have',
  moderate: 'Moderate: prefers a steadier ride',
  growth: 'Growth: fine with bigger ups and downs',
  aggressive: 'Aggressive: wants the most growth, swings and all',
}

// 6. The two of them side by side, row by row, and the one step they share.
export function Couple({ card, family, person }) {
  const events = useApi(`/api/events/${family}`)
  const last = (who, type) => events?.filter((e) => e.person === who && e.type === type).at(-1)?.payload
  const id = (p) => p.name.toLowerCase()
  const cols = [...card.profiles].sort((a, b) => (id(a) === person) - (id(b) === person)) // the partner on the left, you on the right
  const partner = cols.find((p) => id(p) !== person)
  const rows = [
    ['Worried most about', (p) => { const w = last(id(p), 'worry'); return !w ? 'Not answered yet' : w.id === 'other' ? 'Did not pick a listed worry' : w.label }],
    ['Would fund first', (p) => last(id(p), 'choice')?.label ?? 'Not answered yet'],
    ['Comfort with risk', (p) => RISK[p.risk_profile?.toLowerCase()] ?? p.risk_profile],
  ]
  const waiting = events && partner && (!last(id(partner), 'worry') || !last(id(partner), 'choice'))
  return (
    <>
      <h1 className="display text-[2.3rem]">{card.title}</h1>
      {/* two columns that run the height of the card, one each, joined at the foot into the one step they share */}
      <div className="relative mt-6 flex min-h-0 flex-1 flex-col">
        <div aria-hidden className="absolute bottom-0 left-1/2 top-0 w-px bg-ink/20" />
        <div className="grid grid-cols-2 gap-x-6 border-b border-ink/15 pb-2">
          {cols.map((p) => <p key={p.name} className="display text-[1.75rem]">{id(p) === person ? 'You' : p.name}</p>)}
        </div>
        <dl className="flex flex-1 flex-col">
          {rows.map(([label, get]) => (
            <div key={label} className="flex-1 border-b border-ink/15 py-3">
              <dt className="text-sm text-ink/70">{label}</dt>
              <div className="mt-1.5 grid grid-cols-2 gap-x-6 text-[1.0625rem] leading-snug">
                {cols.map((p) => <dd key={p.name} className={`first-letter:uppercase ${get(p) === 'Not answered yet' ? 'italic text-ink/70' : ''}`}>{get(p)}</dd>)}
              </div>
            </div>
          ))}
        </dl>
        {waiting && (
          <Once className="relative mt-4 bg-mist" send={() => post('/api/nudge', { family, person: id(partner), kind: 'partner', from: person })}
            done={() => `Sent to ${partner.name}'s phone`}>
            Ask {partner.name} to answer
          </Once>
        )}
      </div>
      {/* the two columns' lines meet here */}
      <svg aria-hidden viewBox="0 0 100 24" preserveAspectRatio="none" className="h-7 w-full text-ink/45">
        <path d="M25 0C25 14 50 10 50 24M75 0C75 14 50 10 50 24" fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="relative rounded-sm bg-brass/25 px-4 py-4 text-center">
        <p className="text-sm text-ink/80">One step for both of you</p>
        <p className="display mt-1 text-[1.9rem]">{card.move_plain ?? card.move}</p>
      </div>
    </>
  )
}

// The close of the story: a thread drawn through what they told it, what they would fund first,
// and the plan's sentence that joins the two to its first step. The thread draws itself once, top to bottom.
export function End({ card, data, family, person, worry, path }) {
  const calm = useReducedMotion()
  const cards = data.person.cards
  const gain = cards.find((c) => c.type === 'gain'), step = cards.find((c) => c.type === 'step')
  const chosen = pathsFor(cards.find((c) => c.type === 'tension'), worry).find((p) => p.id === path)
  const joins = variant(card, worry)
  const knots = [
    worry.label && worry.id !== 'other' && { key: 'worry', head: 'What keeps you up', body: <p className="text-[1.0625rem] leading-snug">{worry.label}</p> },
    chosen && { key: 'path', head: 'What you would fund first', body: <>
      <p className="text-[1.0625rem] leading-snug">{chosen.label}</p>
    </> },
    { key: 'step', head: 'Where your plan starts', lead: true, body: <>
      <p className="display text-[1.55rem] text-brass">{joins ?? step?.move_plain ?? step?.move}</p>
      {gain && gain.score_after > gain.score_before && <p className="mt-1.5 text-sm text-mist/75">Your health score goes from {gain.score_before} to {gain.score_after}</p>}
    </> },
  ].filter(Boolean)
  const draw = (n) => (calm ? { duration: 0 } : { duration: 0.45, delay: 0.25 + n * 0.45, ease: 'easeInOut' })
  return (
    <>
      <h1 className="display text-[2.4rem]">{card.title ?? `Your story, ${data.person.name}`}</h1>
      <ol className="relative mt-6">
        {knots.map((k, n) => (
          <li key={k.key} className="relative grid grid-cols-[1.75rem_1fr] gap-x-3 pb-5 last:pb-0">
            <svg className="absolute left-0 top-0 h-full w-7 overflow-visible" aria-hidden>
              {n < knots.length - 1 && <motion.line x1="14" x2="14" y1="22" y2="100%" stroke="currentColor" strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="1 0"
                initial={{ pathLength: calm ? 1 : 0 }} animate={{ pathLength: 1 }} transition={draw(n)} />}
              <circle cx="14" cy="11" r={k.lead ? 8 : 5} fill={k.lead ? 'var(--color-brass)' : 'none'} stroke={k.lead ? 'none' : 'currentColor'} strokeWidth="1.5" />
            </svg>
            <span />
            <div>
              <h2 className="text-sm text-mist/75">{k.head}</h2>
              <div className="mt-1">{k.body}</div>
            </div>
          </li>
        ))}
      </ol>
      <Once className="mt-auto pt-5" send={() => post('/api/remind', { family, person })} done={(r) => (r.when ? `We'll remind you in ${r.when}` : `We'll remind you next month`)}>
        Remind me next month
      </Once>
    </>
  )
}
