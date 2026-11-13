import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApi } from './shared.jsx'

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
    <section className="border-t border-midnight/20 py-6">
      <h2 className="display text-3xl">{p.name}</h2>
      {!worry && <p className="mt-2">{p.name} has not opened their story yet.</p>}
      <dl className="mt-3 space-y-3">
        {worry && <div><dt className="font-semibold">Worries most about</dt><dd>{worry}</dd></div>}
        {choice && <div><dt className="font-semibold">Would fund first</dt><dd>{choice}</dd></div>}
        {forYou.length > 0 && <div className="rounded-2xl bg-daylight p-4"><dt className="font-semibold">Wants to ask you</dt>{forYou.map((q) => <dd key={q}>“{q}”</dd>)}</div>}
        {asked.length > 0 && <div><dt className="font-semibold">Asked the Coach</dt>{asked.map((q) => <dd key={q}>“{q}”</dd>)}</div>}
      </dl>

      <h3 className="mt-5 font-semibold">Bring {p.name} back to the plan</h3>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button onClick={() => nudge('date')} className="rounded-full bg-midnight px-4 py-2 font-semibold text-paper">Remind of the next goal</button>
        <button onClick={() => nudge('idle')} className="rounded-full border border-midnight/40 px-4 py-2 font-semibold">Remind of the open step</button>
      </div>
      <label className="mt-3 block text-sm">Send it as if today were{' '}
        <input type="month" value={at} onChange={(e) => setAt(e.target.value)} className="rounded-lg border border-midnight/40 bg-white px-2 py-1" />
      </label>
      {sent && <p className="mt-3 rounded-2xl bg-white p-4" role="status">
        {sent.error ? 'The reminder could not be sent. Try again in a minute.' : <>
          <span className="font-semibold">{sent.sent ? 'Sent over WhatsApp: ' : 'Sent to the phone preview: '}</span>{sent.text.replace(/\s*https?:\/\/\S+$/, '')}
        </>}
      </p>}
      <Link to={`/phone/${family}/${p.id}`} className="mt-3 inline-block underline underline-offset-4">Open {p.name}'s phone</Link>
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
  const story = useApi(f ? `/api/story/${family}/${f.people[0].id}` : '/api/families')
  if (!f || !events || !story?.family) return null
  const done = new Set(events.filter((e) => e.type === 'step_done').map((e) => e.payload?.label))
  return (
    <main className="mx-auto min-h-dvh max-w-md bg-paper px-6 py-10 text-midnight">
      <h1 className="display text-5xl">{f.household}, before you meet</h1>
      <p className="mt-3 text-lg">What they told the app in their own words. Their plan scores {f.score} out of 100.</p>

      <h2 className="mt-8 font-semibold">Steps of the plan</h2>
      <ol className="mt-2 divide-y divide-midnight/15 border-y border-midnight/15">
        {story.family.moves.map((m, k) => (
          <li key={m.title} className="flex gap-3 py-3">
            <span className="w-6 tabular-nums">{k + 1}.</span>
            <span className="flex-1">{m.plain ?? m.title}</span>
            <span className={done.has(m.title) ? 'font-semibold' : 'opacity-60'}>{done.has(m.title) ? 'Done' : 'Open'}</span>
          </li>
        ))}
      </ol>

      <div className="mt-8">
        {f.people.map((p) => <Person key={p.id} family={family} p={p} events={events} onSent={() => setTick((t) => t + 1)} />)}
      </div>
    </main>
  )
}
