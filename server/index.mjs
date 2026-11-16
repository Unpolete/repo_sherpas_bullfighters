// One server: the API and the built web app. Run: node server/index.mjs  (or npm start)
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { coachReply } from "./coach.mjs";
import { llm } from "./llm.mjs";
import { tts, remember, speech } from "./speech.mjs";
import { nextGoal, nextMonth, nudgeText, saysDone, people, sendWhatsApp, twilioReady, validTwilioSignature } from "./nudges.mjs";

const ROOT = new URL("../", import.meta.url);
try { process.loadEnvFile(fileURLToPath(new URL(".env", ROOT))); } catch {}
const PORT = Number(process.env.PORT || 3001);
// Render and Railway give the app its public address on their own; PUBLIC_URL wins when set.
const PUBLIC_URL = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL
  || (process.env.RAILWAY_PUBLIC_DOMAIN && `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`) || `http://localhost:${PORT}`).replace(/\/$/, "");
const ID = /^[a-z-]+$/; // family and person ids are lowercase slugs

const db = new DatabaseSync(process.env.DB_PATH || fileURLToPath(new URL("server/db.sqlite", ROOT)));
db.exec(`CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY, family TEXT NOT NULL, person TEXT NOT NULL,
  type TEXT NOT NULL, payload TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
// what the web app may log itself; chat and nudge rows are written by the server only
// advisor_request: a person's message to their advisor; advisor_reply: the advisor's answer, logged under that person
// (payload {label, to: the question answered}). No login (synthetic data), so these are trusted as sent.
const TYPES = new Set(["worry", "choice", "step_done", "advisor_request", "advisor_reply"]);
const addEvent = db.prepare("INSERT INTO events (family, person, type, payload) VALUES (?, ?, ?, ?)");
const familyEvents = (family) =>
  db.prepare("SELECT person, type, payload, created_at FROM events WHERE family = ? ORDER BY id").all(family)
    .map((r) => ({ ...r, payload: JSON.parse(r.payload) }));
// The Coach and the nudges spend the team's AI credits and Twilio messages, and the app has no login:
// cap them together at 20 a minute.
let calls = [];
const overLimit = () => {
  calls = calls.filter((t) => t > Date.now() - 60_000);
  if (calls.length >= 20) return true;
  calls.push(Date.now());
  return false;
};

const story = (family) => {
  const f = new URL(`stories/${family}.json`, ROOT);
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
};
const send = (res, code, body) => {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};
const readRaw = (req) =>
  new Promise((ok, fail) => {
    let s = "";
    req.on("data", (c) => {
      s += c;
      if (s.length > 1e5) req.destroy(new Error("body too big"));
    });
    req.on("error", fail);
    req.on("end", () => ok(s));
  });
const readBody = async (req) => JSON.parse((await readRaw(req)) || "{}");

const findPerson = (family, person) =>
  ID.test(family) && ID.test(person) ? story(family)?.people.find((p) => p.id === person) : undefined;
const link = (family, person) => `${PUBLIC_URL}/f/${family}/${person}`;
// The family's first step not yet marked done.
const openStep = (family) => {
  const done = new Set(familyEvents(family).filter((e) => e.type === "step_done").map((e) => e.payload?.label));
  return story(family).moves.find((m) => !done.has(m.title));
};

// A message that arrives over WhatsApp (real, through Twilio, or typed in the app's simulated phone).
// "Yes" marks the open step done; anything else goes to the same Coach as the web chat. Returns the reply.
async function inbound({ family, person, name, text }) {
  addEvent.run(family, person, "chat_user", JSON.stringify({ label: text, channel: "whatsapp" }));
  const step = openStep(family);
  let reply, advisor = false;
  if (saysDone(text) && step) {
    addEvent.run(family, person, "step_done", JSON.stringify({ label: step.title }));
    reply = nudgeText({ kind: "done", name, step: step.plain ?? step.title, link: link(family, person) });
  } else if (!llm()) {
    reply = `I can't answer from here right now. Your plan and your steps are in the app: ${link(family, person)}`;
  } else {
    try {
      const out = await coachReply({ family, person, name, message: text, events: familyEvents(family), channel: "whatsapp" });
      advisor = out.advisor;
      reply = `${out.reply} ${link(family, person)}`;
    } catch (err) {
      console.error("coach (whatsapp):", err.message);
      reply = `I could not read your plan just now. Try again in a moment, or open it here: ${link(family, person)}`;
    }
  }
  addEvent.run(family, person, "chat_coach", JSON.stringify({ label: reply, advisor, channel: "whatsapp" }));
  return reply;
}

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg" };
function serveWeb(path, res) {
  const dist = process.env.WEB_DIST ? pathToFileURL(resolve(process.env.WEB_DIST) + "/") : new URL("web/dist/", ROOT);
  let file = new URL("." + path, dist);
  if (!file.pathname.startsWith(dist.pathname) || !existsSync(file) || path.endsWith("/")) file = new URL("index.html", dist);
  if (!existsSync(file)) return send(res, 404, { error: "web not built: run npm run build" });
  // The page is asked for again on every visit, so a new deploy shows at once; the built files carry a hash of their
  // content in their name (assets/index-<hash>.js), so they can be kept for good; the rest (audio, images) for a day.
  const cache = file.pathname.endsWith(".html") ? "no-cache" : /\/assets\/[^/]+-[\w-]{8,}\.\w+$/.test(file.pathname) ? "public, max-age=31536000, immutable" : "public, max-age=86400";
  res.writeHead(200, { "content-type": MIME[extname(file.pathname)] || "application/octet-stream", "cache-control": cache });
  res.end(readFileSync(file));
}

export const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const [, api, a, b, c] = url.pathname.split("/");
  try {
    if (api !== "api") return serveWeb(url.pathname, res);

    if (a === "families" && req.method === "GET") {
      const ids = ["timothy-melanie-weah", "michael-carter", "daniel-emily-johnson", "samantha-lewis"];
      return send(res, 200, ids.map(story).filter(Boolean).map((s) => ({
        id: s.id, household: s.household, city: s.city, score: s.score, people: s.people.map((p) => ({ id: p.id, name: p.name })),
      })));
    }
    // GET /api/story/:family/:person
    if (a === "story" && req.method === "GET" && ID.test(b) && ID.test(c)) {
      const s = story(b);
      const person = s?.people.find((p) => p.id === c);
      if (!person) return send(res, 404, { error: "not found" });
      const { people, ...family } = s;
      // report: whether the plan's full PDF is in cases/, for the "full plan" tab
      return send(res, 200, { family: { ...family, report: existsSync(new URL(`cases/${b}/report.pdf`, ROOT)) }, person, partners: people.filter((p) => p.id !== c).map((p) => p.name) });
    }
    // GET /api/version -> the commit this deploy runs (Render sets RENDER_GIT_COMMIT), to check a push went live
    if (a === "version" && req.method === "GET") return send(res, 200, { commit: process.env.RENDER_GIT_COMMIT ?? null, branch: process.env.RENDER_GIT_BRANCH ?? null });
    // GET /api/report/:family -> the plan's full PDF report, shown in the browser's own viewer
    if (a === "report" && req.method === "GET" && ID.test(b) && story(b)) {
      const f = new URL(`cases/${b}/report.pdf`, ROOT);
      if (!existsSync(f)) return send(res, 404, { error: "no report for this plan" });
      res.writeHead(200, { "content-type": "application/pdf", "content-disposition": `inline; filename="${b}-plan.pdf"` });
      return res.end(readFileSync(f));
    }
    // POST /api/event {family, person, type, payload}
    if (a === "event" && req.method === "POST") {
      const e = await readBody(req);
      if (!ID.test(e.family) || !ID.test(e.person) || !TYPES.has(e.type) || !story(e.family))
        return send(res, 400, { error: "invalid event" });
      addEvent.run(e.family, e.person, e.type, JSON.stringify(e.payload ?? null));
      return send(res, 201, { ok: true });
    }
    // POST /api/undo {family, person, label}: removes this person's latest "step done" for that step (the celebration's Undo)
    if (a === "undo" && req.method === "POST") {
      const q = await readBody(req);
      if (!ID.test(q.family) || !ID.test(q.person) || typeof q.label !== "string" || !story(q.family)) return send(res, 400, { error: "invalid undo" });
      const row = db.prepare("SELECT id FROM events WHERE family = ? AND person = ? AND type = 'step_done' AND json_extract(payload, '$.label') = ? ORDER BY id DESC LIMIT 1").get(q.family, q.person, q.label);
      if (row) db.prepare("DELETE FROM events WHERE id = ?").run(row.id);
      return send(res, 200, { undone: Boolean(row) });
    }
    // GET /api/events/:family  (feeds the advisor view and the coach memory later)
    if (a === "events" && req.method === "GET" && ID.test(b)) {
      return send(res, 200, familyEvents(b));
    }
    // POST /api/coach {family, person, about?, message} -> {reply, advisor}
    if (a === "coach" && req.method === "POST") {
      const q = await readBody(req);
      const who = ID.test(q.family) && ID.test(q.person) && story(q.family)?.people.find((p) => p.id === q.person);
      const message = typeof q.message === "string" ? q.message.trim() : "";
      if (!who || !message || message.length > 1000) return send(res, 400, { error: "invalid message" });
      if (!llm()) return send(res, 503, { error: "coach not configured: put GOOGLE_API_KEY or TEAM_KEY in .env" });
      if (overLimit()) return send(res, 429, { error: "too many messages, try again in a minute" });
      const about = /^[a-z]+$/.test(q.about) ? q.about : undefined;
      const channel = q.channel === "voice" ? "voice" : "web"; // voice: written to be read aloud
      let out;
      try {
        out = await coachReply({ family: q.family, person: q.person, name: who.name, about, message, events: familyEvents(q.family), channel });
      } catch (err) {
        console.error("coach:", err.message);
        return send(res, 502, { error: "coach unavailable" });
      }
      addEvent.run(q.family, q.person, "chat_user", JSON.stringify({ label: message, about, ...(channel === "voice" && { channel }) }));
      addEvent.run(q.family, q.person, "chat_coach", JSON.stringify({ label: out.reply, advisor: out.advisor, ...(channel === "voice" && { channel }) }));
      // voice: an id the page can play from /api/speak/<id> (ElevenLabs through the proxy); absent, it uses the browser's voice
      return send(res, 200, channel === "voice" && tts() ? { ...out, speech: remember(out.reply) } : out);
    }
    // GET /api/speak/:id -> audio/mpeg of a Coach reply this server wrote (never of text the browser sends).
    // Each id comes from a rate-capped Coach answer, the audio is cached on disk, and speech.mjs caps the characters sent.
    if (a === "speak" && req.method === "GET") {
      const out = await speech(b ?? "");
      if (!out.audio) return send(res, out.status, { error: out.error });
      res.writeHead(200, { "content-type": "audio/mpeg", "cache-control": "private, max-age=3600" });
      return res.end(out.audio);
    }
    // POST /api/remind {family, person} -> {when, at}: "remind me next month", from the story or the steps.
    // Logged for the advisor's sheet, which can send it when it falls due (or now, for the demo).
    if (a === "remind" && req.method === "POST") {
      const q = await readBody(req);
      if (!findPerson(q.family, q.person)) return send(res, 400, { error: "invalid reminder" });
      const { at, label } = nextMonth();
      addEvent.run(q.family, q.person, "remind_me", JSON.stringify({ label, at }));
      return send(res, 201, { when: label, at });
    }
    // POST /api/nudge {family, person, kind, at?, from?} -> {text, sent}
    // Writes the message that brings the person back and sends it over WhatsApp when Twilio is set up.
    // kind: "date" | "idle" | "remind" from the advisor; "partner" (answer the story) and "partner_done" (a step was done),
    // sent by the partner `from` or, for "partner" without `from`, by the advisor.
    // `at` (a date) lets the advisor view play "it is now August 2028" for the demo.
    if (a === "nudge" && req.method === "POST") {
      const q = await readBody(req);
      const who = findPerson(q.family, q.person);
      const from = q.from === undefined ? null : findPerson(q.family, q.from);
      const at = q.at ? new Date(q.at) : new Date();
      if (!who || !["date", "idle", "remind", "partner", "partner_done", "invite"].includes(q.kind) || Number.isNaN(at.getTime())
        || (q.from !== undefined && (!from || from.id === who.id)) || (q.kind === "partner_done" && !from))
        return send(res, 400, { error: "invalid nudge" });
      if (overLimit()) return send(res, 429, { error: "too many messages, try again in a minute" });
      const fh = JSON.parse(readFileSync(new URL(`cases/${q.family}/financial-health.json`, ROOT), "utf8"));
      // the step just done, for "partner_done"; the open one otherwise
      const done = familyEvents(q.family).filter((e) => e.type === "step_done").at(-1)?.payload?.label;
      const step = q.kind === "partner_done" ? story(q.family).moves.find((m) => m.title === done) : openStep(q.family);
      const answered = familyEvents(q.family).some((e) => e.person === q.person && e.type === "worry");
      const text = nudgeText({
        kind: q.kind, name: who.name, step: step && (step.plain ?? step.title), from: from?.name, answered,
        goal: nextGoal(fh.goals.chartGoals, at, who.name),
        link: q.kind === "invite" ? `${PUBLIC_URL}/join/${q.family}/${q.person}` : link(q.family, q.person),
      });
      addEvent.run(q.family, q.person, "nudge_sent", JSON.stringify({ label: text, kind: q.kind, from: from?.id }));
      const phone = people().find((p) => p.family === q.family && p.person === q.person)?.phone;
      const { sent } = await sendWhatsApp(phone, text);
      return send(res, 200, { text, sent });
    }
    // GET /api/phone/:family/:person -> the WhatsApp thread as the app's simulated phone shows it
    if (a === "phone" && req.method === "GET" && findPerson(b, c)) {
      const thread = familyEvents(b)
        .filter((e) => e.person === c && (e.type === "nudge_sent" || (e.payload?.channel === "whatsapp" && e.type.startsWith("chat_"))))
        .map((e) => ({ me: e.type === "chat_user", text: e.payload.label, at: e.created_at }));
      return send(res, 200, { thread, live: twilioReady() });
    }
    // POST /api/phone {family, person, message} -> {reply}: a reply typed in the simulated phone
    if (a === "phone" && req.method === "POST") {
      const q = await readBody(req);
      const who = findPerson(q.family, q.person);
      const text = typeof q.message === "string" ? q.message.trim() : "";
      if (!who || !text || text.length > 1000) return send(res, 400, { error: "invalid message" });
      if (overLimit()) return send(res, 429, { error: "too many messages, try again in a minute" });
      return send(res, 200, { reply: await inbound({ family: q.family, person: q.person, name: who.name, text }) });
    }
    // POST /api/whatsapp: Twilio's webhook for an incoming WhatsApp message (form-encoded, signed)
    if (a === "whatsapp" && req.method === "POST") {
      const params = Object.fromEntries(new URLSearchParams(await readRaw(req)));
      if (!validTwilioSignature(req.headers["x-twilio-signature"], `${PUBLIC_URL}/api/whatsapp`, params))
        return send(res, 403, { error: "bad signature" });
      // Twilio waits only a few seconds: acknowledge now, answer through its API when the Coach is done
      res.writeHead(200, { "content-type": "text/xml" });
      res.end("<Response/>");
      const from = (params.From || "").replace(/^whatsapp:/, "");
      const p = people().find((x) => x.phone === from);
      const who = p && findPerson(p.family, p.person);
      const text = (params.Body || "").trim().slice(0, 1000);
      if (!who || !text || overLimit()) return;
      const reply = await inbound({ family: p.family, person: p.person, name: who.name, text });
      await sendWhatsApp(from, reply);
      return;
    }
    send(res, 404, { error: "not found" });
  } catch (err) {
    if (res.headersSent) return console.error("after response:", err.message);
    send(res, 400, { error: err.message });
  }
});

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]))
  server.listen(PORT, () => console.log(`App on http://localhost:${PORT} · Coach: ${llm()?.name ?? "off (no AI key in .env)"}`
    + ` · Voice: ${tts() ? `${tts().name}, ${tts().model}` : "browser (no ELEVENLABS_API_KEY or TEAM_KEY in .env)"}`));
