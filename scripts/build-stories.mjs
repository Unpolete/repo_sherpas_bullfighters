// Builds stories/<family>.json from cases/: one Wrapped per adult, with a text variant per worry.
// Run: node scripts/build-stories.mjs          (uses the AI when GOOGLE_API_KEY or TEAM_KEY is in .env)
//      node scripts/build-stories.mjs --mock   (no AI call: fixed templates, same checks)
//
// Rule that keeps figures honest: the AI writes text with {{placeholders}} only, never digits.
// This script fills every placeholder from the plan's JSON and rejects any text that holds a digit
// or an unknown placeholder. A rejected text is retried once, then replaced by the template.
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";

const ROOT = new URL("../", import.meta.url);
const CASES = new URL("cases/", ROOT);
const OUT = new URL("stories/", ROOT);
try { process.loadEnvFile(fileURLToPath(new URL(".env", ROOT))); } catch {}
import { llm, aiFetch } from "../server/llm.mjs";
import { corrected } from "../server/corrections.mjs";
const AI = llm();
const MOCK = process.argv.includes("--mock") || !AI;
const MODEL = process.env.STORY_MODEL || AI?.model;

const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");
const year = (d) => d.slice(0, 4);

function section(md, title) {
  const m = md.match(new RegExp(`^## ${title}[^\\n]*\\n([\\s\\S]*?)(?=^## |^\`\`\`|$(?![\\s\\S]))`, "m"));
  return m ? m[1].trim() : "";
}
const plain = (s) => s.replace(/\*\*/g, "").replace(/^-\s*/, "").trim();

// The two competing uses of the same money, per family: which tension of persona.md it is and how each path reads.
// Hand-picked from each persona's Tensions section; the consequence shown is Sherpas' own text for that tension.
const TENSIONS = {
  "michael-carter": { t: "T1", kind: "home_vs_retirement", paths: ["The down payment on a home", "Saving for retirement"] },
  "timothy-melanie-weah": { t: "T3", kind: "cash_vs_card", paths: ["Keeping our cash as it is", "Paying down the credit card"] },
  "daniel-emily-johnson": { t: "T5", kind: "college_vs_retirement", paths: ["The kids' college", "Our own retirement"] },
  "samantha-lewis": { t: "T1", kind: "college_vs_retirement", paths: ["The kids' college", "My own retirement"] },
};
// The plan's own tension, said to the person: same facts and figures as persona.md, in the second person and
// plain words. Checked below: every figure here must appear in the persona's tension line.
const TENSION_SAID = {
  "michael-carter": "The $113,300 down payment and your retirement saving draw on the same money, and you have $30,000 in ready cash for it. So the plan pays for the home mostly from your investments, which leaves less to carry you after you stop working.",
  "timothy-melanie-weah": "You carry $18,000 on a card at 18% while your cash sits well above your emergency reserve. The card costs about $3,240 a year in interest; the cash earns roughly $150 a year.",
  "daniel-emily-johnson": "You put $8,000 a year into the college plan and nothing into retirement, although retirement is the bigger gap of the two.",
  "samantha-lewis": "Your savings go to taxable and cash accounts, and your retirement accounts hold $0. The $98,838 still needed for college, savings that run out at 73 and a $6,418 yearly shortfall all compete for the same money, and the 2030 home adds one more call on it. College payments have already started.",
};
// Each step's action in everyday words, keyed by the plan's own action text. Same figures as the plan (checked below).
const ACTION_SAID = {
  "Add $1M of umbrella to raise the liability shield": "Add $1M of umbrella insurance. It pays if someone sues you for more than your home or car insurance covers.",
  // Not "sustainable": 6.0% is above the usual safe pace; the plan only says it reaches its next band.
  "Cutting withdrawals to $10,300/year (6.0%) reaches the sustainable band": "Take less out of your investments once you retire, at a pace you set with your advisor. Of all your steps, it lifts your score the most.", // the plan's $10,300 (6.0%) contradicts its own $59,613 (5.6%) draw: figures left to the advisor,
  "Move the invested mix from 74% to 88% growth (glide 98%) for the next horizon-fit band — about $19,900 of the invested book": "Move about $19,900 so that 88% of your investments are growth investments instead of 74%, closer to the mix the plan suggests for your age.",
  "Pay $6,800 on the 18% card from cash to remove high revolving exposure and clear the gate": "Pay $6,800 off the 18% card from your cash. Until the card balance comes down, your plan holds your score back.",
  "Add $235,000 of life cover to raise the mortality ratio and clear the gate": "Add $235,000 of life insurance, so your family is better covered if one of you dies.",
  "Add $1,166,000 of life cover to reach the next mortality-coverage anchor": "Add $1,166,000 of life insurance between you, so your family is better covered if one of you dies.",
  "Redirect $15,032/year of free cash flow into savings to raise retirement-directed savings toward the next band": "Put the $15,032 a year you have left over into retirement savings.",
  "Add homeowners insurance on Primary home so coverage integrity clears that gap": "Insure your home. If you already have a policy, tell your advisor so the plan can count it.",
  "Bring VTI from 39% to 25% of investable for the next concentration band — about $58,300 of that line": "Move about $58,300 out of VTI so it is 25% of your investments instead of 39%, spreading the risk.",
  "Move the invested mix from 85% to 80% growth (glide 80%) for the next horizon-fit band — about $17,100 of the invested book": "Move about $17,100 out of growth investments, so they are 80% of your investments instead of 85%.",
};
const sayAction = (a) => {
  const said = ACTION_SAID[a];
  if (said) for (const n of figures(said)) assert.ok(figures(a).includes(n), `"${n}" in ACTION_SAID is not in "${a}"`);
  return said ?? a;
};
// What the plan answers to each path the person can pick on the tension card, in the order of TENSIONS.paths.
// It is shown on the step card, so the choice changes what comes next. Figures are checked against the plan below.
const PATH_SAID = {
  "michael-carter": [
    "Your plan starts with umbrella insurance, not the home: it keeps a lawsuit from reaching the $30,000 in ready cash you have for it.",
    "Your plan starts with umbrella insurance, and retirement gets its biggest change later: taking less out of your investments once you retire, which moves your score from 26 to 62.",
  ],
  "timothy-melanie-weah": [
    "Your plan would pay down the card first: it costs about $3,240 a year in interest, while the cash earns roughly $150.",
    "Your plan agrees: paying down the card comes first, using cash you already hold.",
  ],
  "daniel-emily-johnson": [
    "Your plan starts with life insurance, and that protects college too: it would help keep college paid for if one of you died.",
    "Your plan agrees that retirement is the bigger gap. Its first two steps protect the family, and putting the $15,032 a year you have left over into retirement comes right after.",
  ],
  "samantha-lewis": [
    "Your plan starts with insuring your home, and that protects college too: the payments have started, and they come from the savings the insurance guards.",
    "Your plan starts with insuring your home, and that protects retirement too, where it sees the biggest risk: savings that run out at 73.",
  ],
};
// The path the plan's first step sides with, when it sides with one ("b" by convention), for the advisor's sheet.
const PLAN_PATH = { "timothy-melanie-weah": "b", "daniel-emily-johnson": "b" };
// The two paths reworded for a worry, when the family's default pair does not speak to it: [label, said] per path,
// path "b" staying the one the plan sides with. Same figure checks as PATH_SAID.
const PATHS_BY_WORRY = {
  // "other" keeps the default pair: its tension text is exactly cash against card.
  "timothy-melanie-weah": {
    home: [
      ["Keeping the cash for the 2030 move", "Your plan would pay down the card before the move: it costs about $3,240 a year in interest, while the cash earns roughly $150."],
      ["Paying down the credit card", "Your plan agrees: paying down the card comes first, with cash above your reserve, and the move comes later."],
    ],
    college: [
      ["Starting college savings for the boys", "Your plan would pay down the card before starting college savings: it costs about $3,240 a year in interest, money college could use instead."],
      ["Paying down the credit card", "Your plan agrees: paying down the card comes first, and the interest you save is money college could use later."],
    ],
    retirement: [
      ["Keeping the cash as it is", "Your plan would pay down the card first: it is the costlier problem today, and your retirement is nearly covered, with income meeting 93% of your spending before any long-term care."],
      ["Paying down the credit card", "Your plan agrees: with retirement nearly covered, its first step goes to the card, paid from cash above your reserve."],
    ],
    debt: [
      ["Keeping the cash as a safety net", "Your plan pays down the card only with cash above your emergency reserve, so your safety net stays as it is."],
      ["Paying down the credit card", "Your plan agrees: part of the card is paid now from cash above your reserve, and the reserve itself stays untouched."],
    ],
    protection: [
      ["More life insurance first", "Your plan starts with the card, and more life insurance is its very next step: it agrees the family's cover matters."],
      ["Paying down the credit card", "Your plan agrees: the card comes first, using cash you already hold, and more life insurance comes right after."],
    ],
  },
  // college, home and other keep the default pair: there the plan's own tension is college against retirement.
  "daniel-emily-johnson": {
    retirement: [
      ["The kids' college", "Your plan sees retirement as the bigger gap: the college plan already holds $30,000 and gets $8,000 a year, while retirement gets nothing."],
      ["Our own retirement", "Your plan agrees. After two quick insurance steps, it puts the $15,032 a year you have left over toward retirement."],
    ],
    debt: [
      ["The kids' college", "Your plan starts with insurance: the card at 24.9% costs more per dollar than either goal, but at today's payments it clears by January 2034."],
      ["Our own retirement", "Your plan agrees retirement is the bigger gap. It starts with insurance, and putting the $15,032 a year you have left over into retirement comes after."],
    ],
    protection: [
      ["The kids' college", "Your plan starts with more life insurance, and that protects college too: it would help keep college paid for if one of you died."],
      ["Our own retirement", "Your plan agrees retirement is the bigger gap, but it protects the family first: more life insurance, then an umbrella policy, then the $15,032 into retirement."],
    ],
  },
  "samantha-lewis": {
    home: [
      ["The kids' college", "Your plan starts with insuring the home you live in now, which protects the savings both college and the 2030 move depend on."],
      ["My own retirement", "Your plan starts with insuring your home, which protects the savings retirement and the 2030 move both draw on; retirement is where it sees the biggest risk, savings that run out at 73."],
    ],
  },
};

// One sentence under the years chart that ties it to the rest of the story, in the plan's own figures (checked below).
const YEARS_SAID = {
  "michael-carter": "Your plan has your savings lasting until about 85, six years before it ends at 91. Retiring at 58 is what draws them down.",
  "timothy-melanie-weah": "Your retirement is nearly covered: income pays 93% of what you'll spend before any long-term care, and your savings fill the gap to the end of the plan at 91.",
  "daniel-emily-johnson": "Your savings grow until you retire, then fall and level off: the plan has the money lasting to 91 with a modest cushion left.",
  "samantha-lewis": "Your score is strong today, and this is the loose end: as the plan stands, your savings run out at 73.",
};
// One sentence under each overview card (worth, money): what it means for the person, calm and good news first.
// Templates with {{placeholders}} like the worry texts, checked by problems(). "billsFit" marks a text that says the
// bills alone fit inside the pay (the shortfall comes from saving); it is checked against the cash flow statement.
const OVERVIEW_SAID = {
  "daniel-emily-johnson": {
    worth: "You and {{partner}} own more than you owe: {{net_worth}} is yours after every debt, and most of what you owe is the mortgage on your home.",
    money: "Your two salaries pay for the whole year, saving included, and leave about {{free_cash}}, the money the rest of your plan has to share.",
  },
  "michael-carter": {
    worth: "{{net_worth}} is yours after your debts, {{name}}, and most of it is invested. The catch: each year about {{cash_short}} more goes out than comes in.",
    money: { billsFit: true, text: "Your bills fit inside your pay; it's the {{yearly_saving}} you put into savings each year that leaves the year about {{cash_short}} short." },
  },
  "samantha-lewis": {
    worth: "You owe nothing, so the full {{net_worth}} is yours, and most of it is your home, which you can live in but can't easily spend.",
    money: { billsFit: true, text: "Your bills fit well inside your pay; with the {{yearly_saving}} you save each year, the year ends about {{cash_short}} short, and that comes out of your cash." },
  },
  "timothy-melanie-weah": {
    worth: "You own far more than you owe: {{net_worth}} is yours after the mortgage and other debts, and a large share of it sits in cash.",
    money: "Your two incomes cover your bills and saving with about {{free_cash}} a year to spare, money the rest of your plan can put to work.",
  },
};
// For a family not listed above: plain facts only.
const overviewSaid = (id, f) => ({
  worth: f.net_worth && "{{net_worth}} is yours once everything you owe is paid off.",
  money: f.free_cash ? "About {{free_cash}} is left once a year of bills and saving is paid."
    : f.cash_short && f.yearly_saving ? "You set aside {{yearly_saving}} a year, and with that counted about {{cash_short}} more goes out than comes in." : undefined,
  ...OVERVIEW_SAID[id],
});

// How to take each step, in one line: who to contact and roughly what it involves. No figures: the step says them.
const HOW = {
  "Add umbrella cover": "Call the insurer of your home or car and ask for an umbrella policy; it is usually a short call.",
  "Add life cover": "Ask your advisor or an insurer for term life quotes; a quote takes a short form and sometimes a health check.",
  "Raise mortality coverage": "Ask your advisor or an insurer for term life quotes; a quote takes a short form and sometimes a health check.",
  "Close a coverage gap": "If you have a homeowners policy, send it to your advisor; if not, ask an insurer for a quote.",
  "Pay down revolving card": "Make a one-off payment to the card from your bank app, from the cash above your emergency reserve.",
  "Raise annual savings": "Raise your retirement contributions in your employer's payroll or benefits portal, or set up a monthly transfer.",
  "Lower the withdrawal rate": "Agree the pace with your advisor; nothing changes until you retire.",
  "Raise growth allocation toward glide": "Your advisor can rebalance this inside your accounts; you approve the change.",
  "Reduce growth allocation toward glide": "Your advisor can rebalance this inside your accounts; you approve the change.",
  "Reduce single-name concentration": "Your advisor can spread this across other funds inside your accounts; you approve the change.",
};
const figures = (t) => (t.match(/\$?\d[\d,]*(\.\d+)?%?/g) || []).map((n) => n.replace(/[$,%]/g, ""));

// A tension line of persona.md as readable text: no markdown, no T1/O2 codes, figures untouched.
export const tensionText = (persona, t) =>
  plain(section(persona, "Tensions").split("\n").find((l) => l.includes(`**${t}`)) || "")
    .replace(/^T\d+\s*(\([A-Z]+\))?:\s*/, "")
    .replace(/\s*\((HIGH|MEDIUM|LOW)\)/, "")
    .replace(/^[^.$]*\bO\d[^.$]*\.\s+/, "")
    .replace(/\s*\((?:[OD]\d\w*(?:,\s*|\s+and\s+)?)+\)/g, "");

// Plain names for the score's pillars, short enough to sit beside a bar, and the worry each one speaks to.
const PILLAR_SAID = {
  "Savings and cash flow": { name: "Saving and spending", worry: "retirement" },
  "Debt": { name: "Debt", worry: "debt" },
  "Investments": { name: "Investments" },
  "Liquidity and emergency fund": { name: "Cash for emergencies", worry: "home" },
  "Insurance and protection": { name: "Insurance", worry: "protection" },
};
const sayPillar = (x) => ({ name: PILLAR_SAID[x.pillar]?.name ?? x.pillar, points: x.points_shown_in_app, ...(PILLAR_SAID[x.pillar]?.worry && { worry: PILLAR_SAID[x.pillar].worry }) });

// Plain names for the plan's step titles (score.top_moves[].title): verb first, 2 to 6 words, no digits.
const PLAIN = {
  "Pay down revolving card": "Pay down the credit card",
  "Raise mortality coverage": "Get more life insurance",
  "Add life cover": "Get more life insurance",
  "Add umbrella cover": "Add umbrella insurance against lawsuits",
  "Raise annual savings": "Put your leftover money toward retirement",
  "Lower the withdrawal rate": "Take less out of your investments",
  "Raise growth allocation toward glide": "Shift more into growth investments",
  "Reduce growth allocation toward glide": "Shift some out of growth investments",
  "Reduce single-name concentration": "Rely less on one fund",
};
// "Close a coverage gap" does not say which cover: the action does. An unknown title is shown as it is.
export const plainMove = (m) =>
  PLAIN[m.title] ??
  (m.title !== "Close a coverage gap" ? m.title : /homeowners/i.test(m.action) ? "Insure your home" : "Fill a gap in your insurance");

// Every figure a text may show. Values are display strings taken from the plan.
export function facts(fh, person) {
  const move = fh.score.top_moves[0];
  const weakest = [...fh.score.pillars].sort((a, b) => a.score - b.score)[0];
  const f = {
    name: person.first_name,
    score: String(fh.score.published_score),
    band: fh.score.band,
    first_step: move.title,
    first_step_plain: plainMove(move),
    score_before: String(move.score_before),
    score_after: String(move.score_after),
    weakest_pillar: PILLAR_SAID[weakest.pillar]?.name ?? weakest.pillar,
    weakest_points: weakest.points_shown_in_app,
  };
  const stepAmount = move.action.match(/\$[\d,]+(?:\.\d+)?[MK]?/)?.[0]; // the first amount in the plan's own action text
  if (stepAmount) f.first_step_amount = stepAmount;
  if (person.retirement_age) f.retirement_age = String(person.retirement_age);
  const ret = fh.goals.chartGoals.find((g) => g.goalType === "RETIREMENT");
  if (ret) f.retirement_year = year(ret.date);
  const home = fh.goals.chartGoals.find((g) => g.subType === "REAL_ESTATE_PURCHASE");
  const homeAmt = fh.goals.goalsSummary.find((g) => g.subType === "REAL_ESTATE_PURCHASE")?.amount;
  if (home) f.home_year = year(home.date);
  if (homeAmt) f.home_price = usd(homeAmt);
  const cards = fh.profile.liabilities.filter((l) => l.type === "PERSONAL_CREDIT_CARD" && l.balance > 0);
  if (cards.length) {
    f.card_balance = usd(cards.reduce((s, l) => s + l.balance, 0));
    f.card_rate = Math.round(Math.max(...cards.map((l) => l.interest_rate)) * 1000) / 10 + "%";
  }
  const college = fh.goals.goalsSummary.find((g) => g.goalType === "COLLEGE")?.amount;
  if (college) f.college_per_child = usd(college);

  // The rest is optional: a key exists only when the plan holds the field.
  const kids = fh.case.household.filter((p) => p.role === "child").map((k) => k.first_name);
  if (kids.length) f.kids = new Intl.ListFormat("en", { type: "conjunction" }).format(kids);
  const partner = fh.case.household.find((p) => p.role !== "child" && p !== person);
  if (partner) f.partner = partner.first_name;
  const km = fh.key_metrics ?? {};
  const cash = km.facts?.cash, retire = km.facts?.retirement, later = km.retirementAndOtherGoals;
  if (cash?.accessibleCash) f.cash = usd(cash.accessibleCash.value);
  if (cash?.monthsCovered) f.cash_months = String(cash.monthsCovered.value);
  if (cash?.cashAboveTotalNeeded) f.spare_cash = usd(cash.cashAboveTotalNeeded.value); // above the reserve and the near-term goals
  const flow = retire?.netCashFlowThisYear?.value;
  if (flow > 0) f.free_cash = usd(flow);
  if (flow < 0) f.cash_short = usd(-flow);
  if (retire?.incomeShareOfNeed) f.income_share = retire.incomeShareOfNeed.value;
  const runsOut = later?.assetDepletion?.ageWhenTheyRunOutOfLiquidAssets;
  if (typeof runsOut === "number") f.runs_out_age = String(runsOut);
  if (later?.clientProfile?.endOfPlanAge) f.plan_end_age = String(later.clientProfile.endOfPlanAge);
  const extra = km.savingsAndExpenses?.annualSavings?.requiredRetirementExtraAnnualSavings;
  if (extra > 0) f.retirement_extra_yearly = usd(extra);
  const down = fh.profile.goals?.find((g) => g.type === "REAL_ESTATE_PURCHASE")?.yearly_costs?.find((c) => /downpayment/i.test(c.name))?.yearly;
  if (down) f.down_payment = usd(down);
  const gap = km.facts?.education?.fundingGap?.value;
  if (gap > 0) f.college_gap = usd(gap);
  const firstCollege = fh.goals.chartGoals.filter((g) => g.goalType === "COLLEGE").map((g) => g.date).sort()[0];
  if (firstCollege) f.college_year = year(firstCollege);
  const life = fh.profile.insurance?.find((i) => /LIFE/.test(i.type) && i.owner.includes(person.first_name) && typeof i.coverage === "number");
  if (life) f.life_cover = usd(life.coverage);
  const short = km.protection?.lifeInsurance?.lifeInsuranceCoverageGapsAndExcess?.[person.role === "co-client" ? "coClientShortfall" : "clientShortfall"];
  if (short > 0) f.life_gap = usd(short); // below the lowest recommended amount
  const payoff = km.debtManagement?.creditCardDebt?.ccPayoffDate;
  if (cards.length && payoff) f.card_payoff_year = year(payoff);
  const intoRetirement = km.savingsAndExpenses?.annualSavings?.currentAnnualSavingsAtRetirementAccounts;
  if (typeof intoRetirement === "number") f.retirement_saving_yearly = usd(intoRetirement);
  const saved529 = fh.profile.accounts.filter((a) => /529/.test(a.name)).reduce((s, a) => s + (a.balance ?? a.value ?? 0), 0);
  if (saved529 > 0) f.college_saved = usd(saved529);
  // the overview cards: same lines as the plan's net worth and cash flow statements
  const nw = km.netWorthStatement, cf = km.cashflowStatement;
  if (nw) f.net_worth = usd(nw.netWorth.total);
  const saving = cf?.outflows.items.find((i) => i.name === "Savings")?.total;
  if (saving > 0) f.yearly_saving = usd(saving);
  // the first step mid-sentence ("... with one step: add umbrella insurance")
  f.first_step_lower = f.first_step_plain[0].toLowerCase() + f.first_step_plain.slice(1);
  return f;
}

// Worry options come only from what the plan holds: its goals, debts and protection gaps.
// Labels carry no "I" and no names: the app also shows them lower-cased ("worries most about: ...").
const ownsHome = (fh) => (fh.key_metrics?.netWorthStatement?.assets?.items ?? []).some((i) => i.name === "Real estate" && i.total > 0);
function worries(fh) {
  const opts = [];
  const owns = ownsHome(fh);
  for (const g of fh.goals.chartGoals) {
    if (g.goalType === "RETIREMENT" && !opts.some((o) => o.id === "retirement"))
      opts.push({ id: "retirement", label: "Having enough to retire" });
    if (g.subType === "REAL_ESTATE_PURCHASE") opts.push({ id: "home", label: owns ? `Moving to a new home in ${year(g.date)}` : `Affording a home in ${year(g.date)}` });
    if (g.goalType === "COLLEGE" && !opts.some((o) => o.id === "college"))
      opts.push({ id: "college", label: "Paying for the kids' college" });
  }
  if (fh.profile.liabilities.some((l) => l.type === "PERSONAL_CREDIT_CARD" && l.balance > 0))
    opts.push({ id: "debt", label: "The credit card debt" });
  const kids = fh.case.household.some((p) => p.role === "child");
  opts.push({ id: "protection", label: kids ? "My family if something happens to me" : "Being covered if something goes wrong" });
  opts.push({ id: "other", label: "Something else" });
  return opts;
}

// Fallback and --mock texts, written per worry and per family situation. Same placeholder rules as the AI's.
// ctx.kind is the family's tension (TENSIONS), ctx.planYear the plan's first projection year, ctx.owns whether they own a home.
// Every text is checked against problems() for every person before any story is written.
export function template(worryList, f, ctx) {
  const soon = (y) => y && Number(y) - ctx.planYear <= 2;
  const num = (v) => Number(String(v ?? "").replace(/[$,]/g, "")) || 0;
  const kids = !!f.kids;

  const how = {
    home: soon(f.home_year)
      ? ["A home in {{home_year}} needs cash first",
         "The plan sets aside {{down_payment}} for the down payment, {{name}}. You have {{cash}} in ready cash, so the plan's projection takes most of it from your investments."]
      : f.cash_short
      ? [ctx.owns ? "Your {{home_year}} move comes after college bills" : "A home in {{home_year}}, after college bills",
         (ctx.owns ? "The plan has you moving to a {{home_price}} home in {{home_year}}" : "The plan has a {{home_price}} home in {{home_year}}") +
         ", with {{down_payment}} down. Before then, college for {{kids}} and a yearly shortfall of {{cash_short}} draw on the same cash."]
      : [ctx.owns ? "Planning your cash for the {{home_year}} move" : "Planning your cash for a {{home_year}} home",
         (ctx.owns ? "The plan has you moving to a {{home_price}} home in {{home_year}}" : "The plan has a {{home_price}} home in {{home_year}}") +
         ", with {{down_payment}} down. You hold {{cash}} in ready cash today, but part of it is your emergency reserve and part has other jobs."],
    college: soon(f.college_year)
      ? ["College bills are already arriving",
         "College for {{kids}} is planned at {{college_per_child}} each, and the payments have begun. About {{college_gap}} is still to find, and the plan counts nothing saved in college plans."]
      : f.college_saved
      ? ["The first college bills come in {{college_year}}",
         "College for {{kids}} is planned at {{college_per_child}} each. The college plan already holds {{college_saved}} and gets money every year, and about {{college_gap}} is still needed on top."]
      : ["The first college bills come in {{college_year}}",
         "College for {{kids}} is planned at {{college_per_child}} each. Nothing is saved for it yet and about {{college_gap}} is needed, but you have time on your side."],
    retirement: f.runs_out_age
      ? ["Retiring at {{retirement_age}} needs more saved",
         "As the plan stands, {{name}}, your savings last until about {{runs_out_age}}, and the plan runs to {{plan_end_age}}. Your retirement income covers {{income_share}} of what you'll spend; savings carry the rest."]
      : f.retirement_extra_yearly
      ? ["Retirement is the biggest gap in your plan",
         (f.retirement_saving_yearly === "$0" ? "Nothing goes into your retirement accounts today." : "Today, {{retirement_saving_yearly}} a year goes into your retirement accounts.") +
         (num(f.retirement_extra_yearly) > 2 * num(f.free_cash)
           ? " Closing the gap would take about {{retirement_extra_yearly}} more a year, more than twice the {{free_cash}} you have left over."
           : " Closing the gap would take about {{retirement_extra_yearly}} more a year, while {{free_cash}} is left over each year.")]
      : ["Retirement is nearly covered",
         "As a projection, your retirement income covers {{income_share}} of what you'll spend before any long-term care, and your savings last to the end of the plan at {{plan_end_age}}. Both employer matches are fully used."],
    debt: f.spare_cash
      ? ["A card balance beside plenty of cash",
         "You owe {{card_balance}} at {{card_rate}} while {{cash}} sits in ready cash. At today's payments the card clears in {{card_payoff_year}}, and nearly all of each payment is interest."]
      : soon(f.card_payoff_year)
      ? ["The card is small but costly",
         "You owe {{card_balance}} on the card at {{card_rate}}. At today's payments it's paid off in {{card_payoff_year}}. Your other debts are cheaper and manageable."]
      : ["The card is your costliest debt",
         "The card holds {{card_balance}} at {{card_rate}}, and most of each payment goes to interest. At today's pace it is paid off in {{card_payoff_year}}, if nothing new goes on it."],
    protection: !kids
      ? ["Two gaps in your cover",
         "You have {{life_cover}} of life insurance, {{life_gap}} short of the plan's lowest amount. There's no umbrella policy, which pays when a lawsuit costs more than your other insurance covers."]
      : !f.life_gap
      ? ["Your family's cover is in place",
         "Your {{life_cover}} of life insurance is within the plan's range, and your umbrella and disability cover are in place. What's missing: the plan has no home or car insurance on record."]
      : f.spare_cash
      ? ["Your cash is strong, your cover is thin",
         "{{kids}} rely on both your incomes. You have {{life_cover}} of life insurance, {{life_gap}} short of the plan's lowest amount, and there's no umbrella policy yet."]
      : ["Protection is the thinnest part of your plan",
         "You have {{life_cover}} of life insurance, {{life_gap}} short of the plan's lowest amount for a family with {{kids}}. There's also no umbrella policy, the cover against lawsuits."],
    other: !kids && f.cash_short
      ? ["Your pay has more jobs than dollars",
         "A home in {{home_year}}, retirement at {{retirement_age}} and a cash cushion all draw on the same pay, {{name}}, and today about {{cash_short}} more goes out each year than comes in."]
      : f.cash_short
      ? ["A strong base with two loose ends",
         "Debt, cash and cover are solid. What's left: your savings aren't aimed at retirement yet, and about {{cash_short}} more goes out each year than comes in."]
      : f.spare_cash
      ? ["Strong cash, open gaps",
         "About {{spare_cash}} sits above your emergency reserve and near-term goals. Meanwhile life insurance is short, there's no umbrella policy, and the card charges {{card_rate}}."]
      : ["One pot of money, many jobs",
         "About {{free_cash}} is left over each year, and retirement, a cash cushion, insurance and college all want it. The plan leaves the order to you and {{partner}}."],
  };

  const tension = {
    home_vs_retirement: {
      home: "Every dollar of the down payment is a dollar that stops growing for retirement at {{retirement_age}}. As the plan stands, it can't fully fund both.",
      retirement: "Your savings are projected to run out at {{runs_out_age}}. Buying the home in {{home_year}} draws on those same savings, so the two goals pull against each other.",
      debt: "The card, the down payment and retirement all come out of the same pay, and about {{cash_short}} more already goes out than comes in. The bigger choice is home or retirement.",
      protection: "More insurance costs money, and it comes out of the same pay as the home and retirement. The bigger choice in your plan is the down payment against retirement.",
      other: "Your pay is asked to fund a home in {{home_year}} and a retirement at {{retirement_age}}. Both pull on the same savings, and today's numbers don't cover both.",
    },
    cash_vs_card: {
      home: "Your cash could pay down the {{card_rate}} card or wait for the {{home_year}} move. The card costs far more in interest than the cash earns in the bank.",
      college: "The cash above your reserve could pay down the card, start college savings, or both. Today it earns very little, while the card charges {{card_rate}}.",
      retirement: "With retirement nearly covered, the real choice is about today: keep {{spare_cash}} of spare cash in the bank, or put some of it on the {{card_rate}} card.",
      debt: "You pay {{card_rate}} on the card while your cash earns almost nothing. Putting some of the cash above your reserve on the card means less interest every month.",
      protection: "The same spare cash could pay down the card or pay for more cover. Your plan puts the card first and more life insurance right after it.",
      other: "You hold {{cash}} in ready cash and owe {{card_balance}} on the card. The cash could all stay in the bank, yet the card costs far more than the cash earns.",
    },
    college_vs_retirement: f.free_cash ? {
      college: "Money goes into the college plan every year, while nothing goes into your retirement accounts. Retirement is the bigger gap, and both pull on the same savings.",
      retirement: "The plan projects your money lasting to {{plan_end_age}}, with a thin cushion. The college plan gets money every year and retirement gets none, so each dollar for college is one that won't grow for retirement.",
      debt: "The card at {{card_rate}}, college and retirement all wait on the same {{free_cash}} a year. The card costs the most per dollar; retirement is the biggest gap.",
      protection: "More life insurance and an umbrella policy cost money, and so do college and retirement. All of it comes from the same {{free_cash}} left over each year.",
      other: "You and {{partner}} save {{yearly_saving}} a year, but it goes to college, a brokerage account and cash, none of it to retirement accounts. Yet retirement is the bigger gap.",
    } : {
      home: (ctx.owns ? "Moving in {{home_year}}" : "A home in {{home_year}}") + " adds a third call on the same money. Before that, college for {{kids}} and your own retirement already compete for your savings.",
      college: "College is now and retirement is later, and both draw on the same savings. None of your savings go to retirement accounts yet, and {{college_gap}} for college is still to find.",
      retirement: "Your savings are projected to run out at {{runs_out_age}}. College payments are due now, and each dollar sent to college is one that won't grow for retirement.",
      protection: "Your cover is in place, so it isn't competing for money. The choice is between college for {{kids}} and saving for your own retirement.",
      other: "You save a lot, but none of it is aimed at retirement yet. College for {{kids}} is due now, retirement later, and both draw on the same savings.",
    },
  };

  const step = {
    "Raise mortality coverage": {
      college: "If something happened to you or {{partner}}, life insurance would help pay for college for {{kids}}. It adds no savings, but it protects the plan.",
      retirement: "It protects the retirement you'll build: if one of you died, the other could keep the family going without spending retirement savings.",
      debt: "It keeps your debts from landing on one income: if one of you died, life insurance would help cover the mortgage and the card.",
      protection: "This goes straight at your worry: more life insurance toward the gap the plan found, and it takes little effort.",
      other: "Protection is the weakest part of your plan, and this step takes little effort. It lifts your score from {{score_before}} to {{score_after}}.",
    },
    "Add umbrella cover": {
      home: "It guards the cash you are building toward the home: if someone sues you for more than your other insurance covers, the umbrella pays.",
      retirement: "It keeps a lawsuit from reaching the savings your retirement depends on. The bigger retirement step, taking less out once you retire, comes after.",
      debt: "It protects what you've saved from a lawsuit, and it takes little effort, so it can go first while you keep paying the card down.",
      protection: "This is the cover you don't have yet: it pays when someone sues you for more than your other insurance covers.",
      other: "It's the easiest step on your list. It protects your savings from a lawsuit and lifts your score from {{score_before}} to {{score_after}}.",
    },
    "Close a coverage gap": {
      home: "It's about the home you own now. The plan has no insurance on record for it, and your house is most of what you own.",
      college: "It keeps one bad event at home, a fire or a burst pipe, from eating into the savings college payments come from.",
      retirement: "It protects your home, which is most of what you own. Without insurance, one fire or storm could cost the savings retirement depends on.",
      protection: "The plan has no insurance on record for your home. If you already have it, tell your advisor so the plan is right.",
      other: "It's the gap in your protection the plan ranks first. Insuring your home lifts your score from {{score_before}} to {{score_after}}.",
    },
    "Pay down revolving card": {
      home: "It lowers what the card costs you each month, using cash above your reserve, so more is left for the {{home_year}} move.",
      college: "Every month of card interest is money that could go to college for {{kids}}. Paying the card down frees some of it.",
      retirement: "It puts idle cash to work on a card charging {{card_rate}}. Your retirement is nearly covered in the plan, so this can come first.",
      debt: "This goes straight at your worry: {{first_step_amount}} of the {{card_balance}} you owe, paid from cash you already hold.",
      protection: "It clears the way for your cover: the card is one of two things holding your plan back, and more life insurance comes right after.",
      other: "It uses cash you already have, and it lifts your score from {{score_before}} to {{score_after}} by removing one of the limits holding it down.",
    },
  }[f.first_step] ?? {};

  // The closing sentence: what worries them, what the plan says about it, and the first step, in that order.
  // The step is written in words here, lower case mid-sentence; {{first_step_lower}} is the fallback.
  const link = {
    "Raise mortality coverage": {
      college: "College for {{kids}} rests on both your paychecks, so the plan starts by protecting them: more life insurance, which would help pay for college if one of you died.",
      retirement: "Retirement is your biggest gap, and your plan gets there in order: more life insurance first, then an umbrella policy, then the {{free_cash}} left over each year into retirement.",
      debt: "The card at {{card_rate}} stays on track to clear by {{card_payoff_year}}, so your plan starts with more life insurance, which keeps your debts from resting on one paycheck.",
      protection: "Your family's cover is both your worry and the weakest part of your plan, so the plan starts right there: more life insurance for the two of you.",
      other: "With {{free_cash}} a year pulled many ways, your plan starts with the step that takes little effort and lifts your score the most: more life insurance for you both.",
    },
    "Add umbrella cover": {
      home: "As the plan stands, your pay can't fully fund both the {{home_year}} home and retirement, so the plan starts with the quickest step, one call to an insurer, that guards the savings they share.",
      retirement: "Your savings are projected to last to about {{runs_out_age}}; the plan starts by guarding them with umbrella insurance, and its biggest change, taking less out once you retire, comes later.",
      debt: "The card is small and on track to clear by {{card_payoff_year}}, so your plan starts elsewhere: umbrella insurance, which keeps a lawsuit from reaching what you've saved.",
      protection: "You want to be covered if something goes wrong, and your plan starts right there: umbrella insurance, the cover against lawsuits you don't have yet.",
      other: "It comes first because it is quick: one call to an insurer. Your pay has more jobs than dollars, and this guards what you've already saved.",
    },
    "Close a coverage gap": {
      college: "College payments have started, and your plan's first step protects the savings they come from: making sure the home you live in is insured.",
      home: "Before the {{home_year}} move, your plan looks at the home you live in now: insure it, or tell your advisor if it already is.",
      retirement: "Your savings are projected to run out at {{runs_out_age}}, and the plan starts by keeping your biggest asset from being an uninsured risk: insure your home.",
      protection: "Your family's cover is in place, so your plan starts with the one piece it can't find on record: insurance on your home.",
      // a strong score is not the whole story when the savings run out: name the loose end in the plan's own figure
      other: "Strong today, with one loose end: as the plan stands, your savings run out at {{runs_out_age}}. Your first step is quick; the run-out is one to talk through with your advisor.",
    },
    "Pay down revolving card": {
      home: "Before the {{home_year}} move, your plan starts with the card: paying off part of it now from spare cash means less money lost to interest by the time you move.",
      college: "College for {{kids}} is years away, and your plan says the card is the costlier problem today, so it starts by paying off part of it, leaving more for college later.",
      retirement: "Your retirement is nearly covered in the plan, so its first step deals with today instead: paying off part of the {{card_rate}} card with cash you already hold.",
      debt: "The card is your worry and your plan agrees it comes first: pay off part of it now, from cash above your emergency reserve.",
      protection: "Your family's cover matters and your plan gets to it second: first it pays off part of the card from spare cash, then it adds life insurance.",
      other: "Your cash is strong and the card is costly, so your plan starts by putting some of that cash on the card.",
    },
  }[f.first_step] ?? {};

  return Object.fromEntries(worryList.map((w) => {
    const [how_headline, how_text] = how[w.id];
    return [w.id, {
      how_headline, how_text,
      tension_text: tension[ctx.kind]?.[w.id] ?? tension[ctx.kind]?.other ??
        "The same money is being asked to do two jobs. Choosing which comes first is a choice for you and your advisor.",
      step_why: step[w.id] ?? "This is the step your plan ranks first. It lifts your score from {{score_before}} to {{score_after}}.",
      // closes the story: ties what worries them to the step, in one sentence (shown on the last card)
      link: link[w.id] ?? link.other ?? "Whatever worries you most, your plan starts with one step: {{first_step_lower}}.",
    }];
  }));
}

// Returns the list of problems in a text, empty when it is safe to fill.
export function problems(text, f) {
  const out = [];
  const bare = text.replace(/\{\{(\w+)\}\}/g, (_, k) => (k in f ? "" : (out.push(`unknown {{${k}}}`), "")));
  if (/\d/.test(bare)) out.push(`digit outside a placeholder: "${text}"`);
  return out;
}
const fill = (text, f) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => f[k]);

async function aiTexts(fh, persona, f, worryList) {
  const anchor = (section(persona, "D6").match(/^[A-Z]+/) || ["PROTECTION"])[0];
  const prompt = [
    `You write the cards of a short phone story that walks one person through their family's existing financial plan from Sherpas. The reader is a parent who knows little about finance and may be anxious about money. You explain the plan; you never add advice or promise outcomes the plan does not state.`,
    `Person: ${f.name}. What motivates them (from the plan, low confidence): ${anchor}.`,
    `Voice: talk to ${f.name} in the second person, in short sentences and words they would use at the kitchen table. Start from the worry they picked, then say what the plan shows about it. Say hard news plainly, next to what they can do. No jargon (say "life insurance", not "mortality coverage"; say what umbrella insurance protects). No exclamation marks, no cheerleading, no alarm. No openers like "Here is" and no closing line that repeats the point. Each worry gets its own sentences: never reuse a sentence across worries.`,
    `If the first step ({{first_step_plain}}) does not address a worry directly, open with what it protects or does for that worry; do not pretend, and never open a text with what the step does not do. When a step pays only part of a debt, say "part of" or give the amount; never say it pays the debt off.`,
    ...(ownsHome(fh) ? [`They already own the home they live in: the planned home purchase is a move to a new home, not a first home.`] : []),
    `Tone examples (other families, do not copy their figures):\n- how_text: "As the plan stands, your savings last until about {{runs_out_age}}, and the plan runs to {{plan_end_age}}. Your retirement income covers {{income_share}} of what you'll spend; savings carry the rest."\n- step_why: "It keeps a lawsuit from reaching the savings your retirement depends on, and it takes little effort."`,
    `STRICT RULE: never write a digit. For any figure, name or amount, use only these placeholders, written as {{key}}:`,
    JSON.stringify(f, null, 1),
    `Plan summary (context only, do not quote its numbers):\n${fh.narrative.summary_main}`,
    `Main tension in the plan (context only):\n${plain(section(persona, "Tensions").split("\n").find((l) => l.includes("T1")) || "")}`,
    `Return JSON: an object with one key per worry id below. Each value is {"how_headline": max 8 words, "how_text": max 35 words, "tension_text": max 40 words about the two competing uses of the same money, "step_why": max 25 words on why {{first_step_plain}} helps with this worry}. Open each card from the angle of that worry. When the score is low, do not lead the headline with it.`,
    `Worries: ${JSON.stringify(worryList.map((w) => ({ id: w.id, label: w.label })))}`,
  ].join("\n\n");
  const r = await aiFetch(AI.url, { // within the team limits on the proxy
    signal: AbortSignal.timeout(90_000),
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${AI.key}` },
    body: JSON.stringify({ model: MODEL, response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt }] }),
  });
  if (!r.ok) throw new Error(`proxy ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return JSON.parse((await r.json()).choices[0].message.content);
}

// Picks, per worry, the AI text if every field passes the checks, else the template.
async function texts(fh, persona, f, worryList, fallback) {
  if (MOCK) return { texts: fallback, rejected: 0 };
  let rejected = 0;
  const out = {};
  for (let attempt = 0; attempt < 2 && Object.keys(out).length < worryList.length; attempt++) {
    let ai;
    try { ai = await aiTexts(fh, persona, f, worryList); } catch (e) { console.warn(`  ${f.name}: ${e.message}`); continue; }
    for (const w of worryList) {
      if (out[w.id]) continue;
      const v = ai[w.id];
      const keys = ["how_headline", "how_text", "tension_text", "step_why"];
      const bad = !v ? ["missing"] : keys.flatMap((k) => (typeof v[k] === "string" ? problems(v[k], f) : [`${k} missing`]));
      if (bad.length) { rejected++; console.warn(`  ${f.name}/${w.id} rejected: ${bad[0]}`); } else out[w.id] = v;
    }
  }
  for (const w of worryList) out[w.id] = { ...fallback[w.id], ...out[w.id] }; // the AI does not write every key (link)
  return { texts: out, rejected };
}

const WORDS = { how_headline: [3, 8], how_text: [15, 35], tension_text: [15, 40], step_why: [10, 25], link: [8, 40] };

// What a step is worth in money, from the plan's own figures, for the moment a step is marked done.
// The one computed figure is the card's yearly interest: the amount the plan pays off times the card's own rate.
function impact(m, fh) {
  const amounts = (m.action.match(/\$[\d,]+(?:\.\d+)?[MK]?/g) || []);
  const first = amounts[0];
  const card = fh.profile.liabilities.filter((l) => l.type === "PERSONAL_CREDIT_CARD" && l.balance > 0)
    .sort((a, b) => b.interest_rate - a.interest_rate)[0];
  const home = (fh.key_metrics?.netWorthStatement?.assets?.items ?? []).find((i) => i.name === "Real estate")?.total;
  switch (m.title) {
    case "Pay down revolving card":
      return first && card ? { amount: usd(Number(first.replace(/[$,]/g, "")) * card.interest_rate), text: "less paid in card interest each year", basis: `${first} paid toward a card at ${Math.round(card.interest_rate * 1000) / 10}%` } : null;
    case "Raise mortality coverage": case "Add life cover":
      return first ? { amount: first, text: fh.case.household.some((x) => x.role === "child") ? "more life insurance, paid to your family if one of you dies" : "more life insurance, paid out if you die" } : null;
    case "Add umbrella cover":
      return first ? { amount: first, text: "of protection if someone sues you for more than your other insurance pays" } : null;
    case "Raise annual savings":
      return first ? { amount: first, text: "a year now going into your retirement savings" } : null;
    case "Lower the withdrawal rate":
      return null; // a cap on what he takes out is not money gained: the celebration shows the score instead (26 to 62)
    case "Raise growth allocation toward glide":
      return amounts.length ? { amount: amounts.at(-1), text: "moved into growth investments, closer to the mix your plan suggests for your age" } : null;
    case "Reduce growth allocation toward glide":
      return amounts.length ? { amount: amounts.at(-1), text: "moved out of growth investments, so a market fall moves your savings a little less" } : null;
    case "Reduce single-name concentration":
      return amounts.length ? { amount: amounts.at(-1), text: "moved out of one fund and spread more widely" } : null;
    case "Close a coverage gap":
      return /homeowners/i.test(m.action) && home ? { amount: usd(home), text: "home, covered once it is insured" } : null;
  }
  return null;
}

// The family's money at a glance, before any worry: what they own and owe, and where a year of income goes.
// Every figure is a line of the plan's own net worth and cash flow statements.
const OWN = { "Cash account": "Bank cash", "Investment account": "Investments", "Real estate": "Home", "Vehicle": "Cars", "Other asset": "Other things",
  "Insurance (Cash value)": "Insurance cash value", "Stock compensation": "Company stock", Annuity: "Annuity", Business: "Business" };
const OWE = { "Real estate debt": "Mortgage", "Credit card": "Credit card", "Student loan": "Student loan", "Personal loan": "Personal loans",
  "Business loan": "Business loan", "Investment loan": "Investment loan", "Other debt": "Other debt" };
const CAR = /tesla|toyota|bmw|ford|honda|car|auto|vehicle|porsche/i;
function overview(fh, adults) {
  const nw = fh.key_metrics.netWorthStatement, cf = fh.key_metrics.cashflowStatement;
  const owns = ownsHome(fh);
  const rows = (node, names) => node.items.filter((i) => i.total > 0).map((i) => ({
    label: i.name === "Vehicle" && i.items?.length === 1 ? "Car"
      : i.name === "Personal loan" && i.items?.every((x) => CAR.test(x.name)) ? (i.items.length === 1 ? "Car loan" : "Car loans")
      : names[i.name] ?? i.name,
    amount: Math.round(i.total),
    parts: (i.items ?? []).flatMap((x) => (x.items?.length ? x.items : [x])).filter((x) => x.total > 0).map((x) => ({ name: x.name, amount: Math.round(x.total) })),
  })).sort((a, b) => b.amount - a.amount);
  const OUT = { Taxes: "Taxes", Expenses: "Living costs", "Housing Expenses": owns ? "Your home" : "Rent", "Debt Payments": "Debt payments", Savings: "Saving" };
  const couple = adults.length > 1;
  const earners = adults.map((a) => ({ name: a.first_name, amount: Math.round(a.role === "co-client" ? cf.inflows.coClient : cf.inflows.client) })).filter((e) => e.amount > 0);
  return [
    {
      type: "worth", title: couple ? "What your family owns and owes" : "What you own and owe",
      own: rows(nw.assets, OWN), owe: rows(nw.liabilities, OWE),
      assets: Math.round(nw.assets.total), debts: Math.round(nw.liabilities.total), net_worth: Math.round(nw.netWorth.total),
    },
    {
      type: "money", title: "A year of your money",
      income: Math.round(cf.inflows.total), earners: couple ? earners : [],
      out: cf.outflows.items.filter((i) => i.total > 0).map((i) => ({ label: OUT[i.name] ?? i.name, amount: Math.round(i.total) })).sort((a, b) => b.amount - a.amount),
      left: Math.round(cf.freeCashflow.total), // below zero: more goes out than comes in
    },
    goalsCard(fh, adults),
  ];
}

// 3. What the plan is working toward, in the order it comes: each dated goal with its year, its amount from the
// plan's goal list, and the people it is for. The yearly vacation is a habit, not a milestone, so it is left out.
// Retirements in the same year are one line. The cash cushion is the plan's own months-covered figure.
function goalsCard(fh, adults) {
  const owns = ownsHome(fh);
  const amount = (type, sub) => fh.goals.goalsSummary.find((g) => g.goalType === type && (sub ? g.subType === sub : true))?.amount;
  const planYear = fh.projections.yearly[0].year;
  const items = [];
  for (const g of [...fh.goals.chartGoals].sort((a, b) => a.date.localeCompare(b.date))) {
    const y = Number(g.date.slice(0, 4));
    if (g.subType === "REAL_ESTATE_PURCHASE") items.push({ year: y, kind: "home", label: owns ? "Move to a new home" : "Buy a home", amount: amount("PURCHASE", "REAL_ESTATE_PURCHASE"), of: "home price" });
    else if (g.subType === "VEHICLE_PURCHASE") items.push({ year: y, kind: "car", label: "Buy a car", amount: amount("PURCHASE", "VEHICLE_PURCHASE"), of: "car price" });
    else if (g.goalType === "COLLEGE") continue; // from profile.goals below: chartGoals leaves out a college already under way
    else if (g.goalType === "RETIREMENT") {
      const who = adults.find((a) => (g.name ?? "").startsWith(`${a.first_name}'s`));
      const same = items.find((i) => i.kind === "retire" && i.year === y);
      if (same && who) { same.label = adults.length > 1 ? "You both retire" : same.label; same.ages.push([who.first_name, who.retirement_age]); continue; }
      items.push({ year: y, kind: "retire", label: who ? `${who.first_name} retires` : "Retirement", ages: who?.retirement_age ? [[who.first_name, who.retirement_age]] : [] });
    }
  }
  // every college goal of the plan, with its own start year and total (facts.education), including one that has begun
  const perGoal = fh.key_metrics?.facts?.education?.totalCostPerGoal ?? [];
  for (const g of fh.profile.goals ?? []) {
    if (g.type !== "EDUCATION" || !g.start_year) continue;
    const kid = g.name.replace(/^College\s+/, "");
    const total = (Array.isArray(perGoal) ? perGoal : []).find((x) => x?.label?.startsWith(g.name))?.value ?? amount("COLLEGE");
    items.push({ year: g.start_year, kind: "college", label: g.start_year <= planYear ? `${kid} is in college` : `${kid} starts college`, amount: total, of: "college in total" });
  }
  items.sort((a, b) => a.year - b.year);
  const toRetire = fh.key_metrics?.ratios?.retirementSavings?.yearsToRetirement; // the plan's own count ("20 years away")
  for (const i of items) {
    i.in_years = i.kind === "retire" && typeof toRetire === "number" ? toRetire : i.year - planYear;
    if (i.kind === "retire") {
      i.note = i.ages.length > 1 ? i.ages.map(([n, a]) => `${n} at ${a}`).join(", ") : i.ages.length ? `at ${i.ages[0][1]}` : null;
      delete i.ages;
    }
  }
  const months = fh.key_metrics?.facts?.cash?.monthsCovered?.value;
  // the plan's recommended reserve in months, from its own label: "Recommended emergency reserve (8–9 months of ...)"
  const target = fh.key_metrics?.facts?.cash?.emergencyReserve?.label?.match(/\((\d+)\D+(\d+) months/)?.slice(1).map(Number);
  return {
    type: "goals", title: adults.length > 1 ? "What your plan is working toward" : "What you're working toward",
    plan_year: planYear, items,
    ...(months && { cushion_months: Number(months) }), // months of essential spending your cash covers today
    ...(target && { cushion_target: target }), // [min, max] months the plan recommends
  };
}

export async function buildStory(id) {
  const fh = JSON.parse(readFileSync(new URL(`${id}/financial-health.json`, CASES), "utf8"));
  const persona = readFileSync(new URL(`${id}/persona.md`, CASES), "utf8");
  const { score } = fh;
  const adults = fh.case.household.filter((p) => p.role !== "child");
  const move = score.top_moves[0];
  const worryList = worries(fh);
  const tension = TENSIONS[id] ?? { t: "T1", paths: ["One goal", "The other goal"] };
  const ctx = { kind: tension.kind, planYear: fh.projections.yearly[0].year, owns: ownsHome(fh) };
  const source = tensionText(persona, tension.t);
  const t1 = TENSION_SAID[id] ?? source;
  for (const n of figures(t1)) assert.ok(figures(source).includes(n), `${id}: "${n}" in TENSION_SAID is not in the plan's tension`);
  let rejected = 0;

  const people = [];
  for (const p of adults) {
    const f = facts(fh, p);
    const fallback = template(worryList, f, ctx);
    for (const [w, v] of Object.entries(fallback))
      for (const [k, t] of Object.entries(v)) {
        assert.deepEqual(problems(t, f), [], `${id}/${p.first_name}/${w}/${k}`);
        const n = t.split(/\s+/).length, [lo, hi] = WORDS[k];
        assert.ok(n >= lo && n <= hi, `${id}/${p.first_name}/${w}/${k}: ${n} words, want ${lo} to ${hi}: "${t}"`);
      }
    // the overview sentences: same checks as the worry texts, plus the cash flow behind a "bills fit" claim
    const cf = fh.key_metrics.cashflowStatement;
    const said = Object.fromEntries(Object.entries(overviewSaid(id, f)).filter(([, v]) => v).map(([type, v]) => {
      const t = typeof v === "string" ? v : v.text;
      assert.deepEqual(problems(t, f), [], `${id}/${p.first_name}/${type}/said`);
      const n = t.split(/\s+/).length;
      assert.ok(n >= 8 && n <= 32, `${id}/${p.first_name}/${type}/said: ${n} words, want 8 to 32: "${t}"`);
      if (v.billsFit) {
        const saving = cf.outflows.items.find((i) => i.name === "Savings")?.total ?? 0;
        assert.ok(cf.inflows.total > cf.outflows.total - saving, `${id}/${type}/said: the bills alone do not fit inside the pay`);
      }
      return [type, fill(t, f)];
    }));
    const r = await texts(fh, persona, f, worryList, fallback);
    rejected += r.rejected;
    const by = (k) => Object.fromEntries(Object.entries(r.texts).map(([w, v]) => [w, fill(v[k], f)]));
    const how = by("how_text"), head = by("how_headline");
    people.push({
      id: p.first_name.toLowerCase(),
      name: p.first_name,
      age: p.age,
      retirement_age: p.retirement_age,
      risk_profile: p.risk_profile,
      cards: [
        ...overview(fh, adults).map((c) => (said[c.type] ? { ...c, said: said[c.type] } : c)),
        { type: "worry", title: `${p.first_name}, what keeps you up at night?`, options: worryList },
        {
          type: "how", title: "Where you stand", score: score.published_score, band: score.band,
          pillars: score.pillars.map(sayPillar),
          variants: Object.fromEntries(Object.keys(how).map((w) => [w, { headline: head[w], text: how[w] }])),
          detail: corrected(id, fh.narrative.summary_main), // with the audited fixes of server/corrections.mjs
        },
        // The plan's own yearly projection and its dated goals, for the "years ahead" chart. Nothing is computed here.
        {
          type: "years", title: "Your years ahead",
          // the plan's own horizon: years after the client's age 90 are rows with no age
          series: fh.projections.yearly.filter((r) => r.age_client != null).map((r) => ({ year: r.year, age: r.age_client, invested: Math.round(r.investable_assets), net_worth: Math.round(r.net_worth_todays_dollars) })),
          milestones: fh.goals.chartGoals
            .filter((g) => ["PURCHASE", "COLLEGE", "RETIREMENT"].includes(g.goalType))
            .map((g) => ({ year: Number(g.date.slice(0, 4)), label: g.subType === "REAL_ESTATE_PURCHASE" ? "Home" : g.subType === "VEHICLE_PURCHASE" ? "Car" : g.goalType === "COLLEGE" ? `${g.name.replace(/^College\s+/, "")}'s college` : g.name.replace(/'s Retirement$/, " retires") })),
          said: (() => {
            const t = YEARS_SAID[id];
            for (const n of figures(t ?? "")) assert.ok(figures(persona + JSON.stringify(fh.narrative)).includes(n), `${id}: "${n}" in YEARS_SAID is not in the plan`);
            return t;
          })(),
          // the year the plan's stated age falls in (persona: "run out at 85"), so the chart and the texts agree;
          // the first projection year at zero only when the plan states no age
          runs_out_year: (() => {
            const age = fh.key_metrics?.retirementAndOtherGoals?.assetDepletion?.ageWhenTheyRunOutOfLiquidAssets;
            return (typeof age === "number" && fh.projections.yearly.find((r) => r.age_client === age)?.year)
              || (fh.projections.yearly.find((r) => r.investable_assets <= 0)?.year ?? null);
          })(),
        },
        {
          type: "tension", title: "Same money, two jobs", variants: by("tension_text"), detail: t1,
          paths: tension.paths.map((label, k) => {
            const said = PATH_SAID[id]?.[k];
            const known = figures(persona + JSON.stringify(score.top_moves.map((m) => [m.score_before, m.score_after])) + fh.narrative.summary_main);
            for (const n of figures(said ?? "")) assert.ok(known.includes(n), `${id}: "${n}" in PATH_SAID is not in the plan`);
            return { id: "ab"[k], label, ...(said && { said }) };
          }),
          plan_path: PLAN_PATH[id] ?? null,
          ...(PATHS_BY_WORRY[id] && {
            by_worry: Object.fromEntries(Object.entries(PATHS_BY_WORRY[id]).map(([w, pair]) => [w, pair.map(([label, said], k) => {
              const known = figures(persona + fh.narrative.summary_main);
              for (const n of figures(label + " " + said)) assert.ok(known.includes(n), `${id}/${w}: "${n}" in PATHS_BY_WORRY is not in the plan`);
              return { id: "ab"[k], label, said };
            })])),
          }),
        },
        { type: "step", title: "Where to start", move: move.title, move_plain: plainMove(move), action: sayAction(move.action), detail: sayAction(move.action), effort: move.effort, variants: by("step_why") }, // detail: the plan's words, behind Go deeper
        { type: "gain", title: "What that step changes", score_before: move.score_before, score_after: move.score_after },
      ],
      end: { type: "end", title: `Your story, ${p.first_name}`, variants: by("link") },
    });
  }
  if (adults.length > 1)
    for (const p of people)
      p.cards.push({
        type: "couple", title: "One plan, two of you",
        profiles: adults.map((a) => ({ name: a.first_name, risk_profile: a.risk_profile })), move: move.title, move_plain: plainMove(move),
      });
  // the closing card comes last, after the couple card when there is one
  for (const p of people) { p.cards.push(p.end); delete p.end; }

  return {
    story: {
      id, household: adults.map((a) => a.first_name).join(" & "),
      kids: fh.case.household.filter((p) => p.role === "child").map((k) => ({ name: k.first_name, age: k.age })),
      city: `${fh.case.city}, ${fh.case.state}`, score: score.published_score, band: score.band,
      moves: score.top_moves.map((m) => ({ title: m.title, plain: plainMove(m), action: sayAction(m.action), score_before: m.score_before, score_after: m.score_after, impact: impact(m, fh), how: HOW[m.title],
        // a step that happens years from now is agreed with the advisor, not ticked off today
        ...(m.title === "Lower the withdrawal rate" && { decide: true }) })),
      people,
    },
    rejected,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) { // run directly (works on Windows too)
  // self-check of the figure guard
  const f0 = { score: "26" };
  assert.deepEqual(problems("You scored {{score}}", f0), []);
  assert.equal(problems("You scored 26", f0).length, 1);
  assert.equal(problems("You scored {{made_up}}", f0).length, 1);
  assert.equal(fill("You scored {{score}}", f0), "You scored 26");
  assert.equal(
    tensionText("## Tensions\n\n- **T3 (MEDIUM):** O2 against O5. The card costs $3,240 a year (O2, O5).\n", "T3"),
    "The card costs $3,240 a year.",
  );

  console.log(MOCK ? "Mode: mock (no AI call)" : `Mode: AI (${MODEL} via ${AI.name})`);
  mkdirSync(OUT, { recursive: true });
  for (const id of readdirSync(CASES).filter((d) => !d.startsWith("."))) {
    const { story: s, rejected } = await buildStory(id);
    for (const p of s.people) {
      assert.ok(p.cards.length >= 5);
      for (const c of p.cards.filter((c) => c.variants))
        assert.deepEqual(Object.keys(c.variants).sort(), p.cards.find((c) => c.type === "worry").options.map((o) => o.id).sort(), `${id}: a worry has no text`);
    }
    writeFileSync(new URL(`${id}.json`, OUT), JSON.stringify(s, null, 2));
    console.log(`${id}: ${s.people.map((p) => p.name).join(", ")} · ${s.people[0].cards.find((c) => c.type === "worry").options.length} worries · ${rejected} AI texts rejected`);
  }
}
