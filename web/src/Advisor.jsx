import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useApi, Scale, useSession, scoreNow, userOf, DEMO_CODE, ADVISOR_USER, ThemeToggle } from './shared.jsx'
import { KeyFigures } from './KeyFigures.jsx'
import { usd } from './charts.jsx'
import { pathsFor } from './wrapped/plan.js'

const lastEvent = (events, who, type) => events.filter((e) => e.person === who && e.type === type).at(-1)
const last = (events, who, type) => lastEvent(events, who, type)?.payload?.label
const all = (events, who, type) => [...new Set(events.filter((e) => e.person === who && e.type === type).map((e) => e.payload?.label))]
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1)
// "Something else" is not a worry to quote back: say they did not pick one from the list
const unlisted = (w) => w?.id === 'other'
const worrySaid = (name, w) => (unlisted(w) ? `${name} did not pick a listed worry` : `${name} worries most about “${lower(w.label)}”`)
const post = (body, path = '/api/nudge') => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  .then((r) => (r.ok ? r.json() : { error: true })).catch(() => ({ error: true }))

// What the advisor can read from the answers, before the meeting: one plain sentence each, most useful first.
// Built only from what the family told the app and the plan's own first step; nothing is inferred beyond that.
function readings({ people, events, tension, first, done, moves, doneSet }) {
  const out = []
  // progress first: how far the family got, who did it, and what is next
  const did = events.filter((e) => e.type === 'step_done')
  if (did.length) {
    const by = [...new Set(did.map((e) => people.find((p) => p.id === e.person)?.name).filter(Boolean))]
    const next = moves.find((m) => !doneSet.has(m.title))
    out.push({ kind: 'progress', text: `${doneSet.size} of ${moves.length} steps done, by ${by.join(' and ')}.${next ? ` Next is ${lower(next.plain ?? next.title)}${people.length > 1 ? ': decide it with both of you' : ''}.` : ''}` })
  }
  const answers = people.map((p) => ({
    p, worry: lastEvent(events, p.id, 'worry')?.payload, choice: lastEvent(events, p.id, 'choice')?.payload,
    remind: lastEvent(events, p.id, 'remind_me')?.payload,
  }))
  for (const { p, worry, choice } of answers) {
    if (!worry) { out.push({ who: p, kind: 'silent', text: `${p.name} has not answered yet, so you only have ${people.length > 1 ? 'one side' : 'the plan'} before the meeting.` }); continue }
    const said = worrySaid(p.name, worry)
    if (!choice) { out.push({ who: p, text: `${said}, and stopped before choosing what to fund first.` }); continue }
    const side = tension?.plan_path
    const step = lower(first.plain ?? first.title)
    // what the story answered their choice: when it said the first step protects that choice too, it is not a clash
    const reply = pathsFor(tension, worry).find((x) => x.id === choice.id)?.said
    const protects = reply && /\bprotects\b.*\btoo\b/.test(reply)
    if (done) out.push({ who: p, text: `${said} and would fund “${lower(choice.label)}” first. The first step, ${step}, is already done.` })
    else if (side && choice.id !== side && protects)
      out.push({ who: p, kind: 'against', text: `${said}, and chose “${lower(choice.label)}” first; the plan starts with ${step}, which also protects ${lower(choice.label)}. Confirm it with them.` })
    else if (side && choice.id !== side)
      out.push({ who: p, kind: 'against', text: `${said}, and would fund “${lower(choice.label)}” first. That goes against step 1, ${step}: explain why the plan starts there.` })
    else if (side)
      out.push({ who: p, text: `${said} and would fund “${lower(choice.label)}” first, which agrees with step 1. A good moment to confirm it.` })
    else
      out.push({ who: p, text: `${said} and would fund “${lower(choice.label)}” first. The plan's first step, ${step}, does not settle that choice: it is the conversation to have.` })
  }
  const [a, b] = answers
  if (b && a.worry && b.worry && a.worry.id !== b.worry.id)
    out.unshift({ kind: 'couple', text: unlisted(a.worry) || unlisted(b.worry)
      ? `${worrySaid(a.p.name, a.worry)}; ${worrySaid(b.p.name, b.worry)}. Open with both.`
      : `${a.p.name} and ${b.p.name} worry about different things: “${lower(a.worry.label)}” and “${lower(b.worry.label)}”. Open with both.` })
  if (b && a.choice && b.choice && a.choice.id !== b.choice.id)
    out.unshift({ kind: 'couple', text: `They disagree on what comes first: ${a.p.name} would fund “${lower(a.choice.label)}”, ${b.p.name} “${lower(b.choice.label)}”. This is the meeting's main topic.` })
  // a reminder asked for stays on the list until one is sent after it
  const sentAfter = (p) => events.findLastIndex((e) => e.person === p.id && e.type === 'remind_me') < events.findLastIndex((e) => e.person === p.id && e.type === 'nudge_sent' && e.payload?.kind === 'remind')
  for (const { p, remind } of answers) if (remind && !sentAfter(p)) out.push({ who: p, kind: 'remind', at: remind.at, text: `${p.name} asked to be reminded in ${remind.label}.` })
  return out
}

// Everything the sheet reads from one family's events and plan: steps done, the score now, and the readings.
function read(f, events, story) {
  const done = new Set(events.filter((e) => e.type === 'step_done').map((e) => e.payload?.label))
  const moves = story.family.moves
  const tension = story.person.cards.find((c) => c.type === 'tension')
  const notes = readings({ people: f.people, events, tension, first: moves[0], done: done.has(moves[0].title), moves, doneSet: done })
  return { done, moves, tension, notes, score: scoreNow(story.family, done) }
}

// The one reason a family needs the advisor now, most urgent first; a family with none sorts last.
// A question asked of the advisor comes first: someone is waiting on an answer.
const URGENT = ['ask', 'couple', 'against', 'remind', 'silent']
function needsYou(f, events, notes) {
  const q = events.filter((e) => e.type === 'advisor_request').at(-1)
  const who = q && f.people.find((p) => p.id === q.person)
  const all = [...(who ? [{ kind: 'ask', text: `${who.name} wants to ask you: “${q.payload?.label}”` }] : []), ...notes]
  for (const kind of URGENT) { const n = all.find((x) => x.kind === kind); if (n) return { ...n, rank: URGENT.indexOf(kind) } }
  return { text: notes[0]?.text ?? 'Nothing waiting on you.', rank: URGENT.length }
}

// The advisor's home: every client household, the ones that need the advisor first.
export function Clients() {
  const families = useApi('/api/families')
  const [rows, setRows] = useState(null)
  const { signOut } = useSession()
  const go = useNavigate()
  useEffect(() => {
    if (!families) return
    const get = (u) => fetch(u).then((r) => r.json())
    Promise.all(families.map(async (f) => {
      const [events, story] = await Promise.all([get(`/api/events/${f.id}`), get(`/api/story/${f.id}/${f.people[0].id}`)])
      const r = read(f, events, story)
      // the plan's money signal: a yearly shortfall or savings that run out come before engagement
      const card = (t) => story.person.cards.find((c) => c.type === t)
      const left = card('money')?.left, runs = card('years')?.runs_out_year
      const risk = (left != null && left < 0) || Boolean(runs)
      const money = [left != null && (left < 0 ? `Short ${usd(-left)} a year` : `${usd(left)} left over a year`), runs && `savings run out ${runs}`].filter(Boolean).join(' · ')
      return { f, ...r, need: needsYou(f, events, r.notes), risk, money, was: story.family.score }
    })).then((x) => setRows(x.sort((a, b) => b.risk - a.risk || a.need.rank - b.need.rank || a.score - b.score))).catch(() => setRows([]))
  }, [families])
  return (
    <main data-sky="light" className="min-h-dvh bg-mist text-ink">
      <div className="mx-auto max-w-2xl px-5 pb-12 pt-6">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm font-semibold">Sherpas · Advisor</p>
          <span className="flex items-center gap-2"><ThemeToggle /><button onClick={() => { signOut(); go('/') }} className="min-h-11 text-sm underline decoration-ink/40 underline-offset-4">Sign out</button></span>
        </div>
        <h1 className="display mt-6 text-[2.6rem]">Your clients</h1>
        <p className="mt-2 text-ink/75">Signed in as {ADVISOR_USER}. Money at risk comes first, then what needs you before the next meeting.</p>
        {!rows ? <p className="mt-8 text-ink/70">Reading your clients' plans</p> : (
          <ul className="mt-6 divide-y divide-ink/15 border-y border-ink">
            {rows.map(({ f, done, moves, score, need, risk, money, was }) => (
              <li key={f.id}>
                <Link to={`/advisor/${f.id}`} className="block py-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="display text-[1.6rem]">{f.household}</span>
                    <span className="flex-none text-sm text-ink/75">Health score <span className="display text-[1.5rem] tabular-nums text-ink">{score}</span></span>
                  </div>
                  {/* the plan scores steps one by one: a moved score is "with the steps done", and the money line is still the plan's own */}
                  {score > was && <p className="text-right text-sm text-ink/75">with the steps done (was {was})</p>}
                  <p className="text-sm text-ink/75">{f.city}, {[...done].filter((t) => moves.some((m) => m.title === t)).length} of {moves.length} steps done</p>
                  {money && <p className={`mt-1 text-sm font-semibold tabular-nums ${risk ? 'text-signal-ink' : 'text-ink/80'}`}>{score > was && <span className="font-normal text-ink/75">Plan before steps: </span>}{money}</p>}
                  <p className={`mt-2 text-[0.9375rem] leading-relaxed ${need.rank < URGENT.length ? 'border-l-2 border-brass pl-3' : 'text-ink/75'}`}>{need.text}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}

// The last reminder sent to a person, and what happened after it: a step done since makes the reminder old news.
function LastReminder({ events, p }) {
  const k = events.findLastIndex((e) => e.person === p.id && e.type === 'nudge_sent')
  if (k < 0) return null
  const e = events[k]
  const since = events.slice(k + 1).filter((x) => x.type === 'step_done').map((x) => x.payload?.label)
  // the link is for the phone: drop it, with the "See what it changed:" clause that leads to it
  const text = e.payload.label.replace(/\s*https?:\/\/\S+$/, '').replace(/\s*[^.?!]*:$/, '')
  return (
    <div className="mt-3 border-l-2 border-ink/30 bg-white px-3 py-2.5 text-sm leading-relaxed" role="status">
      {since.length > 0
        ? <p><span className="font-semibold">Done since the last message: </span>{since.length === 1 ? 'one step' : `${since.length} steps`}. That message is no longer current.</p>
        : <p><span className="font-semibold">Last message to {p.name}: </span>{text}</p>}
    </div>
  )
}

// A person's question to the advisor, with the advisor's answer: written here, shown on the person's "Your advisor" page.
function Reply({ family, p, q, events, onSent }) {
  const answered = events.filter((e) => e.person === p.id && e.type === 'advisor_reply' && e.payload?.to === q).at(-1)?.payload?.label
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (e) => {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    const r = await post({ family, person: p.id, type: 'advisor_reply', payload: { label: text.trim(), to: q } }, '/api/event')
    setBusy(false)
    if (!r.error) { setText(''); onSent() }
  }
  return (
    <dd>
      <p>“{q}”</p>
      {answered
        ? <p className="mt-1 text-sm text-ink/80"><span className="font-semibold">You answered:</span> {answered}</p>
        : <form onSubmit={send} className="mt-1.5 flex gap-2">
            <label className="sr-only" htmlFor={`reply-${p.id}-${q}`}>Answer {p.name}</label>
            <input id={`reply-${p.id}-${q}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder={`Answer ${p.name}`}
              className="min-h-11 min-w-0 flex-1 rounded-md border border-ink/30 bg-mist px-3 text-sm" />
            <button disabled={busy || !text.trim()} className="min-h-11 rounded-md bg-ink px-3 text-sm font-semibold text-mist disabled:opacity-40">Send</button>
          </form>}
    </dd>
  )
}

// One person's part of the advisor's sheet, with the reminders that bring them back to their plan.
function Person({ family, p, events, open, onSent }) {
  const [at, setAt] = useState('')
  const [error, setError] = useState(false)
  const said = lastEvent(events, p.id, 'worry')?.payload
  const worry = said && (unlisted(said) ? 'Did not pick a listed worry' : said.label), choice = last(events, p.id, 'choice')
  // anything the person did themselves (not a message sent to them) means they have joined
  const joined = events.find((e) => e.person === p.id && e.type !== 'nudge_sent')?.created_at
  const asked = all(events, p.id, 'chat_user'), forYou = all(events, p.id, 'advisor_request')
  const nudge = async (kind) => {
    const r = await post({ family, person: p.id, kind, at: at ? `${at}-01` : undefined })
    setError(!!r.error)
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
        {forYou.length > 0 && <div className="grid grid-cols-[7.5rem_1fr] gap-3 border-l-2 border-l-brass bg-white py-2.5 pl-2.5"><dt className="font-semibold">Wants to ask you</dt>
          <div className="space-y-3 pr-2.5">{forYou.map((q) => <Reply key={q} family={family} p={p} q={q} events={events} onSent={onSent} />)}</div></div>}
        {asked.length > 0 && <div className="grid grid-cols-[7.5rem_1fr] gap-3 py-2.5"><dt className="text-ink/70">Asked the Coach</dt><div className="space-y-1">{asked.map((q) => <dd key={q}>“{q}”</dd>)}</div></div>}
      </dl>

      <h3 className="mt-5 text-sm font-semibold">Bring {p.name} back to the plan</h3>
      {open
        ? <>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button onClick={() => nudge('date')} className="min-h-11 rounded-md bg-ink px-3 text-sm font-semibold text-mist">Remind of the next goal</button>
              <button onClick={() => nudge('idle')} className="min-h-11 rounded-md border border-ink/40 px-3 text-sm font-semibold">Remind of the open step</button>
            </div>
            {new URLSearchParams(location.search).has('demo') && <label className="mt-3 grid grid-cols-[7.5rem_1fr] items-center gap-3 text-sm text-ink/70">Send as if today were
              <input type="month" value={at} onChange={(e) => setAt(e.target.value)} className="min-h-11 min-w-0 rounded-md border border-ink/30 bg-white px-2 text-ink" />
            </label>}
          </>
        : <p className="mt-2 text-sm text-ink/80">Every step is done: nothing to remind {p.name} of.</p>}
      {error && <p className="mt-3 text-sm font-semibold text-signal-ink" role="alert">The reminder could not be sent. Try again in a minute.</p>}
      <LastReminder events={events} p={p} />
      {/* shortcut: the invite carries plain ids, fine for synthetic data; a real build needs a signed, expiring token */}
      {joined
        ? <p className="mt-4 border-t border-ink/15 pt-3 text-sm"><span className="font-semibold">Joined</span> on {new Date(joined.replace(' ', 'T') + 'Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</p>
        : <div className="mt-4 border-t border-ink/15 pt-3 text-sm">
        <p className="font-semibold">Invite {p.name}</p>
        <p className="mt-1 break-all text-ink/80">{location.origin}/join/{family}/{p.id}</p>
        <p className="mt-1 text-ink/75">Username {userOf(family, p.id)}, demo code {DEMO_CODE}</p>
        <button onClick={() => nudge('invite')} className="mt-2 min-h-11 rounded-md border border-ink/40 px-3 font-semibold">Send the invite to {p.name}'s phone</button>
      </div>}
      <Link to={`/phone/${family}/${p.id}`} className="mt-2 inline-flex min-h-11 items-center text-sm underline decoration-ink/40 underline-offset-4">Open {p.name}'s phone</Link>
    </section>
  )
}

// What the advisor sees before the meeting: what each person said, chose, asked and did, and what that suggests.
export default function Advisor() {
  const { family } = useParams()
  const families = useApi('/api/families')
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState(null)
  const events = useApi(`/api/events/${family}?${tick}`)
  const f = families?.find((x) => x.id === family)
  const story = useApi(f ? `/api/story/${family}/${f.people[0].id}` : null)
  if (!f || !events || !story?.family) return null
  const { done, moves, notes, score } = read(f, events, story)
  const open = moves.some((m) => !done.has(m.title))
  // the plan scores step 1 alone; with it done, say where that takes the score
  const after = score !== f.score ? score : null
  const act = async (key, body, path) => { setBusy(key); await post(body, path); setBusy(null); setTick((t) => t + 1) }
  return (
    <main data-sky="light" className="min-h-dvh bg-mist text-ink">
      <div className="mx-auto max-w-4xl px-5 pb-12 pt-8">
      <div className="-mt-2 mb-3 flex items-center justify-between"><Link to="/advisor" className="inline-flex min-h-11 items-center text-sm underline decoration-ink/40 underline-offset-4">Clients</Link><ThemeToggle className="-mr-3" /></div>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-ink pb-4">
        <div>
          <h1 className="display text-[2.25rem]">{f.household}</h1>
          <p className="mt-1 text-sm text-ink/70">{f.city}{story.family.kids.length > 0 && `, children ${story.family.kids.map((k) => `${k.name} (${k.age})`).join(' and ')}`}</p>
        </div>
      </header>
      {/* the same key figures the client sees on their home, so both look at one set of numbers in the meeting */}
      <div className="max-w-xl"><KeyFigures data={story} score={after ?? f.score} advisor /></div>

      <section className="mt-6" aria-label="What their answers suggest">
        <h2 className="display text-[1.6rem]">Before you meet</h2>
        <ul className="mt-3 divide-y divide-ink/15 border-y border-ink/15">
          {notes.map((n, k) => (
            <li key={k} className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 text-[0.9375rem] leading-relaxed ${n.kind === 'against' || n.kind === 'couple' || n.kind === 'progress' ? 'border-l-2 border-l-brass pl-3' : ''}`}>
              <p className="min-w-0 flex-1 basis-64">{n.text}</p>
              {n.kind === 'silent' && (
                <button disabled={busy === k} onClick={() => act(k, { family, person: n.who.id, kind: 'partner' })}
                  className="min-h-11 rounded-md border border-ink/40 px-3 text-sm font-semibold disabled:opacity-50">Ask {n.who.name} to answer</button>
              )}
              {n.kind === 'remind' && open && (
                <button disabled={busy === k} onClick={() => act(k, { family, person: n.who.id, kind: 'remind' })}
                  className="min-h-11 rounded-md border border-ink/40 px-3 text-sm font-semibold disabled:opacity-50">
                  {new Date(n.at) <= new Date() ? 'Send it now: it is due' : 'Send it now'}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <h2 className="mt-8 text-sm font-semibold">Steps of the plan</h2>
      <table className="mt-2 w-full border-y border-ink/15 text-[0.9375rem]">
        <tbody className="divide-y divide-ink/15">
          {moves.map((m, k) => (
            <tr key={m.title}>
              <td className="w-6 py-2.5 align-baseline tabular-nums text-ink/70">{k + 1}</td>
              <td className="py-2.5 pr-3 align-baseline">{m.plain ?? m.title}</td>
              <td className="whitespace-nowrap py-2.5 pr-3 text-right align-baseline tabular-nums text-ink/70">{m.score_after > m.score_before ? `${m.score_before} to ${m.score_after}` : 'Protection'}</td>
              <td className={`w-12 py-2.5 text-right align-baseline text-sm ${done.has(m.title) ? 'font-semibold text-brass-ink' : 'text-ink/70'}`}>{done.has(m.title) ? 'Done' : 'Open'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-9 grid gap-9 md:grid-cols-2">
        {f.people.map((p) => <Person key={p.id} family={family} p={p} events={events} open={open} onSent={() => setTick((t) => t + 1)} />)}
      </div>
      </div>
    </main>
  )
}
