import { BrowserRouter, Routes, Route, Link, Navigate, useParams } from 'react-router-dom'
import { useApi } from './shared.jsx'
import Story from './Story.jsx'
import Coach from './Coach.jsx'
import Advisor from './Advisor.jsx'
import Phone from './Phone.jsx'

function Home() {
  const families = useApi('/api/families')
  if (!families) return null
  return (
    <main className="mx-auto max-w-md px-5 py-10">
      <h1 className="display text-5xl">Your financial story</h1>
      <p className="mt-3 text-lg opacity-80">Pick who you are to open your plan.</p>
      <ul className="mt-8 divide-y divide-paper/15 border-y border-paper/15">
        {families.map((f) => (
          <li key={f.id} className="py-5">
            <p className="text-xl font-semibold">{f.household}</p>
            <p className="opacity-70">{f.city}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {f.people.map((p) => (
                <Link key={p.id} to={`/f/${f.id}/${p.id}`} className="rounded-full bg-paper px-4 py-2 font-semibold text-midnight">I'm {p.name}</Link>
              ))}
              <Link to={`/advisor/${f.id}`} className="rounded-full border border-paper/40 px-4 py-2">I'm their advisor</Link>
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
        <Route path="/advisor/:family" element={<Advisor />} />
        <Route path="/phone/:family/:person" element={<Phone />} />
      </Routes>
    </BrowserRouter>
  )
}
