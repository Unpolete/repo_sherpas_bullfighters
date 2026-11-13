import { BrowserRouter, Routes, Route, Link, Navigate, useParams } from 'react-router-dom'
import { useApi } from './shared.jsx'
import Story from './Story.jsx'
import Coach from './Coach.jsx'
import Advisor from './Advisor.jsx'
import Phone from './Phone.jsx'
import Voice from './Voice.jsx'

function Home() {
  const families = useApi('/api/families')
  if (!families) return null
  return (
    <main className="mx-auto max-w-md px-6 pb-12 pt-14">
      <h1 className="display text-[3rem]">Your financial story</h1>
      <p className="mt-3 leading-relaxed text-mist/80">Pick who you are to open your plan.</p>
      <ul className="mt-10 divide-y divide-mist/20 border-y border-mist/20">
        {families.map((f) => (
          <li key={f.id} className="py-6">
            <p className="display text-[1.6rem]">{f.household}</p>
            <p className="mt-0.5 text-sm text-mist/70">{f.city}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {f.people.map((p) => (
                <Link key={p.id} to={`/f/${f.id}/${p.id}`} className="inline-flex min-h-11 items-center rounded-md bg-mist px-4 font-semibold text-ink">I'm {p.name}</Link>
              ))}
              <Link to={`/advisor/${f.id}`} className="inline-flex min-h-11 items-center rounded-md border border-mist/40 px-4">I'm their advisor</Link>
            </div>
          </li>
        ))}
      </ul>
    </main>
  )
}

// Sends a returning person to their steps and a new one to their story.
function Enter() {
  const { family, person } = useParams()
  const events = useApi(`/api/events/${family}`)
  if (!events) return null
  const seen = events.some((e) => e.person === person && e.type === 'worry')
  return <Navigate replace to={`/f/${family}/${person}/${seen ? 'coach' : 'story'}`} />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/f/:family/:person" element={<Enter />} />
        <Route path="/f/:family/:person/story" element={<Story />} />
        <Route path="/f/:family/:person/coach" element={<Coach />} />
        <Route path="/f/:family/:person/voice" element={<Voice />} />
        <Route path="/advisor/:family" element={<Advisor />} />
        <Route path="/phone/:family/:person" element={<Phone />} />
      </Routes>
    </BrowserRouter>
  )
}
