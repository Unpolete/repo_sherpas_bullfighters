import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { motion, AnimatePresence, MotionConfig } from 'motion/react' // eslint-disable-line no-unused-vars -- used as <motion.div>, which this lint setup does not see
import { useApi, useSession, DEMO_CODE, ADVISOR_USER, userOf, lastName, ThemeToggle } from './shared.jsx'

const field = 'mt-1.5 min-h-12 w-full rounded-md border border-mist/35 bg-mist px-4 text-ink placeholder:text-ink/55'

// The way in: each person signs in with their own (synthetic) username and the demo code, and lands on their own plan.
// At /join/:family/:person the client is filled in from the advisor's invite.
// shortcut: the invite link carries plain ids, fine for synthetic data; a real build needs signed, expiring invite tokens.
export default function SignIn() {
  const join = useParams()
  const families = useApi('/api/families')
  const { signIn } = useSession()
  const go = useNavigate()
  const invited = families?.find((f) => f.id === join.family)?.people.find((p) => p.id === join.person)
  const [role, setRole] = useState('person')
  const [user, setUser] = useState(join.family && join.person ? userOf(join.family, join.person) : '')
  const [code, setCode] = useState('')
  const [error, setError] = useState(null)
  const [sheet, setSheet] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!families) return <main data-sky="dark" className="min-h-dvh bg-ink" />

  const accounts = families.flatMap((f) => f.people.map((p) => ({ f, p, user: userOf(f.id, p.id) })))
  const pickRole = (r) => { setRole(r); setError(null); setUser(r === 'advisor' ? ADVISOR_USER : '') }
  // a demo account fills the public demo code too, so the presenter only taps Sign in
  const pick = (r, u) => { setRole(r); setUser(u); setCode(DEMO_CODE); setError(null); setSheet(false); setTimeout(() => document.getElementById('signin')?.focus(), 0) }
  const submit = async (e) => {
    e.preventDefault()
    const u = user.trim().toLowerCase()
    const who = role === 'advisor' ? (u === ADVISOR_USER ? {} : null) : accounts.find((a) => a.user === u)
    if (!u) return setError(role === 'advisor' ? `Enter your username: ${ADVISOR_USER}.` : 'Enter your username, like melanie@weah.demo.')
    if (!who) return setError(role === 'advisor'
      ? `That is not the advisor's username. Use ${ADVISOR_USER}, or switch to Client.`
      : `No client has the username ${u}. Check the spelling, or pick one from Demo accounts.`)
    if (code.trim() !== DEMO_CODE) return setError(`That code is not right. Enter the 4-digit demo code, ${DEMO_CODE}.`)
    if (role === 'advisor') { signIn({ role: 'advisor' }); return go('/advisor') }
    setBusy(true)
    const events = await fetch(`/api/events/${who.f.id}`).then((r) => r.json()).catch(() => [])
    signIn({ role: 'person', family: who.f.id, person: who.p.id })
    // someone who has answered the story's question has been here before: straight to their plan
    const back = Array.isArray(events) && events.some((x) => x.person === who.p.id && x.type === 'worry')
    go(`/f/${who.f.id}/${who.p.id}${back ? '' : '/welcome'}`)
  }

  return (
    <MotionConfig reducedMotion="user">
      <main data-sky="dark" className="relative mx-auto flex min-h-dvh max-w-md flex-col bg-ink px-6 pb-8 pt-12 text-mist">
        <div className="-mt-3 flex items-center justify-between gap-4">
          <p className="text-sm font-semibold text-brass">Sherpas Wealth</p>
          <ThemeToggle className="-mr-3" />
        </div>
        <h1 className="display mt-3 text-[2.9rem]">Your Financial Story</h1>
        <p className="mt-3 max-w-[30ch] leading-relaxed text-mist/80">Your financial plan as a short story, with your next step and your advisor close by.</p>

        {invited && (
          <p className="mt-6 border-l-2 border-brass pl-3 leading-snug">
            <span className="font-semibold">{invited.name} {lastName(join.family)}</span>, invited by your Sherpas advisor
          </p>
        )}

        <form onSubmit={submit} noValidate className="mt-auto pt-10">
          {!invited && (
            <div role="group" aria-label="Sign in as" className="grid grid-cols-2 rounded-md border border-mist/30 p-1">
              {[['person', 'Client'], ['advisor', 'Advisor']].map(([r, label]) => (
                <button key={r} type="button" aria-pressed={role === r} onClick={() => pickRole(r)}
                  className={`min-h-11 rounded-[5px] font-semibold ${role === r ? 'bg-mist text-ink' : 'text-mist/80'}`}>{label}</button>
              ))}
            </div>
          )}

          <label className="mt-6 block text-sm font-semibold" htmlFor="user">Username</label>
          <input id="user" value={user} onChange={(e) => { setUser(e.target.value); setError(null) }} autoComplete="username" inputMode="email"
            autoCapitalize="none" spellCheck={false} placeholder={role === 'advisor' ? ADVISOR_USER : 'name@family.demo'}
            aria-invalid={!!error} aria-describedby={error ? 'signin-error' : undefined} className={field} />

          <div className="mt-5 flex items-baseline justify-between">
            <label className="text-sm font-semibold" htmlFor="code">4-digit code</label>
            <span className="text-sm text-mist/75">Demo code: {DEMO_CODE}</span>
          </div>
          <input id="code" value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 4)); setError(null) }}
            inputMode="numeric" autoComplete="off" maxLength={4} aria-invalid={!!error} aria-describedby={error ? 'signin-error' : undefined}
            className={`${field} tracking-[0.4em] tabular-nums`} />

          {error && <p id="signin-error" role="alert" className="mt-4 font-semibold leading-snug text-signal">{error}</p>}

          <button id="signin" disabled={busy} className="mt-6 min-h-12 w-full rounded-md bg-brass font-semibold text-ink disabled:opacity-60">Sign in</button>
          <button type="button" onClick={() => setSheet(true)} className="mt-2 min-h-11 w-full text-sm text-mist/80 underline decoration-mist/40 underline-offset-4">Demo accounts</button>
        </form>
        <p className="mt-6 text-xs leading-relaxed text-mist/70">A demo with synthetic families. It never asks for a real password or real personal details.</p>

        <AnimatePresence>
          {sheet && <>
            <motion.button key="scrim" aria-label="Close demo accounts" onClick={() => setSheet(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-20 bg-[rgb(11_15_46/.55)]" />
            <motion.div key="sheet" data-sky="light" role="dialog" aria-label="Demo accounts" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'tween', duration: 0.3 }}
              className="fixed inset-x-0 bottom-0 z-20 mx-auto max-h-[85%] max-w-md overflow-y-auto rounded-t-xl bg-white px-6 pb-8 pt-3 text-ink">
              <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-ink/20" aria-hidden />
              <h2 className="display text-[1.75rem]">Demo accounts</h2>
              <p className="mt-1 text-sm text-ink/75">Pick one: it fills in the username and the demo code {DEMO_CODE}.</p>
              <ul className="mt-4 divide-y divide-ink/15 border-y border-ink/15">
                {accounts.map(({ f, p, user: u }) => (
                  <li key={u}>
                    <button onClick={() => pick('person', u)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2.5 text-left">
                      <span><span className="block font-semibold">{p.name} {lastName(f.id)}</span><span className="block text-sm text-ink/70">{f.household}, {f.city}</span><span className="block text-sm text-ink/70">{u}</span></span>
                    </button>
                  </li>
                ))}
                <li>
                  <button onClick={() => pick('advisor', ADVISOR_USER)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2.5 text-left">
                    <span><span className="block font-semibold">Your Sherpas advisor</span><span className="block text-sm text-ink/70">Every household</span><span className="block text-sm text-ink/70">{ADVISOR_USER}</span></span>
                  </button>
                </li>
              </ul>
              <button onClick={() => setSheet(false)} className="mt-6 min-h-12 w-full rounded-md border border-ink/40 font-semibold">Close</button>
            </motion.div>
          </>}
        </AnimatePresence>
      </main>
    </MotionConfig>
  )
}
