import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApi, Scale } from './shared.jsx'

const last = (events, who, type) => events.filter((e) => e.person === who && e.type === type).at(-1)?.payload?.label
const all = (events, who, type) => [...new Set(events.filter((e) => e.person === who && e.type === type).map((e) => e.payload?.label))]

// One person's part of the advisor's sheet, with the two reminders that bring them back to their plan.
function Person({ family, p, events, onSent }) {
  const [at, setAt] = useState('')
  const [sent, setSent] = useState(null)
  const worry = last(events, p.id, 'worry'), choice = last(events, p.id, 'choice')
  const asked = all(events, p.id, 'chat_user'), forYou = all(events, p.id, 'advisor_request')
  const nudge = async (kind) => {
    const r = await fetch('/api/nudge', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ family, person: p.id, kind, at: at ? `${at}-01` : undefined }) })
    setSent(r.ok ? await r.json() : { error: true })
    onSent()
  }
  return (
    <section className="border-t border-ink pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display text-[1.75rem]">{p.name}</h2>
        {!worry && <p className="text-sm text-signal-ink">Has not opened the story</p>}
      </div>
      <dl className="mt-2 divide-y divide-ink/15 border-y border-ink/15 text-[0.9375rem]">
        <div className="grid grid-cols-[7.5rem_1fr] gap-3 py-2.5"><dt className="text-ink/70">Worries most about</dt><dd>{worry ?? '—'}</dd></div>
        <div className="grid grid-cols-[7.5rem_1fr] gap-3 py-2.5"><dt className="text-ink/70">Would fund first</dt><dd>{choice ?? '—'}</dd></div>
        {forYou.length > 0 && <div className="grid grid-cols-[7.5rem_1fr] gap-3 py-2.5 border-l-2 border-l-brass bg-white pl-2.5"><dt className="font-semibold">Wants to ask you</dt><div>{forYou.map((q) => <dd key={q}>“{q}”</dd>)}</div></div>}
        {asked.length > 0 && <div className="grid grid-cols-[7.5rem_1fr] gap-3 py-2.5"><dt className="text-ink/70">Asked the Coach</dt><div className="space-y-1">{asked.map((q) => <dd key={q}>“{q}”</dd>)}</div></div>}
      </dl>

      <h3 className="mt-5 text-sm font-semibold">Bring {p.name} back to the plan</h3>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button onClick={() => nudge('date')} className="min-h-11 rounded-md bg-ink px-3 text-sm font-semibold text-mist">Remind of the next goal</button>
        <button onClick={() => nudge('idle')} className="min-h-11 rounded-md border border-ink/40 px-3 text-sm font-semibold">Remind of the open step</button>
      </div>
      <label className="mt-3 grid grid-cols-[7.5rem_1fr] items-center gap-3 text-sm text-ink/70">Send as if today were
        <input type="month" value={at} onChange={(e) => setAt(e.target.value)} className="min-h-11 min-w-0 rounded-md border border-ink/30 bg-white px-2 text-ink" />
      </label>
      {sent && <p className="mt-3 border-l-2 border-ink/30 bg-white px-3 py-2.5 text-sm leading-relaxed" role="status">
        {sent.error ? 'The reminder could not be sent. Try again in a minute.' : <>
          <span className="font-semibold">{sent.sent ? 'Sent over WhatsApp: ' : 'Sent to the phone preview: '}</span>{sent.text.replace(/\s*https?:\/\/\S+$/, '')}
        </>}
      </p>}
      <Link to={`/phone/${family}/${p.id}`} className="mt-2 inline-flex min-h-11 items-center text-sm underline decoration-ink/40 underline-offset-4">Open {p.name}'s phone</Link>
    </section>
  )
}

// What the advisor sees before the meeting: what each person said, chose, asked and did.
export default function Advisor() {
  const { family } = useParams()
  const families = useApi('/api/families')
  const [tick, setTick] = useState(0)
  const events = useApi(`/api/events/${family}?${tick}`)
  const f = families?.find((x) => x.id === family)
  const story = useApi(f ? `/api/story/${family}/${f.people[0].id}` : null)
  if (!f || !events || !story?.family) return null
  const done = new Set(events.filter((e) => e.type === 'step_done').map((e) => e.payload?.label))
  return (
    <main className="min-h-dvh bg-mist text-ink">
      <div className="mx-auto max-w-4xl px-5 pb-12 pt-8">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-ink pb-4">
        <div>
          <h1 className="display text-[2.25rem]">{f.household}</h1>
          <p className="mt-1 text-sm text-ink/70">{f.city}{story.family.kids.length > 0 && `, children ${story.family.kids.map((k) => `${k.name} (${k.age})`).join(' and ')}`}</p>
        </div>
        <div className="w-40">
          <p className="flex items-baseline justify-between text-sm"><span className="text-ink/70">Health score</span><span className="display text-[1.75rem] tabular-nums">{f.score}</span></p>
          <Scale value={f.score} />
        </div>
      </header>
      <p className="mt-3 text-sm text-ink/80">Before you meet: what they told the app in their own words.</p>

      <h2 className="mt-7 text-sm font-semibold">Steps of the plan</h2>
      <table className="mt-2 w-full border-y border-ink/15 text-[0.9375rem]">
        <tbody className="divide-y divide-ink/15">
          {story.family.moves.map((m, k) => (
            <tr key={m.title}>
              <td className="w-6 py-2.5 align-baseline tabular-nums text-ink/70">{k + 1}</td>
              <td className="py-2.5 pr-3 align-baseline">{m.plain ?? m.title}</td>
              <td className="whitespace-nowrap py-2.5 pr-3 text-right align-baseline tabular-nums text-ink/70">{m.score_after > m.score_before ? `${m.score_before} to ${m.score_after}` : 'No change'}</td>
              <td className={`w-12 py-2.5 text-right align-baseline text-sm ${done.has(m.title) ? 'font-semibold text-brass-ink' : 'text-ink/70'}`}>{done.has(m.title) ? 'Done' : 'Open'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-9 grid gap-9 md:grid-cols-2">
        {f.people.map((p) => <Person key={p.id} family={family} p={p} events={events} onSent={() => setTick((t) => t + 1)} />)}
      </div>
      </div>
    </main>
  )
}
