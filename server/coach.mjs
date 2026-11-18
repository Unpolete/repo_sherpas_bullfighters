// The Coach: explains the family's existing Sherpas plan. It never advises, and it cannot show a figure the plan does not hold.
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const ROOT = new URL("../", import.meta.url);
import { llm, aiFetch } from "./llm.mjs";
import { corrected } from "./corrections.mjs";
export const ADVISOR_FALLBACK = "I can't find that in your plan, so I won't guess. This is a good one to raise with your advisor.";

// What the Coach may talk about: the plan's written analysis, its goals, its recommended steps,
// and the concerns and trade-offs Sherpas lists in the persona (their figures are not all in the JSON).
function planContext(family) {
  const fh = JSON.parse(readFileSync(new URL(`cases/${family}/financial-health.json`, ROOT), "utf8"));
  const persona = readFileSync(new URL(`cases/${family}/persona.md`, ROOT), "utf8").replace(/\r\n/g, "\n"); // a Windows checkout has CRLF
  const part = (title) => persona.match(new RegExp(`^## ${title}\\n([\\s\\S]*?)(?=^## |^\`\`\`)`, "m"))?.[1].trim() ?? "";
  const story = JSON.parse(readFileSync(new URL(`stories/${family}.json`, ROOT), "utf8"));
  // the plan's key facts with their own labels and cautions, so a figure is never used for something else
  const facts = Object.entries(fh.key_metrics?.facts ?? {}).flatMap(([group, items]) => Object.values(items ?? {})
    .filter((x) => x && typeof x === "object" && "label" in x && ("value" in x || "min" in x))
    .map((x) => `- ${x.label}: ${"value" in x ? x.value : `${x.min} to ${x.max}`}${x.unit && x.unit !== "n/a" ? ` ${x.unit}` : ""} (${[x.period, x.basis].filter(Boolean).join("; ")})${x.note ? `. Note: ${x.note}` : ""}`)
    .map((l) => `[${group}] ${l}`))
  const people = fh.case.household.map((p) => `${p.first_name} (${p.role}, ${p.age}${p.risk_profile ? `, risk profile ${p.risk_profile}` : ""})`).join(", ");
  // Each adult's own life cover, by name: the plan keeps them as client / co-client fields, and its written analysis
  // says "you" for the client only, so without this a co-client asking would be given the client's figures.
  const names = fh.key_metrics?.protection?.emergencyFund?.clientProfile ?? {};
  const life = fh.key_metrics?.ratios?.lifeInsurance ?? {};
  const usd0 = (n) => "$" + Math.round(n).toLocaleString("en-US");
  const cover = [["client", "Client", names.clientName], ["coClient", "CoClient", names.coClientName]]
    .filter(([k, , name]) => name && life[`${k}Coverage`] != null)
    .map(([k, K, name]) => `- ${name}: life insurance ${usd0(life[`${k}Coverage`])}; the plan recommends ${usd0(life[`recommended${K}MinCoverage`])} to ${usd0(life[`recommended${K}MaxCoverage`])}; short by ${usd0(life.lifeInsuranceCoverageGapsAndExcess?.[`${k}Shortfall`] ?? 0)}${life[`${k}EarnedIncome`] ? `; earns ${usd0(life[`${k}EarnedIncome`])} a year` : ""}.`)
  return [
    `Household: ${people}. ${fh.case.city}, ${fh.case.state}.`,
    ...(names.coClientName ? [`Who "you" is: in the plan's written analysis below, "you" and "your" mean the primary client, ${names.clientName}. When ${names.coClientName} asks about their own cover or income, use ${names.coClientName}'s own figures from the lines below, never ${names.clientName}'s.`] : []),
    ...(cover.length ? [`Life insurance, person by person:\n${cover.join("\n")}`] : []),
    `Financial health score: ${fh.score.published_score}/100 (${fh.score.band}). Pillars: ${fh.score.pillars.map((p) => `${p.pillar} ${p.points_shown_in_app}`).join("; ")}.`,
    `Goals: ${fh.goals.goalsSummary.map((g) => g.value).join(" ")}`,
    // the steps as the app says them: plain words, what each is worth, and whether it pays a debt in part or in full
    `Recommended steps, in order: ${story.moves.map((m, i) => `${i + 1}. ${m.plain}: ${m.action}${m.impact ? ` Worth: ${m.impact.amount} ${m.impact.text}${m.impact.basis ? ` (${m.impact.basis})` : ""}.` : ""} (score ${m.score_before} to ${m.score_after})`).join(" ")}`,
    // the opening cards of the app, so the Coach can talk through exactly what the person just saw
    ...(() => {
      const c = (t) => story.people[0].cards.find((x) => x.type === t);
      const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");
      const worth = c("worth"), money = c("money"), goals = c("goals");
      return [
        // each group with its accounts by name, so the Coach sees, say, a child's custodial account and not only "Investments"
        worth && `What they own (net worth statement): ${worth.own.map((g) => `${g.label} ${usd(g.amount)}${g.parts?.length > 1 || (g.parts?.[0] && g.parts[0].name !== g.label) ? ` (${g.parts.map((p) => `${p.name} ${usd(p.amount)}`).join(", ")})` : ""}`).join(", ")}. What they owe: ${worth.owe.map((g) => `${g.label} ${usd(g.amount)}`).join(", ") || "nothing"}. Net worth ${usd(worth.net_worth)}.`,
        money && `A year of their money (cash flow statement): income ${usd(money.income)}${money.earners.length ? ` (${money.earners.map((e) => `${e.name} ${usd(e.amount)}`).join(", ")})` : ""}; it goes to ${money.out.map((o) => `${o.label.toLowerCase()} ${usd(o.amount)}`).join(", ")}; ${money.left >= 0 ? `${usd(money.left)} left over` : `${usd(-money.left)} more goes out than comes in`}.`,
        goals && `Dated goals: ${goals.items.map((g) => `${g.label} in ${g.year}${g.amount ? ` (${usd(g.amount)} ${g.of})` : ""}${g.note ? ` (${g.note})` : ""}`).join("; ")}.${goals.cushion_months != null ? ` Cash covers ${goals.cushion_months} months of essential spending.` : ""}`,
      ].filter(Boolean);
    })(),
    `Key facts, each with its own meaning (use a figure only for what its label says):\n${facts.join("\n")}`,
    ...Object.entries(fh.narrative).map(([k, v]) => `${k.replaceAll("_", " ")}: ${corrected(family, v)}`),
    `Concerns the plan found (O1, T1 and similar are internal codes: never say them):\n${part("Objective concerns")}`,
    `Trade-offs between those concerns:\n${part("Tensions")}`,
  ].join("\n\n");
}

// Every number in `reply` must appear in `allowed` text, compared by value: "$150K" is 150000, "$1M" is 1000000,
// and a plan figure with cents may be said in whole dollars. Small counts ("3 steps") are let through.
const SCALE = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, billion: 1e9 };
const numbers = (s) => [...String(s).matchAll(/\$?\d[\d,]*(?:\.\d+)?(?:\s?(?:million|thousand|billion)\b|[KkMmBb]\b)?%?/g)].map(([raw]) => {
  const unit = raw.match(/(million|thousand|billion|[KkMmBb])%?$/)?.[1]?.toLowerCase();
  const v = Number(raw.replace(/[^\d.]/g, "").replace(/\.$/, "")) * (unit ? SCALE[unit] : 1);
  return { raw, v: Math.round(v * 100) / 100 };
});
export function inventedFigures(reply, allowed) {
  const ok = new Set(numbers(allowed).flatMap((n) => [n.v, Math.round(n.v)]));
  return numbers(reply).filter((n) => !ok.has(n.v) && (/[$%KkMm]|illion|thousand/.test(n.raw) || n.v > 12)).map((n) => n.raw);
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
    `- A step that pays part of a debt does not pay it off: say "pay down part of", with the amounts the plan gives. Never say a debt is cleared unless the plan says so.`,
    `- Today is ${new Date().toISOString().slice(0, 10)}: dates before it are in the past ("began", not "will begin").`,
    `- Write amounts in whole dollars, as the plan's own summary does (for example $184,304, not $184,303.51).`,
    `- Say plan terms in everyday words (for example "umbrella insurance, which covers you if someone sues you", not "liability shield").`,
    `- Never offer to do something yourself (book a meeting, review a budget, send a reminder): you can only explain. A next thing is something they can do.`,
    `- Explaining is your job: "why is this my first step", "what happens if I do nothing", "what does this figure mean", "how do I do this step" are questions you answer fully yourself, from the plan, with no hand-off.`,
    `- Only when they ask you to decide for them (whether to buy, sell, borrow, switch or pick a product), for something the plan truly does not answer, or for anything legal or tax specific, start your reply with [ADVISOR] and say in one sentence that this one is for their advisor. Never add [ADVISOR] to an answer you have just given yourself.`,
    channel === "whatsapp"
      ? `- This is a WhatsApp message: at most 45 words, plain text. Do not write any dollar amount; say that the figures are in their plan in the app.`
      : channel === "voice"
      ? `- This is read aloud by a voice, over a photo, while ${name} listens. At most 80 words, in short spoken sentences, like a calm advisor talking across a kitchen table. No lists, no markdown, no symbols other than $ and %. Say at most three figures, the ones that matter most. End with one short question they could ask next.`
      : `- Keep it short: at most 90 words, no lists, no markdown. End with one small, concrete next thing when it helps.`,
    memory && `What you know about ${name}: ${memory}`,
    `THE PLAN:\n${context}`,
  ].filter(Boolean).join("\n");

  const history = mine.filter((e) => e.type === "chat_user" || e.type === "chat_coach").slice(-10)
    .map((e) => ({ role: e.type === "chat_user" ? "user" : "assistant", content: e.payload?.label ?? "" }));

  const ai = llm();
  if (!ai) throw new Error("no AI key in .env");
  const model = process.env.COACH_MODEL || ai.model;
  // gpt-5 models reason before answering, which with the whole plan as context can take 10 to 20 s.
  // "low" keeps an answer to a few seconds (COACH_REASONING changes it; empty leaves the setting out).
  const effort = /^gpt-5/.test(model) ? (process.env.COACH_REASONING ?? "low") : "";
  let withEffort = Boolean(effort);
  const call = () => aiFetch(ai.url, { // within the team limits on the proxy (llm.mjs)
    signal: AbortSignal.timeout(Number(process.env.AI_TIMEOUT_MS || 45_000)),
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${ai.key}` },
    body: JSON.stringify({ model, ...(withEffort && { reasoning_effort: effort }), messages: [{ role: "system", content: system }, ...history, { role: "user", content: message }] }),
  });
  // A model that is busy for a moment (429, 5xx) gets up to two more tries, 1 s and then 3 s later;
  // one that does not answer in time gets one more try, so nobody waits minutes.
  let r;
  for (let i = 0; ; i++) {
    try {
      r = await call();
      if (r.status === 400 && withEffort) { // a model or proxy that does not take reasoning_effort: ask again without it
        console.warn(`coach: ${ai.name} refused reasoning_effort, asking without it`);
        withEffort = false;
        r = await call();
      }
      if (r.ok || (r.status !== 429 && r.status < 500) || i === 2) break;
      console.warn(`coach: ${ai.name} answered ${r.status}, trying again`);
    } catch (err) {
      if (i >= 1 || err.name !== "TimeoutError") throw err;
      console.warn(`coach: ${ai.name} did not answer in time, trying again`);
    }
    await new Promise((ok) => setTimeout(ok, [1000, 3000][i]));
  }
  if (!r.ok) throw new Error(`${ai.name} ${r.status}`);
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
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) { // run directly (works on Windows too)
  const weah = planContext("timothy-melanie-weah");
  assert.ok(weah.includes("$3,240") && weah.includes("T3"), "persona concerns and tensions must reach the Coach");
  const plan = "The card costs about $3,240 a year at 18%. Retire in 2048 at 62. Cash of $150,800.";
  assert.deepEqual(inventedFigures("Your card costs $3,240 a year, at 18%.", plan), []);
  assert.deepEqual(inventedFigures("You have 3 steps left and retire at 62 in 2048.", plan), []);
  assert.deepEqual(inventedFigures("You would save $5,000.", plan), ["$5,000"]);
  assert.deepEqual(inventedFigures("That is about 25% of it.", plan), ["25%"]);
  assert.deepEqual(inventedFigures("Cash of $150,800.", plan), []);
  assert.deepEqual(inventedFigures("About $150K in cash.", plan), ["$150K"], "a K figure is checked by its value");
  assert.deepEqual(inventedFigures("Up to $1M of cover, $1,000,000 in all.", "Add $1M of umbrella"), []);
  assert.deepEqual(inventedFigures("You need $184,304 a year.", "need of $184,303.51"), [], "whole dollars of a plan figure");
  assert.ok(planContext("timothy-melanie-weah").includes("$270 a month") && !planContext("timothy-melanie-weah").includes("$270 a year"));
  assert.ok(planContext("timothy-melanie-weah").includes("$1,224"), "the step's worth reaches the Coach");
  console.log("coach figure guard ok");
}
