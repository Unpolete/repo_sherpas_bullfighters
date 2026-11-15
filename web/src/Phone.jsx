import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useSession } from './shared.jsx'

// A message with its link made tappable. Links to this app open in place.
function Text({ text }) {
  const m = text.match(/^(.*?)(https?:\/\/\S+)\s*$/s)
  if (!m) return <p>{text}</p>
  const url = new URL(m[2])
  return <p>{m[1]}<a className="font-semibold underline underline-offset-4" href={url.pathname + url.search}>Open my plan</a></p>
}

// The person's phone, as a stand-in for WhatsApp: the same messages and replies go through the same server code
// that Twilio calls. It refreshes on its own so a nudge sent from the advisor view shows up while you watch.
export default function Phone() {
  const { family, person } = useParams()
  const [data, setData] = useState(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)
  const { session } = useSession()
  const load = () => fetch(`/api/phone/${family}/${person}`).then((r) => r.json()).then(setData).catch(() => {})
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t) }, [family, person]) // eslint-disable-line react-hooks/exhaustive-deps
  const count = data?.thread?.length
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [count])

  const reply = async (e) => {
    e.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true)
    await fetch('/api/phone', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ family, person, message: text }) }).catch(() => {})
    setText(''); setBusy(false); load()
  }

  if (!data?.thread) return null
  return (
    <main className="mx-auto flex h-dvh max-w-md flex-col bg-[#e6e9e7] text-ink">
      <header className="flex items-center gap-3 bg-ink px-5 py-3.5 text-mist">
        <span className="display flex size-10 flex-none items-center justify-center rounded-full bg-brass text-xl text-ink" aria-hidden>Y</span>
        <div className="min-w-0 flex-1">
        <h1 className="font-semibold">Your Financial Story</h1>
        <p className="text-sm text-mist/70">{data.live ? 'WhatsApp messages, also sent to this phone' : 'Preview of the WhatsApp conversation'}</p>
        </div>
        {/* back to where this phone was opened from: the advisor's sheet, or the person's own plan */}
        <Link to={session?.role === 'advisor' ? `/advisor/${family}` : `/f/${family}/${person}`}
          className="inline-flex min-h-11 flex-none items-center text-sm underline decoration-mist/50 underline-offset-4">{session?.role === 'advisor' ? 'Advisor sheet' : 'Your plan'}</Link>
      </header>

      <ul className="flex-1 space-y-2 overflow-y-auto px-4 py-4" aria-live="polite">
        {data.thread.length === 0 && <li className="mx-auto mt-10 max-w-64 text-center text-sm text-ink/70">No messages yet. A reminder sent from the advisor view appears here.</li>}
        {data.thread.map((m, k) => (
          <li key={k} className={`max-w-[85%] rounded-xl px-3.5 py-2.5 leading-relaxed ${m.me ? 'ml-auto rounded-br-sm bg-[#d3e3dc]' : 'rounded-bl-sm bg-white'}`}>
            <Text text={m.text} />
          </li>
        ))}
        <li ref={end} aria-hidden />
      </ul>

      <form onSubmit={reply} className="flex gap-2 border-t border-ink/10 bg-mist p-3">
        <label className="sr-only" htmlFor="phone-reply">Reply</label>
        <input id="phone-reply" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Reply YES, or ask a question"
          className="min-h-12 min-w-0 flex-1 rounded-full border border-ink/20 bg-white px-4 placeholder:text-ink/60" />
        <button disabled={busy || !text.trim()} className="min-h-12 rounded-full bg-ink px-5 font-semibold text-mist disabled:opacity-40">Send</button>
      </form>
    </main>
  )
}
