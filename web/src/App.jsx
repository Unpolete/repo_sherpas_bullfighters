import { BrowserRouter, Routes, Route, Link, Navigate, useParams } from 'react-router-dom'
import { useApi, useSession } from './shared.jsx'
import SignIn from './SignIn.jsx'
import Story from './Story.jsx'
import Coach from './Coach.jsx'
import Advisor, { Clients } from './Advisor.jsx'
import Phone from './Phone.jsx'
import Voice from './Voice.jsx'
import { Presentation, FrameBridge, useWide, framed } from './Presentation.jsx'

// A person's screens open only for that person; the advisor's only for the advisor. Anyone else goes to sign in.
// The phone preview is the person's own phone, which the advisor also opens from their sheet.
function Guard({ advisor, phone, children }) {
  const { family, person } = useParams()
  const { session: s } = useSession()
  const ok = s?.role === 'advisor' ? advisor || phone : s?.role === 'person' && !advisor && s.family === family && s.person === person
  return ok ? children : <Navigate replace to="/" />
}

// The first screen after signing in for the first time: what is about to happen, before any figure.
function Welcome() {
  const { family, person } = useParams()
  const data = useApi(`/api/story/${family}/${person}`)
  if (!data?.person) return <main className="min-h-dvh bg-ink" />
  const partner = data.partners?.[0]
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col bg-ink px-6 pb-8 pt-12 text-mist">
      <p className="text-sm font-semibold text-brass">Sherpas Wealth</p>
      <h1 className="display mt-auto text-[3rem]">Hi {data.person.name}.</h1>
      <p className="display mt-4 text-[1.6rem] leading-snug text-mist/90">Your advisor turned your plan into a short story. You'll answer two quick questions.</p>
      {partner && <p className="mt-5 text-mist/75">There is a story for {partner} too.</p>}
      <Link to={`/f/${family}/${person}/story`} className="mt-10 flex min-h-12 items-center justify-center rounded-md bg-brass font-semibold text-ink">Start my story</Link>
    </main>
  )
}

export default function App() {
  const wide = useWide()
  if (framed(wide, location.pathname)) return <Presentation />
  return (
    <BrowserRouter>
      <FrameBridge />
      <Routes>
        <Route path="/" element={<SignIn />} />
        <Route path="/join/:family/:person" element={<SignIn />} />
        <Route path="/f/:family/:person" element={<Guard><Coach /></Guard>} />
        <Route path="/f/:family/:person/coach" element={<Guard><Coach /></Guard>} />
        <Route path="/f/:family/:person/welcome" element={<Guard><Welcome /></Guard>} />
        <Route path="/f/:family/:person/story" element={<Guard><Story /></Guard>} />
        <Route path="/f/:family/:person/voice" element={<Guard><Voice /></Guard>} />
        <Route path="/advisor" element={<Guard advisor><Clients /></Guard>} />
        <Route path="/advisor/:family" element={<Guard advisor><Advisor /></Guard>} />
        <Route path="/phone/:family/:person" element={<Guard phone><Phone /></Guard>} />
        <Route path="*" element={<Navigate replace to="/" />} />
      </Routes>
    </BrowserRouter>
  )
}
