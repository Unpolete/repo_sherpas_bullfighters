import { BrowserRouter, Routes, Route, Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { useSession } from './shared.jsx'
import { storyCards } from './wrapped/plan.js'
import SignIn from './SignIn.jsx'
import Story from './Story.jsx'
import Home from './Home.jsx'
import Goals from './Goals.jsx'
import CoachPage from './CoachPage.jsx'
import AdvisorChat from './AdvisorChat.jsx'
import Advisor, { Clients } from './Advisor.jsx'
import Phone from './Phone.jsx'
import Voice from './Voice.jsx'
import { Presentation, FrameBridge, useWide, framed } from './Presentation.jsx'
import { Site, Household } from './Nav.jsx'
import { usePlan } from './person.js'

// A person's screens open only for that person; the advisor's only for the advisor. Anyone else goes to sign in.
// The phone preview is the person's own phone, which the advisor also opens from their sheet.
function Guard({ advisor, phone, children }) {
  const { family, person } = useParams()
  const { session: s } = useSession()
  const ok = s?.role === 'advisor' ? advisor || phone : s?.role === 'person' && !advisor && s.family === family && s.person === person
  return ok ? children : <Navigate replace to="/" />
}

// The first screen after signing in for the first time: what is about to happen, before any figure.
// On a phone it is a full screen before the story; on a desk it is a page of the person's site, and the story then
// opens in the phone frame.
function Welcome() {
  const { family, person } = useParams()
  const wide = useWide()
  const { data, events } = usePlan()
  if (wide) {
    if (!data?.person || !events) return <Site data={data} events={events} />
    const partner = data.partners?.[0]
    return (
      <Site data={data} events={events}>
        <section aria-labelledby="welcome" className="max-w-2xl">
          <Household family={data.family} me={data.person.name} />
          <h1 id="welcome" className="display mt-6 text-[4rem]">Hi {data.person.name}.</h1>
          <p className="display mt-4 text-[1.9rem] leading-snug">Your advisor turned your plan into a short story. You'll answer two quick questions.</p>
          <p className="mt-4 text-[1.0625rem] text-ink/80">{storyCards(data.person.cards).length} short cards{partner && <> · There is a story for {partner} too.</>}</p>
          <div className="mt-10 flex items-center gap-4">
            <Link to={`/f/${family}/${person}/story`} className="cut-ink lift btn-ink px-10">Start my story</Link>
            <Link to={`/f/${family}/${person}`} className="btn-line px-8">Go to my home</Link>
          </div>
        </section>
      </Site>
    )
  }
  if (!data?.person) return <main className="min-h-dvh bg-ink" />
  const partner = data.partners?.[0]
  const f = data.family
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col bg-ink px-6 pb-8 pt-12 text-mist">
      <p className="text-sm font-semibold text-brass">Sherpas Wealth</p>
      {/* who the plan is for, from the story: names and city, no figures */}
      <p className="mt-6 border-t border-mist/20 pt-4 leading-relaxed text-mist/80">
        The plan for {f.household}{f.kids.length > 0 && <>, with {f.kids.map((k) => k.name).join(' and ')}</>}<br />{f.city}
      </p>
      <h1 className="display mt-auto text-[3rem]">Hi {data.person.name}.</h1>
      <p className="display mt-4 text-[1.6rem] leading-snug text-mist/90">Your advisor turned your plan into a short story. You'll answer two quick questions.</p>
      <p className="mt-4 text-mist/75">{storyCards(data.person.cards).length} short cards</p>
      {partner && <p className="mt-2 text-mist/75">There is a story for {partner} too.</p>}
      <Link to={`/f/${family}/${person}/story`} className="mt-10 flex min-h-12 items-center justify-center rounded-md bg-brass font-semibold text-ink">Start my story</Link>
      <Link to={`/f/${family}/${person}`} className="mt-2 flex min-h-12 items-center justify-center text-mist/80 underline decoration-mist/40 underline-offset-4">Go to my home</Link>
    </main>
  )
}

// On a wide screen the story screens open in the phone frame; every other screen is a web page.
// The frame is drawn again whenever the address changes from outside it (a link on a web page, the back button).
function Shell() {
  const wide = useWide()
  const { pathname } = useLocation()
  if (framed(wide, pathname)) return <Presentation key={pathname} />
  return (
    <>
      <FrameBridge />
      <Routes>
        <Route path="/" element={<SignIn />} />
        <Route path="/join/:family/:person" element={<SignIn />} />
        <Route path="/f/:family/:person" element={<Guard><Home /></Guard>} />
        <Route path="/f/:family/:person/goals" element={<Guard><Goals /></Guard>} />
        <Route path="/f/:family/:person/coach" element={<Guard><CoachPage /></Guard>} />
        <Route path="/f/:family/:person/advisor" element={<Guard><AdvisorChat /></Guard>} />
        <Route path="/f/:family/:person/welcome" element={<Guard><Welcome /></Guard>} />
        <Route path="/f/:family/:person/story" element={<Guard><Story /></Guard>} />
        <Route path="/f/:family/:person/voice" element={<Guard><Voice /></Guard>} />
        <Route path="/advisor" element={<Guard advisor><Clients /></Guard>} />
        <Route path="/advisor/:family" element={<Guard advisor><Advisor /></Guard>} />
        <Route path="/phone/:family/:person" element={<Guard phone><Phone /></Guard>} />
        <Route path="*" element={<Navigate replace to="/" />} />
      </Routes>
    </>
  )
}

export default function App() {
  return <BrowserRouter><Shell /></BrowserRouter>
}
