// The person's thread with their advisor: every question they sent (here, from the Coach chat or from a step),
// each with the advisor's answer from their sheet, or a plain line that it is still waiting.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Site, PageHead } from './Nav.jsx'
import { usePlan, post, advisorThread, answerCount, answersSeen, day } from './person.js'

// Ready-made openers that fill the box, never send on their own.
const OPENERS = ['I would like to talk about my plan', 'Can we go through my next step together?']

export default function AdvisorChat() {
  // the advisor answers from their sheet: read the thread again every 5 seconds while this page is open
  const { family, person, data, events, reload } = usePlan({ poll: 5000 })
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const box = useRef(null)
  const count = events ? answerCount(events, person) : 0
  // opening this page sees every answer so far
  useEffect(() => { if (events) answersSeen.set(family, person, count) }, [events, family, person, count])
  if (!data?.person || !events) return <Site data={data} events={events} />

  const thread = advisorThread(events, person)
  const waiting = thread.filter((t) => !t.answer).length
  const send = async (e) => {
    e.preventDefault()
    const label = text.trim()
    if (!label || busy) return
    setBusy(true); setError(null)
    const r = await post('/api/event', { family, person, type: 'advisor_request', payload: { label } })
    if (r) { setText(''); await reload() } else setError('Your message did not reach your advisor. It is still in the box: send it again in a moment.')
    setBusy(false)
  }
  const fill = (q) => { setText(q); box.current?.focus() }

  return (
    <Site data={data} events={events}>
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 lg:max-w-3xl">
          <PageHead title="Your advisor">A person at Sherpas who knows your plan. Ask about any decision; the answer appears here.</PageHead>

          <section aria-labelledby="thread" className="mt-8">
            <h2 id="thread" className="sr-only">Your messages</h2>
            {thread.length === 0
              ? <p className="border-y border-ink/15 py-5 leading-relaxed text-ink/80">No messages yet. Questions you send from your Coach chat or from a step also appear here.</p>
              : <ol className="space-y-6" aria-live="polite">
                  {thread.map((t, k) => (
                    <li key={k} className="space-y-2">
                      <div className="ml-10 rounded-xl rounded-br-sm bg-ink px-4 py-3 text-mist sm:ml-24">
                        <p className="text-sm text-mist/75">You{t.asked && ` · ${day(t.asked)}`}</p>
                        <p className="mt-1 whitespace-pre-line leading-relaxed">{t.q}</p>
                      </div>
                      {t.answer
                        ? <div className="mr-6 rounded-xl rounded-bl-sm border border-ink/15 bg-white px-4 py-3 sm:mr-16">
                            <p className="text-sm text-ink/75"><span className="font-semibold text-brass-ink">Your advisor</span>{t.answered && ` · ${day(t.answered)}`}</p>
                            <p className="mt-1 whitespace-pre-line leading-relaxed">{t.answer}</p>
                          </div>
                        : <p className="mr-6 flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-ink/30 px-4 text-[0.9375rem] text-ink/75 sm:mr-16">
                            <span className="size-2 flex-none rounded-full bg-brass-ink motion-safe:animate-pulse" aria-hidden />
                            Waiting for your advisor's answer
                          </p>}
                    </li>
                  ))}
                </ol>}
          </section>

          <form onSubmit={send} className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] mt-8 bg-mist pb-3 pt-3 lg:bottom-0 lg:pb-6">
            {thread.length === 0 && <div className="mb-3 flex flex-wrap gap-2">
              {OPENERS.map((q) => <button key={q} type="button" onClick={() => fill(q)} className="min-h-11 rounded-full border border-ink/30 bg-white px-4 text-left text-sm">{q}</button>)}
            </div>}
            {error && <p role="alert" className="mb-3 font-semibold text-signal-ink">{error}</p>}
            <label htmlFor="to-advisor" className="text-sm font-semibold">Message your advisor</label>
            <div className="mt-1.5 flex items-end gap-2">
              <textarea id="to-advisor" ref={box} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={2}
                placeholder="Write your question" className="min-h-12 min-w-0 flex-1 resize-y rounded-md border border-ink/30 bg-white px-4 py-3 leading-snug placeholder:text-ink/60" />
              <button disabled={busy || !text.trim()} className="min-h-12 rounded-md bg-ink px-5 font-semibold text-mist disabled:opacity-40">Send</button>
            </div>
          </form>
        </div>

        <aside aria-label="About your advisor" className="lg:pt-3">
          <div className="rounded-lg border border-ink/15 bg-white p-5 text-[0.9375rem] leading-relaxed">
            <p className="font-semibold">{waiting === 0 ? (thread.length ? 'Every question answered' : 'Nothing waiting') : `${waiting} ${waiting === 1 ? 'question' : 'questions'} waiting for an answer`}</p>
            <p className="mt-2 text-ink/80">Your advisor sees your answers in the story, the steps you mark done and what you ask here.</p>
            <p className="mt-2 text-ink/80">For how your plan works, your <Link to={`/f/${family}/${person}/coach`} className="font-semibold text-ink underline decoration-ink/40 underline-offset-4">Coach</Link> answers at once.</p>
          </div>
        </aside>
      </div>
    </Site>
  )
}
