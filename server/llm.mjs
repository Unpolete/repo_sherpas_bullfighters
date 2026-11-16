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
