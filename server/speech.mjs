// The Coach's spoken answers in an ElevenLabs voice. Two ways, like the text AI in llm.mjs:
// - ELEVENLABS_API_KEY set: ElevenLabs' own API directly (billed to that ElevenLabs account, not the hackathon credits)
// - otherwise TEAM_KEY: ElevenLabs through the hackathon's Sherpas proxy
// The browser never sees a key (it only fetches /api/speak/<id> from our server), and only text the server wrote
// itself is spoken: /api/coach hands the browser an id for its reply, never a way to send text.
// With neither key (or with TTS_MODEL=off) this is off and the page uses the browser's own voice.
import { aiFetch } from "./llm.mjs";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const CACHE = new URL("tts-cache/", import.meta.url); // ignored by git: same answer, same file, no second charge

const SARAH = "EXAVITQu4vr4xnSDxMaL"; // the voice of the recorded Listen audio
export const tts = () => {
  if (process.env.TTS_MODEL === "off") return null;
  const voice = process.env.TTS_VOICE || SARAH;
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (key) {
    const model = process.env.TTS_MODEL || "eleven_flash_v2_5"; // ElevenLabs' cheapest, by its own model id
    return {
      url: `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`,
      headers: { "xi-api-key": key, accept: "audio/mpeg" },
      body: { text: null, model_id: model },
      model, key, name: "ElevenLabs (own key)",
    };
  }
  if (process.env.TEAM_KEY) {
    const model = process.env.TTS_MODEL || "eleven-flash-v2.5"; // the cheapest ElevenLabs model on the proxy
    return {
      url: `${(process.env.LLM_PROXY_URL || "https://llm-hackathon.sherpaswealth.com").replace(/\/$/, "")}/v1/audio/speech`,
      headers: { authorization: `Bearer ${process.env.TEAM_KEY}` },
      body: { model, voice, input: null, response_format: "mp3" },
      model, key: process.env.TEAM_KEY, name: "ElevenLabs through the Sherpas proxy",
    };
  }
  return null;
};
// the request body for this text, in the shape each way expects
const bodyFor = (ai, text) => JSON.stringify("text" in ai.body ? { ...ai.body, text } : { ...ai.body, input: text });

// The team's audio budget is small: $1.40 of ElevenLabs in all, about 35,000 characters of eleven-flash-v2.5 at $0.04
// per 1,000. A ceiling on characters this server sends: 15,000 by default ($0.60), so two teammates' servers stay under it.
// What was sent is kept on disk next to the cache, so restarting the server does not reset the count.
const MAX_CHARS = Number(process.env.TTS_MAX_CHARS || 15000);
const SPENT = new URL("spent.json", CACHE);
let spent = (() => { try { return Number(JSON.parse(readFileSync(SPENT, "utf8")).chars) || 0 } catch { return 0 } })();

// Replies the server has written, by id, so /api/speak can only ever speak those.
const replies = new Map();
export function remember(text) {
  const id = createHash("sha256").update(text).digest("hex").slice(0, 24);
  replies.delete(id);
  replies.set(id, text);
  if (replies.size > 300) replies.delete(replies.keys().next().value);
  return id;
}

// -> { audio: Buffer } or { status, error } for the route to send back
export async function speech(id) {
  const text = /^[0-9a-f]{24}$/.test(id) ? replies.get(id) : undefined;
  if (!text) return { status: 404, error: "no such reply" };
  const file = new URL(`${id}.mp3`, CACHE);
  if (existsSync(file)) return { audio: readFileSync(file) };
  const ai = tts();
  if (!ai) return { status: 503, error: "voice not configured: put ELEVENLABS_API_KEY or TEAM_KEY in .env" };
  if (spent + text.length > MAX_CHARS) return { status: 429, error: "the voice budget for this server is used up" };
  const r = await aiFetch(ai.url, { // within the team limits on the proxy (llm.mjs)
    signal: AbortSignal.timeout(30_000),
    method: "POST",
    headers: { "content-type": "application/json", ...ai.headers },
    body: bodyFor(ai, text),
  });
  if (!r.ok) {
    console.error(`speech: ${ai.name} answered ${r.status}`); // the status only: the body could echo the request
    return { status: 502, error: "voice unavailable" };
  }
  const audio = Buffer.from(await r.arrayBuffer());
  spent += text.length;
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, audio);
  writeFileSync(SPENT, JSON.stringify({ chars: spent }));
  return { audio };
}

// self-check: node server/speech.mjs
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const id = remember("Your score is 26 out of 100.");
  assert.match(id, /^[0-9a-f]{24}$/);
  assert.equal(remember("Your score is 26 out of 100."), id, "same reply, same id");
  assert.deepEqual(await speech("not-an-id"), { status: 404, error: "no such reply" }, "free text is never spoken");
  assert.equal((await speech("0".repeat(24))).status, 404, "an unknown id is refused");
  const VARS = ["TEAM_KEY", "ELEVENLABS_API_KEY", "TTS_MODEL", "TTS_VOICE"];
  const saved = Object.fromEntries(VARS.map((k) => [k, process.env[k]]));
  VARS.forEach((k) => delete process.env[k]);
  assert.equal(tts(), null, "no key, no voice");
  // each way gets the request it expects, and a key you set yourself wins over the team's (as in llm.mjs)
  const realFetch = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (url, init) => { sent.push({ url, init }); return new Response(Buffer.from("ID3")) };
  const say = async (text) => { const i = remember(text); await speech(i); rmSync(new URL(`${i}.mp3`, CACHE), { force: true }); };
  process.env.TEAM_KEY = "team-test";
  await say("self-check through the proxy");
  assert.match(sent[0].url, /\/v1\/audio\/speech$/);
  assert.equal(sent[0].init.headers.authorization, "Bearer team-test");
  assert.deepEqual(JSON.parse(sent[0].init.body), { model: "eleven-flash-v2.5", voice: SARAH, input: "self-check through the proxy", response_format: "mp3" });
  process.env.ELEVENLABS_API_KEY = "own-test";
  await say("self-check with an own key");
  assert.equal(sent[1].url, `https://api.elevenlabs.io/v1/text-to-speech/${SARAH}?output_format=mp3_44100_128`);
  assert.equal(sent[1].init.headers["xi-api-key"], "own-test");
  assert.equal(sent[1].init.headers.authorization, undefined, "the team key is not sent to ElevenLabs");
  assert.deepEqual(JSON.parse(sent[1].init.body), { text: "self-check with an own key", model_id: "eleven_flash_v2_5" });
  process.env.TTS_MODEL = "off";
  assert.equal(tts(), null, "TTS_MODEL=off turns it off");
  globalThis.fetch = realFetch;
  VARS.forEach((k) => (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k])));
  console.log("speech guard ok");
}
