// Nudges and WhatsApp: the messages that bring a person back to their plan, and the Twilio plumbing to send them.
// Messages never carry money figures: only a date from the plan, the step's name and a link back to the app.
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { createHmac, timingSafeEqual } from "node:crypto";
import assert from "node:assert/strict";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// The next dated goal of the plan after `at`, in everyday words. Vacations and end-of-plan markers are skipped.
// With `name`, a retirement goal counts only when it is that person's ("Melanie's Retirement").
export function nextGoal(chartGoals, at = new Date(), name) {
  const g = chartGoals
    .filter((x) => ["PURCHASE", "COLLEGE", "RETIREMENT"].includes(x.goalType) && new Date(x.date) > at)
    .filter((x) => !name || x.goalType !== "RETIREMENT" || !/'s Retirement$/.test(x.name ?? "") || x.name.startsWith(`${name}'s`))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!g) return null;
  const what = g.subType === "REAL_ESTATE_PURCHASE" ? "buying your home"
    : g.subType === "VEHICLE_PURCHASE" ? "buying the car"
    : g.goalType === "COLLEGE" ? `${g.name.replace(/^College\s+/, "")}'s college`
    : "retirement";
  return { what, when: `${MONTHS[Number(g.date.slice(5, 7)) - 1]} ${g.date.slice(0, 4)}` };
}

// kind: "date" (a goal of the plan is coming), "idle" (they stopped at a step), "done" (a step was just marked done),
// "remind" (they asked to be reminded this month), "partner" (their partner asks them to answer the story),
// "partner_done" (their partner just did a step), "invite" (the advisor's invite to sign in; `link` is the /join link). `from` is the partner's name, or none when the advisor asks.
export function nudgeText({ kind, name, step, goal, link, from, answered = true }) {
  if (kind === "invite") return `${name}, your Sherpas advisor turned your family's plan into a short story for you. Sign in with the demo code 2026: ${link}`;
  if (kind === "done") return `Noted, ${name}: "${step}" is done. See what it changed in your plan: ${link}`;
  if (kind === "partner")
    return `${name}, ${from ? `${from} has gone through your family's plan and` : "your advisor"} would like to hear from you: what worries you most about money? It takes two minutes. ${link}`;
  if (kind === "partner_done" && step)
    return `${name}, ${from} just did a step in your family's plan: ${step}. ${answered ? "See what it changed" : "Open it and tell the plan what keeps you up"}: ${link}`;
  if (kind === "remind" && step)
    return `${name}, you asked me to remind you about your plan this month. Your next step is still open: ${step}. Have you done it? Reply YES, or ask me anything about it. ${link}`;
  if (!step) return `${name}, every step in your plan is done. Your advisor can take it from here: ${link}`;
  if (kind === "date" && goal)
    return `${name}, your plan has ${goal.what} in ${goal.when}. Your next step is still open: ${step}. Have you done it? Reply YES, or ask me anything about it. ${link}`;
  return `${name}, your plan is waiting at one step: ${step}. Have you done it? Reply YES, or ask me anything about it. ${link}`;
}

// The month after `at`, for "remind me next month": the date it falls due (the 1st) and how to say it.
export function nextMonth(at = new Date()) {
  const d = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1));
  return { at: d.toISOString().slice(0, 10), label: `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` };
}

// "yes", "done", "sí", "hecho"... at the start of a reply means the open step is done.
export const saysDone = (text) => /^\s*(yes|yep|done|did it|s[ií]|hecho|listo)(?![\p{L}\p{N}])/iu.test(text);

// WHATSAPP_PEOPLE=+34600111222=michael-carter/michael,+34600333444=timothy-melanie-weah/melanie
export function people(env = process.env.WHATSAPP_PEOPLE || "") {
  return env.split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
    const [phone, who] = s.split("=");
    const [family, person] = (who || "").split("/");
    return { phone, family, person };
  }).filter((p) => /^\+\d{6,15}$/.test(p.phone) && p.family && p.person);
}

export const twilioReady = () => Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_FROM);

// Sends through Twilio when it is configured; otherwise the message only lives in the app's simulated phone.
export async function sendWhatsApp(to, body) {
  if (!twilioReady() || !to) return { sent: false };
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64"),
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ From: `whatsapp:${process.env.TWILIO_WHATSAPP_FROM}`, To: `whatsapp:${to}`, Body: body }),
  });
  if (!r.ok) console.error(`twilio ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return { sent: r.ok };
}

// Twilio signs each webhook: HMAC-SHA1 of the full URL plus every POST field (sorted by name), keyed by the auth token.
export function validTwilioSignature(signature, url, params, token = process.env.TWILIO_AUTH_TOKEN) {
  if (!signature || !token) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const expected = createHmac("sha1", token).update(data).digest();
  const given = Buffer.from(signature, "base64");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// self-check: node server/nudges.mjs
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) { // run directly (works on Windows too)
  const goals = [
    { date: "2027-01-01T00:00:00.000Z", goalType: "VACATION", name: "Take a vacation" },
    { date: "2028-08-01T00:00:00.000Z", goalType: "COLLEGE", name: "College Ava" },
    { date: "2030-01-01T00:00:00.000Z", goalType: "PURCHASE", subType: "REAL_ESTATE_PURCHASE", name: "Purchase a home" },
    { date: "2053-02-01T00:00:00.000Z", goalType: "BANKRUPTCY_ZEROCASH" },
  ];
  assert.deepEqual(nextGoal(goals, new Date("2026-11-12")), { what: "Ava's college", when: "August 2028" });
  assert.deepEqual(nextGoal(goals, new Date("2029-01-01")), { what: "buying your home", when: "January 2030" });
  assert.equal(nextGoal(goals, new Date("2031-01-01")), null);
  const ret = [{ date: "2048-03-01T00:00:00.000Z", goalType: "RETIREMENT", name: "Melanie's Retirement" }, { date: "2048-04-01T00:00:00.000Z", goalType: "RETIREMENT", name: "Timothy's Retirement" }];
  assert.equal(nextGoal(ret, new Date("2047-01-01"), "Timothy").when, "April 2048");
  assert.ok(saysDone("Yes, did it yesterday") && saysDone(" sí") && saysDone("Hecho") && !saysDone("yesterday I tried") && !saysDone("What is an umbrella policy?"));
  assert.deepEqual(people("+34600111222=michael-carter/michael, bad=x/y,+1=a/b"), [{ phone: "+34600111222", family: "michael-carter", person: "michael" }]);
  const text = nudgeText({ kind: "date", name: "Sam", step: "Insure your home", goal: { what: "Ava's college", when: "August 2028" }, link: "L" });
  assert.ok(text.includes("August 2028") && !text.includes("$"));
  assert.ok(nudgeText({ kind: "partner", name: "Tim", from: "Melanie", link: "L" }).startsWith("Tim, Melanie has"));
  assert.ok(nudgeText({ kind: "partner", name: "Tim", link: "L" }).includes("your advisor"));
  assert.ok(!/\$/.test(nudgeText({ kind: "invite", name: "Tim", link: "L/join/x/y" })) && nudgeText({ kind: "invite", name: "Tim", link: "L" }).endsWith(" L"));
  assert.ok(nudgeText({ kind: "remind", name: "Sam", step: "Insure your home", link: "L" }).includes("remind you"));
  assert.equal(nextMonth(new Date("2026-11-13")).label, "December 2026");
  assert.equal(nextMonth(new Date("2026-12-31")).label, "January 2027");
  // signature: our own computation must verify, and any change must fail
  const params = { From: "whatsapp:+34600111222", Body: "yes" }, url = "https://example.test/api/whatsapp", token = "test-token";
  const sig = createHmac("sha1", token).update(url + "Body" + "yes" + "From" + "whatsapp:+34600111222").digest("base64");
  assert.ok(validTwilioSignature(sig, url, params, token));
  assert.ok(!validTwilioSignature(sig, url, { ...params, Body: "no" }, token) && !validTwilioSignature("", url, params, token) && !validTwilioSignature("abc", url, params, token));
  console.log("nudges ok");
}
