// Records the per-card narration in assets/narration-cards.md with ElevenLabs, one mp3 per card:
// web/public/audio/<family>/<person>/<card>.mp3 (played only on the Listen screen opened from that card).
// It talks to api.elevenlabs.io and nothing else: no team key, no AI proxy.
//
//   npm run audio                         records every card that has no file yet
//   npm run audio -- --force              records them all again
//   npm run audio -- --only <f>/<p>/<c>   records just one (or a prefix, e.g. michael-carter/michael)
//
// Needs ELEVENLABS_API_KEY in .env. It stops at the first error and shows ElevenLabs' message, never the key.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { parseCards } from './narration-cards.mjs'

const VOICE = 'EXAVITQu4vr4xnSDxMaL'
const MODEL = 'eleven_v4'
const URL = `https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`

const args = process.argv.slice(2)
const force = args.includes('--force')
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null
const key = process.env.ELEVENLABS_API_KEY?.trim()
if (!key) { console.error('ELEVENLABS_API_KEY is empty: add your ElevenLabs key to .env'); process.exit(1) }

const cards = parseCards(readFileSync('assets/narration-cards.md', 'utf8'))
  .filter((c) => !only || `${c.family}/${c.person}/${c.card}`.startsWith(only))
if (!cards.length) { console.error(`No script matches ${only}`); process.exit(1) }

let made = 0, chars = 0, skipped = 0
for (const c of cards) {
  const file = `web/public/audio/${c.family}/${c.person}/${c.card}.mp3`
  if (existsSync(file) && !force) { skipped++; continue }
  const r = await fetch(URL, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text: c.text, model_id: MODEL }),
  })
  if (!r.ok) {
    const body = (await r.text()).split(key).join('***') // never echo the key, even if it came back
    console.error(`✗ ${file}: ElevenLabs answered ${r.status}\n${body}`)
    console.error(`Stopped. Made ${made} file(s) before this, ${chars} characters.`)
    process.exit(1)
  }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, Buffer.from(await r.arrayBuffer()))
  made++; chars += c.text.length
  console.log(`✓ ${file} (${c.text.length} characters)`)
}
console.log(`Done: ${made} recorded (${chars} characters sent), ${skipped} already there.`)
