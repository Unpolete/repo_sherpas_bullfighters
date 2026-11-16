// The person's thread with their advisor: every question they sent (here, from the Coach chat or from a step),
// each with the advisor's answer from their sheet, or a plain line that it is still waiting.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Site, PageHead, Mark } from './Nav.jsx'
import { usePlan, post, advisorThread, answerCount, answersSeen, day } from './person.js'

// Ready-made openers that fill the box, never send on their own.
const OPENERS = ['I would like to talk about my plan', 'Can we go through my next step together?']
// "Book a call" sends this as a message; the advisor answers it from their sheet like any other.
const CALL = "I'd like to book a call"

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
  const call = thread.filter((t) => t.q === CALL).at(-1)
  const book = async () => {
    setBusy(true); setError(null)
    if (await post('/api/event', { family, person, type: 'advisor_request', payload: { label: CALL } })) await reload()
    else setError('Your request did not reach your advisor. Try again in a moment.')
    setBusy(false)
  }

  return (
    <Site data={data} events={events}>
      <PageHead title="Your advisor">Your advisor at Sherpas knows your plan and makes decisions with you. Answers appear here.</PageHead>
      <div className="mt-6 grid gap-x-14 gap-y-6 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 lg:max-w-3xl">
          <section aria-labelledby="thread">
            <h2 id="thread" className="sr-only">Your messages</h2>
            {thread.length === 0
              ? <p className="border border-dashed border-ink/40 p-5 leading-relaxed text-ink/80">No messages yet.</p>
              : <ol className="space-y-6" aria-live="polite">
                  {thread.map((t, k) => (
                    <li key={k} className="space-y-2">
                      <div className="cut-ink ml-10 px-4 py-3 sm:ml-24">
                        <p className="text-sm text-mist/75">You{t.asked && ` · ${day(t.asked)}`}</p>
                        <p className="mt-1 whitespace-pre-line leading-relaxed">{t.q}</p>
                      </div>
                      {t.answer
                        ? <div className="cut mr-6 px-4 py-3 sm:mr-16">
                            <p className="flex items-center gap-2 text-sm text-ink/75"><Mark name="advisor" on className="size-4" /><span className="font-semibold text-ink">Your advisor</span>{t.answered && ` · ${day(t.answered)}`}</p>
                            <p className="mt-1 whitespace-pre-line leading-relaxed">{t.answer}</p>
                          </div>
                        : <p className="mr-6 flex min-h-11 items-center gap-2 border border-dashed border-ink/45 px-4 text-[0.9375rem] text-ink/75 sm:mr-16">
                            <span className="size-2 flex-none rounded-full bg-brass-ink motion-safe:animate-pulse" aria-hidden />
                            Waiting for your advisor's answer
                          </p>}
                    </li>
                  ))}
                </ol>}
          </section>

          <form onSubmit={send} className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] sheet mt-8 border-t border-ink/15 pb-3 pt-4 lg:bottom-0 lg:pb-6">
            {thread.length === 0 && <div className="mb-3 flex flex-wrap gap-2">
              {OPENERS.map((q) => <button key={q} type="button" onClick={() => fill(q)} className="cut lift min-h-11 px-4 text-left text-sm">{q}</button>)}
            </div>}
            {error && <p role="alert" className="mb-3 font-semibold text-signal-ink">{error}</p>}
            <label htmlFor="to-advisor" className="text-sm font-semibold">Message your advisor</label>
            <div className="mt-1.5 flex items-end gap-2">
              <textarea id="to-advisor" ref={box} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={2}
                placeholder="Write your question" className="min-h-12 min-w-0 flex-1 resize-y rounded-sm border-[1.5px] border-ink/50 bg-stock px-4 py-3 leading-snug placeholder:text-ink/65" />
              <button disabled={busy || !text.trim()} className="cut-ink btn-ink disabled:opacity-40 disabled:shadow-none">Send</button>
            </div>
          </form>
        </div>

        <aside aria-label="About your advisor" className="order-first lg:order-none">
          {/* on a phone: above the thread, compact, so "Book a call" is in view without scrolling */}
          <div className="cut grid grid-cols-[auto_1fr] items-center gap-x-4 p-4 text-[0.9375rem] leading-relaxed lg:block lg:p-6">
            {/* the advisor as a person, with the slip that waits for them or has been answered */}
            <svg viewBox="0 0 120 64" className="row-span-2 h-12 w-[90px] overflow-visible lg:h-16 lg:w-[120px]" aria-hidden>
              <path d="M8 62V47a13 13 0 0 1 26 0v15Z" fill="rgb(var(--cast-rgb) / .2)" transform="translate(1.6 1.6)" />
              <path d="M8 62V47a13 13 0 0 1 26 0v15Z" fill="var(--color-ink)" />
              <circle cx="22.6" cy="25.6" r="8" fill="rgb(var(--cast-rgb) / .2)" /><circle cx="21" cy="24" r="8" fill="var(--color-ink)" />
              {!waiting && <path d="M44 6h72v30H64l-10 9v-9H44Z" fill="rgb(var(--cast-rgb) / .2)" transform="translate(1.6 1.6)" />}
              <path d="M44 6h72v30H64l-10 9v-9H44Z" fill={waiting ? 'none' : 'var(--color-stock)'} stroke="var(--color-ink)" strokeWidth="1.2" strokeDasharray={waiting ? '3 3' : undefined} strokeLinejoin="round" />
              {waiting ? <circle cx="80" cy="21" r="3.5" fill="var(--color-brass-ink)" /> : <><rect x="53" y="14" width="50" height="3" fill="var(--color-ink)" /><rect x="53" y="22" width="36" height="3" fill="var(--color-ink)" opacity=".55" /></>}
            </svg>
            <p className="font-semibold lg:mt-4">Your advisor at Sherpas</p>
            <p className="display text-[1.2rem] leading-snug lg:mt-1 lg:text-[1.45rem]">{waiting === 0 ? (thread.length ? 'Every question answered' : 'Nothing waiting') : `${waiting} ${waiting === 1 ? 'question' : 'questions'} waiting for an answer`}</p>
            {/* a call, asked for like any question: the answer (a time, a link) comes back in this thread */}
            {call
              ? <p role="status" className="col-span-2 mt-3 text-ink/80 lg:mt-4">{call.answer ? 'Your advisor answered your call request: see the thread.' : 'Call requested. Your advisor\'s answer will appear here.'}</p>
              : <button onClick={book} disabled={busy} className="btn-line col-span-2 mt-3 w-full disabled:opacity-40 lg:mt-4">Book a call</button>}
            <Link to={`/f/${family}/${person}/coach`} className="mt-4 hidden min-h-11 lg:flex items-center gap-3 border-t border-ink/15 pt-3 text-ink">
              <Mark name="coach" className="size-5" />
              <span className="min-w-0 flex-1">For how your plan works, your <span className="font-semibold underline decoration-ink/40 underline-offset-4">Coach</span> answers at once.</span>
            </Link>
          </div>
        </aside>
      </div>
    </Site>
  )
}
