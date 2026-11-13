// Sentences of the plan's own narrative that the data audit found wrong or misleading next to the rest of the app.
// Each fix uses only figures the plan states elsewhere (the source is named). Applied wherever the narrative is shown
// or given to the Coach, so the app never repeats the slip. Report these to Sherpas.
export const CORRECTIONS = {
  "timothy-melanie-weah": [
    // persona: about $270 of each $300 payment is interest, each month
    ["close to the $270 a year of interest it generates", "close to the $270 a month of interest it generates"],
    // net worth statement: $695,500 (the $728,500 leaves out the card and student loan)
    ["have $728,500 in equity, yet", "a net worth of $695,500, yet"],
  ],
  "michael-carter": [
    // persona and goals: $113,300 is the down payment on a $550,000 home
    ["a $113,300 home purchase", "a $113,300 down payment on a $550,000 home"],
  ],
};

export const corrected = (family, text) =>
  (CORRECTIONS[family] ?? []).reduce((t, [from, to]) => t.replaceAll(from, to), String(text));
