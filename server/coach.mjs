// The Coach: explains the family's existing Sherpas plan. It never advises, and it cannot show a figure the plan does not hold.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const ROOT = new URL("../", import.meta.url);
import { llm } from "./llm.mjs";
export const ADVISOR_FALLBACK = "I can't find that in your plan, so I won't guess. This is a good one to raise with your advisor.";

// What the Coach may talk about: the plan's written analysis, its goals, its recommended steps,
// and the concerns and trade-offs Sherpas lists in the persona (their figures are not all in the JSON).
function planContext(family) {
  const fh = JSON.parse(readFileSync(new URL(`cases/${family}/financial-health.json`, ROOT), "utf8"));
  const persona = readFileSync(new URL(`cases/${family}/persona.md`, ROOT), "utf8");
  const part = (title) => persona.match(new RegExp(`^## ${title}\\n([\\s\\S]*?)(?=^## |^\`\`\`)`, "m"))?.[1].trim() ?? "";
  const people = fh.case.household.map((p) => `${p.first_name} (${p.role}, ${p.age}${p.risk_profile ? `, risk profile ${p.risk_profile}` : ""})`).join(", ");
  return [
    `Household: ${people}. ${fh.case.city}, ${fh.case.state}.`,
    `Financial health score: ${fh.score.published_score}/100 (${fh.score.band}). Pillars: ${fh.score.pillars.map((p) => `${p.pillar} ${p.points_shown_in_app}`).join("; ")}.`,
    `Goals: ${fh.goals.goalsSummary.map((g) => g.value).join(" ")}`,
    `Recommended steps, in order: ${fh.score.top_moves.map((m, i) => `${i + 1}. ${m.title}: ${m.action} (score ${m.score_before} to ${m.score_after})`).join(" ")}`,
    ...Object.entries(fh.narrative).map(([k, v]) => `${k.replaceAll("_", " ")}: ${v}`),
    `Concerns the plan found (O1, T1 and similar are internal codes: never say them):\n${part("Objective concerns")}`,
    `Trade-offs between those concerns:\n${part("Tensions")}`,
  ].join("\n\n");
}

// Every number in `reply` must appear in `allowed` text. Small counts ("3 steps") are let through.
const numbers = (s) => (s.match(/\$?\d[\d,]*(?:\.\d+)?%?/g) || []).map((n) => ({ raw: n, v: n.replace(/[$,%]/g, "").replace(/\.$/, "") }));
export function inventedFigures(reply, allowed) {
  const ok = new Set(numbers(allowed).map((n) => n.v));
  return numbers(reply).filter((n) => !ok.has(n.v) && (/[$%]/.test(n.raw) || Number(n.v) > 12)).map((n) => n.raw);
}

// events: this family's rows, oldest first. Returns { reply, advisor }.
// channel "whatsapp" asks for a shorter answer with no money figures: the figures stay in the app.
export async function coachReply({ family, person, name, about, message, events, channel = "web" }) {
  const context = planContext(family);
  const mine = events.filter((e) => e.person === person);
  const last = (type) => mine.filter((e) => e.type === type).at(-1)?.payload?.label;
  const done = events.filter((e) => e.type === "step_done").map((e) => e.payload?.label);
  const memory = [
    last("worry") && `What worries ${name} most: ${last("worry")}.`,
    last("choice") && `Asked which should come first, ${name} picked: ${last("choice")}.`,
    done.length && `Steps the family says it has done: ${done.join(", ")}.`,
    about && `They opened the chat from the "${about}" card of their story.`,
  ].filter(Boolean).join(" ");

  const system = [
    `You are the Coach inside a family's financial plan from Sherpas. You are talking with ${name}.`,
    `Your job: explain the plan below in plain, warm words so someone with no finance background understands it and feels able to take the next step. Start from what worries them when it is relevant.`,
    `Rules:`,
    `- Use only the plan below. Every figure you write must be copied exactly from it. Never calculate, estimate or round a new number.`,
    `- Do not give new advice, recommend products or change the plan. You explain; their advisor decides.`,
    `- Say plan terms in everyday words (for example "umbrella insurance, which covers you if someone sues you", not "liability shield").`,
    `- Never offer to do something yourself (book a meeting, review a budget, send a reminder): you can only explain. A next thing is something they can do.`,
    `- If they ask for something the plan does not answer, a personal decision (what to buy, sell, or choose), or anything legal or tax specific, start your reply with [ADVISOR] and say briefly that this is one for their advisor.`,
    channel === "whatsapp"
      ? `- This is a WhatsApp message: at most 45 words, plain text. Do not write any dollar amount; say that the figures are in their plan in the app.`
      : `- Keep it short: at most 90 words, no lists, no markdown. End with one small, concrete next thing when it helps.`,
    memory && `What you know about ${name}: ${memory}`,
    `THE PLAN:\n${context}`,
  ].filter(Boolean).join("\n");

  const history = mine.filter((e) => e.type === "chat_user" || e.type === "chat_coach").slice(-10)
    .map((e) => ({ role: e.type === "chat_user" ? "user" : "assistant", content: e.payload?.label ?? "" }));

  const ai = llm();
  if (!ai) throw new Error("no AI key in .env");
  const r = await fetch(ai.url, {
    signal: AbortSignal.timeout(30_000), // a busy model must not leave the chat hanging
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${ai.key}` },
    body: JSON.stringify({ model: process.env.COACH_MODEL || ai.model, messages: [{ role: "system", content: system }, ...history, { role: "user", content: message }] }),
  });
  if (!r.ok) throw new Error(`proxy ${r.status}`);
  let reply = ((await r.json()).choices?.[0]?.message?.content ?? "").trim();
  // the model may put the marker anywhere: any occurrence counts, and none is shown
  let advisor = /\[ADVISOR\]/i.test(reply);
  reply = reply.replace(/\s*\[ADVISOR\]\s*/gi, " ").trim();
  const invented = inventedFigures(reply, `${context} ${memory} ${message}`);
  if (!reply || invented.length) {
    if (invented.length) console.warn(`coach: dropped a reply with figures not in the plan: ${invented.join(", ")}`);
    reply = ADVISOR_FALLBACK;
    advisor = true;
  }
  return { reply, advisor };
}

// self-check: node server/coach.mjs
if (import.meta.url === `file://${process.argv[1]}`) {
  const weah = planContext("timothy-melanie-weah");
  assert.ok(weah.includes("$3,240") && weah.includes("T3"), "persona concerns and tensions must reach the Coach");
  const plan = "The card costs about $3,240 a year at 18%. Retire in 2048 at 62. Cash of $150,800.";
  assert.deepEqual(inventedFigures("Your card costs $3,240 a year, at 18%.", plan), []);
  assert.deepEqual(inventedFigures("You have 3 steps left and retire at 62 in 2048.", plan), []);
  assert.deepEqual(inventedFigures("You would save $5,000.", plan), ["$5,000"]);
  assert.deepEqual(inventedFigures("That is about 25% of it.", plan), ["25%"]);
  assert.deepEqual(inventedFigures("Cash of $150,800.", plan), []);
  console.log("coach figure guard ok");
}
