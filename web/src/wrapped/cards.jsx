// The cards of the Wrapped, one idea each. Type and the plan's own figures carry every card; nothing is decoration.
import { motion } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.div>, which this lint setup does not see
import { useApi, ScoreRise, Scale } from '../shared.jsx'

const names = (kids) => kids.map((k) => k.name).join(' and ')
const variant = (card, worry) => card.variants?.[worry.id] ?? card.variants?.other

// 1. The question, asked plainly, with whom the plan was prepared for at the foot of the page.
export function Worry({ card, data, onWorry }) {
  const f = data.family
  return (
    <>
      <h1 className="display text-[2.6rem]">{card.title}</h1>
      <ul className="relative z-10 mt-8 border-t border-current/20">
        {card.options.map((o) => (
          <li key={o.id} className="border-b border-current/20">
            <button onClick={() => onWorry(o)} className="group flex min-h-14 w-full items-center justify-between gap-5 py-3 text-left text-[1.0625rem] leading-snug">
              {o.label}
              <span className="size-5 flex-none rounded-full border border-current/50 group-hover:border-brass group-active:bg-brass" />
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
            <span>{r.name}</span><span className="tabular-nums">{r.got} <span className="opacity-70">of {r.max}</span></span>
          </div>
          <div className="mt-1.5 h-1.5 bg-current/20" style={{ width: `${(r.max / most) * 100}%` }}>
            <motion.div className="h-full origin-left bg-current" style={{ width: `${(r.got / r.max) * 100}%` }}
              initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.6, delay: 0.15 + n * 0.07, ease: 'easeOut' }} />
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
        <Scale value={card.score} className="mt-2" />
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
            className={`flex min-h-28 flex-col justify-between rounded-md border p-3.5 text-left transition-colors duration-300 ${
              path === p.id ? 'border-brass bg-brass text-ink' : `border-current/35 ${path ? 'opacity-60' : ''}`}`}>
            <span className="display text-[1.3rem] leading-tight">{p.label}</span>
            <span className="mt-3 text-sm">{path === p.id ? 'Your choice' : 'Choose'}</span>
          </button>,
        ])}
      </div>
      {path
        ? (
          <motion.section className="mt-7 border-t border-current/20 pt-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}>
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

// 5. Before and after, as two figures and one scale.
export function Gain({ card }) {
  return (
    <>
      <h1 className="display text-[2.4rem]">{card.title}</h1>
      <div className="my-auto pb-10">
        <div className="grid grid-cols-2 gap-6 border-t border-ink/15 pt-4">
          <div>
            <p className="text-sm text-ink/70">Today</p>
            <p className="display mt-1 text-[5rem] leading-none tabular-nums text-ink/70">{card.score_before}</p>
          </div>
          <div>
            <p className="text-sm text-ink/70">After your first step</p>
            <p className="display mt-1 text-[5rem] leading-none tabular-nums"><ScoreRise from={card.score_before} to={card.score_after} /></p>
          </div>
        </div>
        <Scale value={card.score_after} from={card.score_before} className="mt-6" />
        <p className="mt-6 text-sm text-ink/70">Your health score, out of 100</p>
      </div>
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
