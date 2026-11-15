import { Scale } from './shared.jsx'
import { usd, minus, compact, Spark, ROLE } from './charts.jsx'

// The figures that matter, read only from their story: what's theirs, the year's balance, the score, the cash cushion,
// and the plan's projection of their savings as a sparkline. A calm statement under hairlines, not a wall of tiles.
// Today's figures are exact, as on the story cards; the projection is compact, as on the years card.
function Fig({ label, note, value, tone = '', children, className = '' }) {
  return (
    <div className={`min-w-0 border-b border-ink/15 py-3 ${className}`}>
      <dt className="text-sm text-ink/75">{label}</dt>
      <dd className={`display mt-1 text-[1.75rem] leading-none ${tone}`}>{value}</dd>
      {note && <dd className="mt-1 text-[0.8125rem] text-ink/70">{note}</dd>}
      {children && <dd className="mt-2">{children}</dd>}
    </div>
  )
}
export function KeyFigures({ data, score, advisor = false }) {
  const card = (t) => data.person.cards.find((c) => c.type === t)
  const worth = card('worth'), money = card('money'), goals = card('goals'), years = card('years')
  const short = money && money.left < 0
  const months = goals?.cushion_months, target = goals?.cushion_target
  // "Low" only against the plan's own recommended range, never on our own threshold alone
  const low = months != null && target && months < 3
  const runs = years?.runs_out_year
  const series = years && (runs ? years.series.filter((d) => d.year <= runs) : years.series)
  // the point labelled on the sparkline: their retirement, as on the years card (the peak can read like a promise)
  const retires = (years?.milestones ?? []).filter((m) => m.label.endsWith(' retires')).sort((a, b) => a.year - b.year)
  const retYear = (retires.find((m) => m.label === `${data.person.name} retires`) ?? retires[0])?.year
  const ret = series?.findIndex((d) => d.year === retYear)
  // once a done step moves the score, every other figure here is still the plan's figure from before the steps
  const moved = score > data.family.score
  const C = ROLE.light
  const scoreCell = { label: 'Health score', value: <>{score} <span className="text-base text-ink/70">of 100</span></>,
    // once a done step moves it, show where it started; the plan scores steps one by one, so "at least"
    note: moved ? `Was ${data.family.score}. At least ${score} with ${advisor ? 'the' : 'your'} steps done, as the plan scores them` : undefined,
    children: <Scale value={score} from={moved ? data.family.score : undefined} /> }
  // each figure as the props of one Fig, so the grid can draw the hairline between columns on the cell itself
  const cells = [
    moved && { key: 'score', ...scoreCell },
    worth && { key: 'worth', label: "What's yours", value: usd(worth.net_worth), note: `Today: own ${usd(worth.assets)}, owe ${usd(worth.debts)}`,
      // what they own, as one thin bar: the owed part, then what's yours
      children: worth.net_worth > 0 && worth.debts > 0 && <div className="flex h-2 gap-[2px]" aria-hidden>
        <span className="rounded-l-full" style={{ width: `${(worth.debts / worth.assets) * 100}%`, background: C.neutral }} />
        <span className="flex-1 rounded-r-full" style={{ background: C.yours }} />
      </div> },
    money && { key: 'money', label: short ? 'Short each year' : 'Left over each year', value: short ? minus(-money.left) : usd(money.left),
      tone: short ? 'text-signal-ink' : '', note: short ? 'More goes out than comes in' : 'After bills, saving and debts' },
    !moved && { key: 'score', ...scoreCell },
    months != null && { key: 'cushion', label: low ? <>Cash cushion · <span className="font-semibold text-signal-ink">Low</span></> : 'Cash cushion',
      value: `${months} ${months === 1 ? 'month' : 'months'}`, tone: low ? 'text-signal-ink' : '',
      note: low ? `Of essential spending. Your plan recommends ${target[0]} to ${target[1]} months` : 'Of essential spending, in cash' },
  ].filter(Boolean)
  // the score first and full width when it has moved, then the plan's own figures under a caption that says so
  const [lead, ...rest] = moved ? cells : [null, ...cells]
  const { key: _key, ...first } = lead ?? {} // the key is not a prop
  return (
    <section aria-label="Your key figures" className="mt-5">
      {lead && <dl className="border-t border-ink/15"><Fig {...first} /></dl>}
      {moved && <p className="pt-3 text-sm font-semibold text-ink/75">{advisor ? 'The plan before the steps' : 'Your plan before your steps'}</p>}
      <dl className={`grid grid-cols-2 ${moved ? '' : 'border-t border-ink/15'}`}>
        {rest.map(({ key, ...c }, k) => <Fig key={key} {...c} className={k % 2 ? 'border-l border-ink/15 pl-4' : 'pr-4'} />)}
      </dl>
      {series && (
        <div className="border-b border-ink/15 py-3">
          <p className="text-sm text-ink/75">Savings and investments, projected (future dollars)</p>
          <div className="mt-2 flex items-center justify-between gap-3 text-[0.9375rem] tabular-nums">
            <span className="flex-none">Today {compact(series[0].invested)}</span>
            <Spark values={series.map((d) => d.invested)} w={84} h={32} color={C.yours} end={runs ? C.short : C.yours} mark={ret >= 0 ? ret : undefined} />
            {runs
              ? <span className="flex-none font-semibold text-signal-ink">Runs out {runs}</span>
              : <span className="flex-none">{series.at(-1).year}: {compact(series.at(-1).invested)}</span>}
          </div>
          {ret >= 0 && <p className="mt-1 text-center text-sm tabular-nums text-ink/75">{compact(series[ret].invested)} at retirement, {series[ret].year}</p>}
        </div>
      )}
    </section>
  )
}
