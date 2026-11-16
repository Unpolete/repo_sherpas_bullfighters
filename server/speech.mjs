// The Coach's spoken answers in an ElevenLabs voice, through the hackathon's AI proxy with TEAM_KEY:
// no personal ElevenLabs key, and the browser never sees a key (it only fetches /api/speak/<id> from our server).
// Only text the server wrote itself is spoken: /api/coach hands the browser an id for its reply, never a way to send text.
// Without TEAM_KEY (or with TTS_MODEL=off) this is off and the page uses the browser's own voice, as before.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const CACHE = new URL("tts-cache/", import.meta.url); // ignored by git: same answer, same file, no second charge

export const tts = () => {
  const model = process.env.TTS_MODEL || "eleven-flash-v2.5"; // the cheapest ElevenLabs model on the proxy
  if (!process.env.TEAM_KEY || model === "off") return null;
  return {
    url: `${(process.env.LLM_PROXY_URL || "https://llm-hackathon.sherpaswealth.com").replace(/\/$/, "")}/v1/audio/speech`,
    key: process.env.TEAM_KEY,
    model,
    voice: process.env.TTS_VOICE || "EXAVITQu4vr4xnSDxMaL", // Sarah, the voice of the recorded Listen audio
  };
};

// The team's audio budget is small ($1.40 in all): a ceiling on characters this server sends, per process.
const MAX_CHARS = Number(process.env.TTS_MAX_CHARS || 20000);
let spent = 0;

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
  if (!ai) return { status: 503, error: "voice not configured: put TEAM_KEY in .env" };
  if (spent + text.length > MAX_CHARS) return { status: 429, error: "the voice budget for this server is used up" };
  const r = await fetch(ai.url, {
    signal: AbortSignal.timeout(30_000),
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${ai.key}` },
    body: JSON.stringify({ model: ai.model, voice: ai.voice, input: text, response_format: "mp3" }),
  });
  if (!r.ok) {
    console.error(`speech: proxy ${r.status}`); // the status only: the body could echo the request
    return { status: 502, error: "voice unavailable" };
  }
  const audio = Buffer.from(await r.arrayBuffer());
  spent += text.length;
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, audio);
  return { audio };
}

// self-check: node server/speech.mjs
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const id = remember("Your score is 26 out of 100.");
  assert.match(id, /^[0-9a-f]{24}$/);
  assert.equal(remember("Your score is 26 out of 100."), id, "same reply, same id");
  assert.deepEqual(await speech("not-an-id"), { status: 404, error: "no such reply" }, "free text is never spoken");
  assert.equal((await speech("0".repeat(24))).status, 404, "an unknown id is refused");
  const saved = process.env.TEAM_KEY;
  delete process.env.TEAM_KEY;
  assert.equal(tts(), null, "no TEAM_KEY, no voice");
  process.env.TEAM_KEY = "x"; process.env.TTS_MODEL = "off";
  assert.equal(tts(), null, "TTS_MODEL=off turns it off");
  if (saved) process.env.TEAM_KEY = saved; else delete process.env.TEAM_KEY;
  delete process.env.TTS_MODEL;
  console.log("speech guard ok");
}
