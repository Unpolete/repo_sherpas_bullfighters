// Which AI the app talks to. Both speak the OpenAI chat-completions format:
// - GOOGLE_API_KEY set: Google's Gemini API directly (billed to that Google account, not the hackathon credits)
// - otherwise TEAM_KEY: the hackathon's Sherpas proxy
// Read at call time so a key added to .env is picked up after a restart.
const GOOGLE = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";

export const llm = () => {
  if (process.env.GOOGLE_API_KEY)
    return { url: GOOGLE, key: process.env.GOOGLE_API_KEY, model: process.env.GOOGLE_MODEL || "gemini-3.1-flash-lite", name: "Google Gemini" };
  if (process.env.TEAM_KEY)
    return {
      url: `${(process.env.LLM_PROXY_URL || "https://llm-hackathon.sherpaswealth.com").replace(/\/$/, "")}/v1/chat/completions`,
      key: process.env.TEAM_KEY, model: process.env.LLM_MODEL || "gpt-5-mini", name: "Sherpas proxy",
    };
  return null;
};

// The organisers' team limits on the AI proxy: 60 requests a minute and 4 at once, for the whole team.
// Every call to an AI service (the Coach, its tries again, spoken answers, the story texts) goes through here,
// so one server stays within half of each (30 a minute, 2 at once) and two teammates' servers together stay within the limit.
// A call that finds no room waits up to `waitMs` for one, then fails as "busy" instead of piling onto the proxy.
const PER_MIN = Number(process.env.AI_PER_MIN || 30), AT_ONCE = Number(process.env.AI_AT_ONCE || 2);
let started = [], running = 0;
export async function aiFetch(url, options, { waitMs = 15_000 } = {}) {
  const until = Date.now() + waitMs;
  for (;;) {
    started = started.filter((t) => t > Date.now() - 60_000);
    if (running < AT_ONCE && started.length < PER_MIN) break;
    if (Date.now() > until) throw Object.assign(new Error("AI busy: this server's share of the team limit is in use"), { busy: true });
    await new Promise((ok) => setTimeout(ok, 250));
  }
  running++;
  started.push(Date.now());
  try { return await fetch(url, options); } finally { running--; }
}
export const aiLoad = () => ({ running, lastMinute: started.filter((t) => t > Date.now() - 60_000).length, perMinute: PER_MIN, atOnce: AT_ONCE });
