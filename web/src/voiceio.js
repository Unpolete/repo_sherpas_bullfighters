// The browser's ears and the Coach's voice, for asking out loud on the Coach page.
// Ears: the browser's own speech recognition (Chrome, Edge and Safari; not Firefox). No key, nothing leaves but the words.
// Voice: the studio voice the server offers for a reply it wrote (/api/speak/<id>, ElevenLabs behind our backend),
// or else the browser's own voice reading the same words.
export const Recognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

// A calm English voice when the device has one; the default voice otherwise.
const pickVoice = () => {
  const vs = speechSynthesis.getVoices().filter((v) => v.lang?.startsWith('en'))
  return vs.find((v) => /natural|google us english|samantha|aria|jenny/i.test(v.name)) ?? vs.find((v) => v.lang === 'en-US') ?? vs[0]
}

// Listens once. Calls onHeard(partial text) while it hears, onDone(final text) at the end, onFail(reason) if it can't.
// Returns a function that stops listening.
export function listenOnce({ onHeard, onDone, onFail }) {
  if (!Recognition) { onFail?.('unsupported'); return () => {} }
  if (canSpeak) speechSynthesis.cancel()
  const rec = new Recognition()
  rec.lang = 'en-US'; rec.interimResults = true; rec.maxAlternatives = 1
  let finished = false
  rec.onresult = (e) => {
    const t = [...e.results].map((x) => x[0].transcript).join(' ').trim()
    onHeard?.(t)
    if (e.results[e.results.length - 1].isFinal && !finished) { finished = true; rec.stop(); onDone?.(t) }
  }
  rec.onerror = (e) => { if (!finished) { finished = true; onFail?.(e.error === 'no-speech' || e.error === 'aborted' ? 'silence' : 'mic') } }
  rec.onend = () => { if (!finished) { finished = true; onFail?.('silence') } }
  rec.start()
  return () => { finished = true; rec.abort() }
}

let playing = null
// Says a Coach reply out loud: the studio voice for `id` when there is one, the browser's voice otherwise
// (or if the studio voice fails to start). onEnd runs when it is over. Returns a function that stops it.
export function sayReply(text, id, onEnd = () => {}) {
  stopSpeaking()
  const browser = () => {
    if (!canSpeak) return onEnd()
    const voice = pickVoice()
    // sentence by sentence: some browsers stop a single long utterance part way
    const parts = text.match(/[^.!?]+[.!?]*/g) ?? [text]
    parts.forEach((t, k) => {
      const u = new SpeechSynthesisUtterance(t.trim())
      if (voice) u.voice = voice
      u.lang = voice?.lang ?? 'en-US'
      u.rate = 0.98
      if (k === parts.length - 1) u.onend = onEnd
      u.onerror = onEnd
      speechSynthesis.speak(u)
    })
  }
  if (!id) { browser(); return stopSpeaking }
  const el = new Audio(`/api/speak/${id}`)
  playing = el
  let fell = false
  const fallback = () => { if (!fell && playing === el) { fell = true; el.pause(); browser() } }
  el.addEventListener('ended', () => { if (playing === el) onEnd() })
  el.addEventListener('error', fallback, { once: true })
  el.play().catch(fallback)
  return stopSpeaking
}
export function stopSpeaking() {
  if (playing) { playing.pause(); playing = null }
  if (canSpeak) speechSynthesis.cancel()
}
