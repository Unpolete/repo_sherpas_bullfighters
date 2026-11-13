// Builds stories/<family>.json from cases/: one Wrapped per adult, with a text variant per worry.
// Run: node scripts/build-stories.mjs          (uses the AI when GOOGLE_API_KEY or TEAM_KEY is in .env)
//      node scripts/build-stories.mjs --mock   (no AI call: fixed templates, same checks)
//
// Rule that keeps figures honest: the AI writes text with {{placeholders}} only, never digits.
// This script fills every placeholder from the plan's JSON and rejects any text that holds a digit
// or an unknown placeholder. A rejected text is retried once, then replaced by the template.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";

const ROOT = new URL("../", import.meta.url);
const CASES = new URL("cases/", ROOT);
const OUT = new URL("stories/", ROOT);
try { process.loadEnvFile(new URL(".env", ROOT).pathname); } catch {}
import { llm } from "../server/llm.mjs";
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
  "timothy-melanie-weah": { t: "T3", kind: "cash_vs_card", paths: ["Keeping our cash as it is", "Paying off the credit card"] },
  "daniel-emily-johnson": { t: "T5", kind: "college_vs_retirement", paths: ["The kids' college", "Our own retirement"] },
  "samantha-lewis": { t: "T1", kind: "college_vs_retirement", paths: ["The kids' college", "My own retirement"] },
};
// The plan's own tension, said to the person: same facts and figures as persona.md, in the second person and
// plain words. Checked below: every figure here must appear in the persona's tension line.
const TENSION_SAID = {
  "michael-carter": "The $113,300 down payment and your retirement saving draw on the same money, and you have $30,000 in cash for it. So the plan pays for the home mostly from your investments, which leaves less to carry you after you stop working.",
  "timothy-melanie-weah": "You carry $18,000 on a card at 18% while your cash sits well above your emergency reserve. The card costs about $3,240 a year in interest; the cash earns roughly $150 a year.",
  "daniel-emily-johnson": "You put $8,000 a year into the college plan and nothing into retirement, although retirement is the bigger gap of the two.",
  "samantha-lewis": "Your savings go to taxable and cash accounts, and your retirement accounts hold $0. The $98,838 still needed for college, savings that run out at 73 and a $6,418 yearly shortfall all compete for the same money, and the 2030 home adds one more call on it. College payments have already started.",
};
// Each step's action in everyday words, keyed by the plan's own action text. Same figures as the plan (checked below).
const ACTION_SAID = {
  "Add $1M of umbrella to raise the liability shield": "Add $1M of umbrella insurance. It pays if someone sues you for more than your home or car insurance covers.",
  "Cutting withdrawals to $10,300/year (6.0%) reaches the sustainable band": "Plan to take out $10,300 a year (6.0%) from your investments in retirement, a pace the plan rates as sustainable.",
  "Move the invested mix from 74% to 88% growth (glide 98%) for the next horizon-fit band — about $19,900 of the invested book": "Move about $19,900 so that 88% of your investments are in stocks instead of 74%, closer to the mix the plan suggests for your age.",
  "Pay $6,800 on the 18% card from cash to remove high revolving exposure and clear the gate": "Pay $6,800 off the 18% card from your cash. That is the step holding your score back the most.",
  "Add $235,000 of life cover to raise the mortality ratio and clear the gate": "Add $235,000 of life insurance, so your family is better covered if one of you dies.",
  "Add $1,166,000 of life cover to reach the next mortality-coverage anchor": "Add $1,166,000 of life insurance between you, so the family is covered if one of you dies.",
  "Redirect $15,032/year of free cash flow into savings to raise retirement-directed savings toward the next band": "Put the $15,032 a year you have left over into retirement savings.",
  "Add homeowners insurance on Primary home so coverage integrity clears that gap": "Insure your home. If you already have a policy, tell your advisor so the plan can count it.",
  "Bring VTI from 39% to 25% of investable for the next concentration band — about $58,300 of that line": "Move about $58,300 out of VTI so it is 25% of your investments instead of 39%, spreading the risk.",
  "Move the invested mix from 85% to 80% growth (glide 80%) for the next horizon-fit band — about $17,100 of the invested book": "Move about $17,100 out of stocks, so they are 80% of your investments instead of 85%.",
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
    "You'd put the home first. The plan's first step doesn't buy it, but it keeps a lawsuit from reaching the $30,000 you have saved toward it.",
    "You'd put retirement first. The step that helps it most comes later in your plan: taking less out of your investments, which lifts your score from 26 to 62.",
  ],
  "timothy-melanie-weah": [
    "You'd rather keep the cash. The plan still starts with the card, because it costs about $3,240 a year in interest while the cash earns roughly $150.",
    "Your plan agrees: paying down the card comes first, using cash you already hold.",
  ],
  "daniel-emily-johnson": [
    "You'd put college first. Life insurance is what keeps college paid for if one of you dies, so this step protects that choice.",
    "Your plan agrees that retirement is the bigger gap. Its first step protects the family, and putting the $15,032 a year you have left over into retirement comes next.",
  ],
  "samantha-lewis": [
    "You'd put college first, and the payments have already started. Insuring your home protects the savings those payments come from.",
    "You'd put retirement first, where your plan sees the biggest risk: savings that run out at 73. Insuring your home protects the savings retirement depends on.",
  ],
};
// One sentence under the years chart that ties it to the rest of the story, in the plan's own figures (checked below).
const YEARS_SAID = {
  "michael-carter": "Your plan has your savings lasting until about 85, six years before it ends at 91. Retiring at 58 is what draws them down.",
  "timothy-melanie-weah": "Your retirement is covered: income pays 93% of what you'll spend, and your savings last to the end of the plan at 91.",
  "daniel-emily-johnson": "Your savings dip once you retire and then hold: the plan has the money lasting to 91 with a modest cushion left.",
  "samantha-lewis": "Your score is strong today, and this is the loose end: as the plan stands, your savings run out at 73.",
};
const figures = (t) => (t.match(/\$?\d[\d,]*(\.\d+)?%?/g) || []).map((n) => n.replace(/[$,%]/g, ""));

// A tension line of persona.md as readable text: no markdown, no T1/O2 codes, figures untouched.
export const tensionText = (persona, t) =>
  plain(section(persona, "Tensions").split("\n").find((l) => l.includes(`**${t}`)) || "")
    .replace(/^T\d+\s*(\([A-Z]+\))?:\s*/, "")
    .replace(/\s*\((HIGH|MEDIUM|LOW)\)/, "")
    .replace(/^[^.$]*\bO\d[^.$]*\.\s+/, "")
    .replace(/\s*\((?:[OD]\d\w*(?:,\s*|\s+and\s+)?)+\)/g, "");

// Plain names for the plan's step titles (score.top_moves[].title): verb first, 2 to 6 words, no digits.
const PLAIN = {
  "Pay down revolving card": "Pay down the credit card",
  "Raise mortality coverage": "Get more life insurance",
  "Add life cover": "Get more life insurance",
  "Add umbrella cover": "Add umbrella insurance against lawsuits",
  "Raise annual savings": "Put your leftover money toward retirement",
  "Lower the withdrawal rate": "Take less out of your investments",
  "Raise growth allocation toward glide": "Shift more investments into stocks",
  "Reduce growth allocation toward glide": "Shift some investments out of stocks",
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
    weakest_pillar: weakest.pillar,
    weakest_points: weakest.points_shown_in_app,
  };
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
  return f;
}

// Worry options come only from what the plan holds: its goals, debts and protection gaps.
// Labels carry no "I" and no names: the app also shows them lower-cased ("worries most about: ...").
function worries(fh) {
  const opts = [];
  for (const g of fh.goals.chartGoals) {
    if (g.goalType === "RETIREMENT" && !opts.some((o) => o.id === "retirement"))
      opts.push({ id: "retirement", label: "Having enough to retire" });
    if (g.subType === "REAL_ESTATE_PURCHASE") opts.push({ id: "home", label: `Affording a home in ${year(g.date)}` });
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
// ctx.kind is the family's tension (TENSIONS), ctx.planYear the plan's first projection year.
// Every text is checked against problems() for every person before any story is written.
export function template(worryList, f, ctx) {
  const soon = (y) => y && Number(y) - ctx.planYear <= 2;
  const kids = !!f.kids;

  const how = {
    home: soon(f.home_year)
      ? ["A home in {{home_year}} needs cash first",
         "The plan sets aside {{down_payment}} for the down payment, {{name}}. You have {{cash}} in cash, so the plan's projection takes most of it from your investments."]
      : f.cash_short
      ? ["A home in {{home_year}}, after college bills",
         "The plan has a {{home_price}} home in {{home_year}}, with {{down_payment}} down. Before then, college for {{kids}} and a yearly shortfall of {{cash_short}} draw on the same cash."]
      : ["Planning your cash for a {{home_year}} home",
         "The plan has a {{home_price}} home in {{home_year}}, with {{down_payment}} down. You hold {{cash}} in cash today, but part of it is your emergency reserve and part has other jobs."],
    college: soon(f.college_year)
      ? ["College bills are already arriving",
         "College for {{kids}} is planned at {{college_per_child}} each, and the payments have begun. About {{college_gap}} is still to find, and the plan counts nothing saved in college plans."]
      : f.college_saved
      ? ["College for {{kids}} starts in {{college_year}}",
         "Each child's college is planned at {{college_per_child}}. The college plan already holds {{college_saved}} and gets money every year, and about {{college_gap}} is still needed on top."]
      : ["College for {{kids}} starts in {{college_year}}",
         "Each child's college is planned at {{college_per_child}}. Nothing is saved for it yet and about {{college_gap}} is needed, but you have time on your side."],
    retirement: f.runs_out_age
      ? ["Retiring at {{retirement_age}} needs more saved",
         "As the plan stands, {{name}}, your savings last until about {{runs_out_age}}, and the plan runs to {{plan_end_age}}. Your retirement income covers {{income_share}} of what you'll spend; savings carry the rest."]
      : f.retirement_extra_yearly
      ? ["Retirement is the biggest gap in your plan",
         "Today, {{retirement_saving_yearly}} a year goes into your retirement accounts. Closing the gap would take about {{retirement_extra_yearly}} more a year, while {{free_cash}} is left over each year."]
      : ["Retirement looks on track",
         "As a projection, your retirement income covers {{income_share}} of what you'll spend, and your savings last to the end of the plan at {{plan_end_age}}. Both employer matches are fully used."],
    debt: f.spare_cash
      ? ["A card balance beside plenty of cash",
         "You owe {{card_balance}} at {{card_rate}} while {{cash}} sits in cash. At today's payments the card clears in {{card_payoff_year}}, and nearly all of each payment is interest."]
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
         "Your {{life_cover}} of life insurance is within the plan's range, and your umbrella and disability cover are in place. One gap: the plan has no insurance on record for your home."]
      : f.spare_cash
      ? ["Your cash is strong, your cover is thin",
         "{{kids}} rely on both your incomes. You have {{life_cover}} of life insurance, {{life_gap}} short of the plan's lowest amount, and there's no umbrella policy yet."]
      : ["Protection is the thinnest part of your plan",
         "You have {{life_cover}} of life insurance, {{life_gap}} short of what the plan suggests for a family with {{kids}}. There's also no umbrella policy, the cover against lawsuits."],
    other: !kids && f.cash_short
      ? ["Your pay has more jobs than dollars",
         "You save a lot, {{name}}, yet about {{cash_short}} more goes out each year than comes in. A home, retirement and a cash cushion all draw on the same pay."]
      : f.cash_short
      ? ["A strong plan with one loose end",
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
      home: "Your cash could pay down the {{card_rate}} card or wait for the {{home_year}} home. The card costs far more in interest than the cash earns in the bank.",
      college: "The cash above your reserve could pay down the card, start college savings, or both. Today it earns very little, while the card charges {{card_rate}}.",
      retirement: "With retirement covered, the real choice is closer to home: keep {{spare_cash}} of spare cash in the bank, or put some of it on the {{card_rate}} card.",
      debt: "You pay {{card_rate}} on the card while your cash earns almost nothing. Putting some of the cash above your reserve on the card means less interest every month.",
      protection: "The same spare cash could pay down the card or pay for more cover. Your plan puts the card first and more life insurance right after it.",
      other: "You hold {{cash}} in cash and owe {{card_balance}} on the card. Keeping all the cash feels safe, yet the card costs far more than the cash earns.",
    },
    college_vs_retirement: f.free_cash ? {
      college: "Money goes into the college plan every year, while nothing goes into your retirement accounts. Retirement is the bigger gap, and both pull on the same savings.",
      retirement: "The plan projects your money lasting to {{plan_end_age}}, with a thin cushion. Each dollar sent to college now is one that won't grow for retirement.",
      debt: "The card at {{card_rate}}, college and retirement all wait on the same {{free_cash}} a year. The card costs the most per dollar; retirement is the biggest gap.",
      protection: "More life insurance and an umbrella policy cost money, and so do college and retirement. All of it comes from the same {{free_cash}} left over each year.",
      other: "You and {{partner}} send money to college every year and none to retirement accounts. Both goals matter, and the plan leaves the order to the two of you.",
    } : {
      home: "A home in {{home_year}} adds a third call on the same money. Before that, college for {{kids}} and your own retirement already compete for your savings.",
      college: "College is now and retirement is later, and both draw on the same savings. None of your savings go to retirement accounts yet, and {{college_gap}} for college is still to find.",
      retirement: "Your savings are projected to run out at {{runs_out_age}}. College payments are due now, and each dollar sent to college is one that won't grow for retirement.",
      protection: "Your cover is in place, so it isn't competing for money. The choice is between college for {{kids}} and saving for your own retirement.",
      other: "You save a lot, but none of it is aimed at retirement yet. College for {{kids}} is due now, retirement later, and both draw on the same savings.",
    },
  };

  const step = {
    "Raise mortality coverage": {
      college: "If something happened to you or {{partner}}, life insurance would help pay for college for {{kids}}. It adds no savings, but it protects the plan.",
      retirement: "It doesn't add to retirement savings. It keeps the family's plan going if one income stops, and it takes little effort.",
      debt: "It doesn't pay down the card. It means the mortgage, the card and the other debts wouldn't fall on one income alone.",
      protection: "This goes straight at your worry: more life insurance toward the gap the plan found, and it takes little effort.",
      other: "Protection is the weakest part of your plan, and this step takes little effort. It lifts your score from {{score_before}} to {{score_after}}.",
    },
    "Add umbrella cover": {
      home: "It doesn't help with the down payment. It protects the savings you're building for the home if someone sues you.",
      retirement: "It doesn't add to retirement. It keeps a lawsuit from reaching the savings you're counting on later, and it takes little effort.",
      debt: "It doesn't touch the card. Your plan ranks it first because it takes little effort and shields what you've built.",
      protection: "This is the cover you don't have yet: it pays when someone sues you for more than your other insurance covers.",
      other: "It's the easiest step on your list. It protects your savings from a lawsuit and lifts your score from {{score_before}} to {{score_after}}.",
    },
    "Close a coverage gap": {
      home: "It's about the home you own now. The plan has no insurance on record for it, and your house is most of what you own.",
      college: "It doesn't pay for college. It keeps one bad event at home from eating into the money college depends on.",
      retirement: "It doesn't add to retirement. It stops your home, most of what you own, from being an uninsured risk.",
      protection: "The plan has no insurance on record for your home. If you already have it, tell your advisor so the plan is right.",
      other: "It's the one gap in your protection. Insuring your home lifts your score from {{score_before}} to {{score_after}}.",
    },
    "Pay down revolving card": {
      home: "It uses part of the cash above your reserve, not the reserve itself, and stops interest eating money the home could use.",
      college: "Every month of card interest is money that could go to college for {{kids}}. Paying the card down frees some of it.",
      retirement: "This works on what holds the plan back instead: the card at {{card_rate}} while cash sits idle in the bank.",
      debt: "This goes straight at your worry: pay down part of the card from the cash you already hold.",
      protection: "The card comes first in the plan and more life insurance comes next. Paying down the card lifts a limit on your score.",
      other: "It uses cash you already have, and it lifts your score from {{score_before}} to {{score_after}} by removing one limit holding it down.",
    },
  }[f.first_step] ?? {};

  return Object.fromEntries(worryList.map((w) => {
    const [how_headline, how_text] = how[w.id];
    return [w.id, {
      how_headline, how_text,
      tension_text: tension[ctx.kind]?.[w.id] ?? tension[ctx.kind]?.other ??
        "The same money is being asked to do two jobs. Choosing which comes first is a choice for you and your advisor.",
      step_why: step[w.id] ?? "This is the step your plan ranks first. It lifts your score from {{score_before}} to {{score_after}}.",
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
    `If the first step ({{first_step_plain}}) does not address a worry directly, say what it does do instead; do not pretend.`,
    `Tone examples (other families, do not copy their figures):\n- how_text: "As the plan stands, your savings last until about {{runs_out_age}}, and the plan runs to {{plan_end_age}}. Your retirement income covers {{income_share}} of what you'll spend; savings carry the rest."\n- step_why: "It doesn't add to retirement. It keeps a lawsuit from reaching the savings you're counting on later, and it takes little effort."`,
    `STRICT RULE: never write a digit. For any figure, name or amount, use only these placeholders, written as {{key}}:`,
    JSON.stringify(f, null, 1),
    `Plan summary (context only, do not quote its numbers):\n${fh.narrative.summary_main}`,
    `Main tension in the plan (context only):\n${plain(section(persona, "Tensions").split("\n").find((l) => l.includes("T1")) || "")}`,
    `Return JSON: an object with one key per worry id below. Each value is {"how_headline": max 8 words, "how_text": max 35 words, "tension_text": max 40 words about the two competing uses of the same money, "step_why": max 25 words on why {{first_step_plain}} helps with this worry}. Open each card from the angle of that worry. When the score is low, do not lead the headline with it.`,
    `Worries: ${JSON.stringify(worryList.map((w) => ({ id: w.id, label: w.label })))}`,
  ].join("\n\n");
  const r = await fetch(AI.url, {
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
  for (const w of worryList) out[w.id] ??= fallback[w.id];
  return { texts: out, rejected };
}

const WORDS = { how_headline: [3, 8], how_text: [15, 35], tension_text: [15, 40], step_why: [10, 25] };

export async function buildStory(id) {
  const fh = JSON.parse(readFileSync(new URL(`${id}/financial-health.json`, CASES), "utf8"));
  const persona = readFileSync(new URL(`${id}/persona.md`, CASES), "utf8");
  const { score } = fh;
  const adults = fh.case.household.filter((p) => p.role !== "child");
  const move = score.top_moves[0];
  const worryList = worries(fh);
  const tension = TENSIONS[id] ?? { t: "T1", paths: ["One goal", "The other goal"] };
  const ctx = { kind: tension.kind, planYear: fh.projections.yearly[0].year };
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
        { type: "worry", title: `${p.first_name}, what keeps you up at night?`, options: worryList },
        {
          type: "how", title: "Where you stand", score: score.published_score, band: score.band,
          pillars: score.pillars.map((x) => ({ name: x.pillar, points: x.points_shown_in_app })),
          variants: Object.fromEntries(Object.keys(how).map((w) => [w, { headline: head[w], text: how[w] }])),
          detail: fh.narrative.summary_main,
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
          runs_out_year: fh.projections.yearly.find((r) => r.investable_assets <= 0)?.year ?? null, // year only: the written plan states the age
        },
        {
          type: "tension", title: "Same money, two jobs", variants: by("tension_text"), detail: t1,
          paths: tension.paths.map((label, k) => {
            const said = PATH_SAID[id]?.[k];
            const known = figures(persona + JSON.stringify(score.top_moves.map((m) => [m.score_before, m.score_after])) + fh.narrative.summary_main);
            for (const n of figures(said ?? "")) assert.ok(known.includes(n), `${id}: "${n}" in PATH_SAID is not in the plan`);
            return { id: "ab"[k], label, ...(said && { said }) };
          }),
        },
        { type: "step", title: "Where to start", move: move.title, move_plain: plainMove(move), action: sayAction(move.action), effort: move.effort, variants: by("step_why") },
        { type: "gain", title: "What that step changes", score_before: move.score_before, score_after: move.score_after },
      ],
    });
  }
  if (adults.length > 1)
    for (const p of people)
      p.cards.push({
        type: "couple", title: "One plan, two of you",
        profiles: adults.map((a) => ({ name: a.first_name, risk_profile: a.risk_profile })), move: move.title, move_plain: plainMove(move),
      });

  return {
    story: {
      id, household: adults.map((a) => a.first_name).join(" & "),
      kids: fh.case.household.filter((p) => p.role === "child").map((k) => ({ name: k.first_name, age: k.age })),
      city: `${fh.case.city}, ${fh.case.state}`, score: score.published_score, band: score.band,
      moves: score.top_moves.map((m) => ({ title: m.title, plain: plainMove(m), action: sayAction(m.action), score_before: m.score_before, score_after: m.score_after })),
      people,
    },
    rejected,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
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
        assert.deepEqual(Object.keys(c.variants).sort(), p.cards[0].options.map((o) => o.id).sort(), `${id}: a worry has no text`);
    }
    writeFileSync(new URL(`${id}.json`, OUT), JSON.stringify(s, null, 2));
    console.log(`${id}: ${s.people.map((p) => p.name).join(", ")} · ${s.people[0].cards[0].options.length} worries · ${rejected} AI texts rejected`);
  }
}
