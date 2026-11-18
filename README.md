# Your Financial Story — team Bullfighters

A web app that brings each family's Sherpas financial plan to life. Each adult gets a short, personal **story** (a "Wrapped") built from their own plan: it asks what worries them, tells their plan around that worry and ends on one first step. Around the story sits a small **website** to come back to: their goals and steps, an AI **Coach** that explains the plan in plain words, and a direct line to their **advisor**, who sees what each person answered, chose and did.

Every figure on screen comes from the family's plan in [`cases/`](cases/). Nothing is invented: the story texts may only use placeholders the build fills from the plan, and the Coach drops any answer that holds a figure the plan does not.

Built for the Sherpas x UPV Sigma Data Club hackathon "Bring the plan to life" (November 2026).

---

## Two ways to start

### 1. Open the public link (nothing to install)

**https://your-financial-story.onrender.com**

- Works on a phone (it is made for one) and on a computer.
- The first visit can take about a minute: the free server sleeps when nobody uses it.
- It always runs the latest version of the `your-financial-story` branch, and its demo answers start empty after each deploy.
- The jury shares one demo database: what one person answers shows up for everyone using that same persona.

### 2. Run it on your own computer

You need **Node 22.13 or later** (it uses Node's built-in SQLite) and **git**.

```bash
git clone https://github.com/Unpolete/repo_sherpas_bullfighters.git
cd repo_sherpas_bullfighters
git checkout your-financial-story
npm --prefix web install
npm run build
cp .env.example .env        # Windows PowerShell: copy .env.example .env
npm start
```

Then open **http://localhost:3001**.

The app works with an empty `.env`. Add a key to switch the AI on (see [Keys and settings](#keys-and-settings)), then stop the server (Ctrl+C) and run `npm start` again: the `.env` is read only at start. The start line says what is on, for example `Coach: Google Gemini`.

**Always on the latest version:** instead of `npm start`, run

```bash
npm run live
```

It builds and starts the app, then checks GitHub every 30 seconds. When there is a new commit on the branch it pulls it, rebuilds and restarts by itself: just refresh the browser. It never throws away local edits: if you changed files, it stops updating and tells you. Stop it with Ctrl+C.

---

## Signing in

The families are synthetic, so sign-in is a demo: it never asks for a real password or personal details.

1. On the first screen, tap **Demo accounts**.
2. Pick a person, or **Advisor**. Username and code fill in by themselves.
3. Tap **Sign in**.

| Who | Username | Family |
|---|---|---|
| Timothy, Melanie | `timothy@weah.demo`, `melanie@weah.demo` | The Weahs: a couple in San Francisco with two young sons |
| Michael | `michael@carter.demo` | Michael Carter: single, Austin, buying a home |
| Daniel, Emily | `daniel@johnson.demo`, `emily@johnson.demo` | The Johnsons: a couple with two children near college age |
| Samantha | `samantha@lewis.demo` | Samantha Lewis: single parent, college already started |
| The advisor | `advisor@sherpas.demo` | Sees every family |

The demo code is **`2026`** for everyone. Each person sees only their own plan; the advisor sees all four families. Sign out from the round initial button at the top right.

For the demo we suggest **Melanie Weah** (a couple, so the partner features show) and **Michael Carter** (the most at-risk plan).

---

## What you can do, and where

### For a family member

Until you have started your story, signing in opens a short **Welcome** screen that explains what is coming, with **Start my story** or **Go to my home**. Once you have answered the story's first question, signing in goes straight to Home.

The menu (top bar on a computer, tab bar at the bottom on a phone) has five places: **Home · Story · Goals · Coach · Advisor**.

#### Home — `/f/<family>/<person>`
- A greeting with your situation in one line (your health score and what the plan says about it).
- **Your next step** as the main block, with why it comes first. Tap it to go to it.
- **Your plan in figures:** what is yours after debts, what is left over (or short) each year, your health score, your cash cushion in months, and your savings projected to retirement.
- Four ways in: **Watch your story**, **Your goals**, **Talk to your Coach** (with a question suggested from your own plan) and **Ask your advisor** (with the latest answer or what is still waiting).
- For a couple: whether your partner has been through their story yet, with **Send <partner> the story**.

#### The story (the Wrapped) — `/f/<family>/<person>/story`
Open it from **Story** in the menu or **Watch your story** on Home. Ten short cards (eleven for a couple), each a part of your plan with its own figures:

1. **What you own and owe** — the family on paper, and what is yours after debts.
2. **A year of your money** — where a year of income goes, and what is left (or short).
3. **What your plan is working toward** — every dated goal (car, home, college, retirement) with years to go and amount, and your cash cushion.
4. **What keeps you up at night?** — you pick your worry. The rest of the story is told around it.
5. **Where you stand** — your health score by area, with the area you asked about highlighted.
6. **Your years ahead** — your savings projected year by year, with your goals on the line.
7. **Same money, two jobs** — two uses of the same money: you pick one first and your plan answers.
8. **Where to start** — the first step in plain words: how to do it and what it is worth.
9. **What that step changes** — what the step is worth in money, and every step of your plan.
10. **One plan, two of you** (couples) — both partners' answers side by side, the step you share, and **Ask <partner> to answer**.
11. **Your story** — your worry, your choice and your first step joined in one sentence, with **Remind me next month** and **Start with this step**.

How to move:
- **Phone:** tap the right side for the next card, the left side to go back.
- **Computer:** the arrow keys or the space bar.
- **Go deeper:** swipe up on a card, or tap **Go deeper**, for three tabs:
  - **Full plan** — the plan's complete PDF report (the Lewis case has none).
  - **Listen** — that card explained out loud, recorded, playing over the card with pause and play. From there you can ask the Coach out loud.
  - **Chat** — the written Coach, opened on that card's topic.

On a wide computer screen the story shows inside a phone frame, as a family would see it. Add `?full` to the address to see it full size.

#### Goals — `/f/<family>/<person>/goals`
- **Still to do:** your next step with **Yes, it's done**, **Not yet: remind me next month on WhatsApp** and **Ask my advisor about it**, followed by your later steps.
- Marking a step done opens a **celebration** with what it is worth in money (for example "$1,224 less paid in card interest each year"), **Undo**, and, for a couple, **Tell <partner>**.
- **Done:** the steps you have done, who marked them and when.
- **Coming up in your plan:** your goals on a line of time, with year, years to go and amount.
- For a couple: **Together with <partner>**, with **Send <partner> the story** if they haven't been through it.

#### Coach — `/f/<family>/<person>/coach`
An AI that explains your plan in plain words, with suggested questions built from your plan.
- It answers why and what-if questions itself, only from your plan's figures.
- Decisions (buy, sell, borrow, pick a product), tax and legal questions go to the advisor: such an answer offers **Send this question to my advisor**.
- **Ask by voice:** press it and say your question. It appears in the chat, and the Coach answers in writing and out loud (in an ElevenLabs voice when the server has a voice key, otherwise the browser's own voice). **Say it again** repeats an answer. Voice questions need Chrome, Edge or Safari. The full PDF is linked too.
- Needs an AI key on the server (see [Keys and settings](#keys-and-settings)); without one it says it is off.

#### Advisor — `/f/<family>/<person>/advisor`
- Write a question to your advisor, or tap **Book a call**.
- Every question you sent (from here, the Coach or Goals) shows with its answer, or "Waiting for your advisor's answer".
- Answers appear by themselves while the page is open.

### For the advisor

Sign in as **Advisor**.

#### Client list — `/advisor`
The four families ranked by money at risk, each with the one thing that needs the advisor now.

#### A family's sheet — `/advisor/<family>`
- **Before you meet:** what each person's answers suggest, for example "would fund X first, which goes against step 1", partners who disagree, or a partner who hasn't answered.
- The plan's steps and which are done.
- Per person: what they worry about, what they would fund first, what they asked the Coach, and their questions to you, each with a box to **answer**. The answer appears on that person's Advisor page.
- **Bring <person> back to the plan:** **Remind of the next goal** or **Remind of the open step**. The reminder is written from the plan, never with a money figure.
- **Invite <person>:** their sign-in link, and **Send the invite to <person>'s phone**.
- **Open <person>'s phone** — the phone preview.

#### Phone preview — `/phone/<family>/<person>`
The person's WhatsApp conversation, simulated: the reminders and invites sent to them show up here. Replying **YES** marks the open step done; anything else is answered by the Coach. With Twilio set up, the same messages also go to a real phone (see below).

### Everywhere
- **Light and dark mode:** the switch next to the sign-in and menu buttons.
- Made for a phone first (375 px wide), with large tap targets, readable contrast and reduced motion respected.

---

## Keys and settings

Keys live only in your own `.env` (or in Render's environment). `.env` is in `.gitignore`, so no key is ever in this repository, and none reaches the browser: the page only talks to this server. Never paste a key in chat, a screenshot or the video.

| In `.env` | What it switches on |
|---|---|
| nothing | The whole story, Go deeper (PDF and recorded Listen audio), Goals, Advisor, the advisor's sheet and the phone preview. The Coach says it is off. |
| `TEAM_KEY` (+ `LLM_PROXY_URL`) | The Coach, through the hackathon's Sherpas AI proxy (model `gpt-5-mini`, change with `LLM_MODEL`), and its spoken answers in an ElevenLabs voice through the same proxy. |
| `GOOGLE_API_KEY` (+ `GOOGLE_MODEL`) | The Coach on your own Google Gemini key instead; it wins over `TEAM_KEY` for text. |
| `ELEVENLABS_API_KEY` | Spoken answers on your own ElevenLabs key, and `npm run audio` to record the Listen narration. |
| `TTS_MODEL=off` | Spoken answers in the browser's own voice; `TTS_MAX_CHARS` caps how much one server sends to the voice service. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, `PUBLIC_URL`, `WHATSAPP_PEOPLE` | Real WhatsApp messages through the Twilio sandbox (see below). |
| `MCP_URL`, `MCP_TOKEN` | Not needed to run the app: it reads `cases/`. Only for refreshing case data from the Sherpas MCP. |

**Real WhatsApp (optional).** Fill the `TWILIO_*` lines, `PUBLIC_URL` (the app's public address) and `WHATSAPP_PEOPLE` (`+34600111222=michael-carter/michael`, comma separated), and point the Twilio sandbox's "when a message comes in" webhook to `PUBLIC_URL/api/whatsapp` (the signature is checked). In production WhatsApp only lets a business start a conversation with an approved template.

---

## Useful commands

| Command | What it does |
|---|---|
| `npm start` | Starts the app on http://localhost:3001 (after `npm run build`) |
| `npm run build` | Builds the web app into `web/dist` |
| `npm run live` | Starts the app and follows the branch on GitHub, rebuilding on every new commit |
| `npm run dev` | Development with hot reload: API on 3001, web on http://localhost:5173 |
| `npm run reset-db` | Deletes `server/db.sqlite`: every answer, step and message starts empty |
| `npm run seed-demo` | With the server running, puts one reminder on each family's phone preview, so none opens empty |
| `npm run stories` | Rebuilds `stories/*.json` from `cases/` (with an AI key the AI writes the texts with placeholders only; `npm run stories -- --mock` uses fixed templates) |
| `npm run audio` | Records the Listen narration in `assets/narration-cards.md` to `web/public/audio/` (needs `ELEVENLABS_API_KEY`; `-- --force` re-records all, `-- --only <family>/<person>/<card>` one) |
| `node server/coach.mjs` | Self-check of the Coach's figure guard |
| `node server/nudges.mjs` | Self-check of the reminder texts |

**Before a demo:** `npm run reset-db`, `npm start`, then `npm run seed-demo` in another terminal.

---

## Deploy your own public link

On Render: **New > Blueprint**, pick this repository. [`render.yaml`](render.yaml) deploys the `your-financial-story` branch on Node 22.20 and redeploys after every push. It does not use the team's AI proxy: the Coach answers only if you set `GOOGLE_API_KEY` in Render, and speaks in an ElevenLabs voice if `ELEVENLABS_API_KEY` is set too. Set keys as Render environment variables (or a secret file named `.env`), never in the repository. On the free plan the service sleeps when idle and the database starts empty on every deploy; `GET /api/version` says which commit is live.

---

## How it is built

| Path | What it is |
|---|---|
| `cases/` | The four families' Sherpas plans: `financial-health.json`, `investment-analysis.json`, `persona.md`, `report.pdf` |
| `scripts/build-stories.mjs` | Builds one story per adult in `stories/` from the plan; every figure is filled from the plan and any text with a stray digit is rejected |
| `stories/` | The built stories the app shows |
| `server/index.mjs` | The API and the built web app, with a SQLite database of what each person did (`server/db.sqlite`) |
| `server/coach.mjs` | The Coach: the plan as context, the family's answers as memory, decisions handed to the advisor, a guard that drops any answer with a figure not in the plan |
| `server/corrections.mjs` | Sentences of the plan's own narrative found wrong by our data audit, corrected with the plan's own figures |
| `server/llm.mjs`, `server/speech.mjs` | Which AI writes (Gemini or the Sherpas proxy) and which voice speaks (ElevenLabs or the browser) |
| `server/nudges.mjs` | Reminders, invites and WhatsApp (phone preview and Twilio) |
| `web/` | The site: React, Vite and Tailwind. The story cards are in `web/src/wrapped/`; the pages in `web/src/` |
| `assets/narration*.md`, `web/public/audio/` | The Listen narration scripts and their recordings |
| `.claude/agents/` | The AI agents we designed and checked it with: art director, copywriter, critic, fintech UX expert, data auditor and integrations engineer |

Main API routes: `GET /api/families`, `GET /api/story/:family/:person`, `POST /api/event`, `GET /api/events/:family`, `POST /api/undo`, `POST /api/coach`, `GET /api/speak/:id`, `GET /api/report/:family`, `POST /api/remind`, `POST /api/nudge`, `GET|POST /api/phone`, `POST /api/whatsapp`, `GET /api/version`.

## Known limits

- The sign-in is a demo with synthetic families: there is no real authentication, so the Coach endpoint is open. It is capped at 20 messages a minute to protect the AI credits.
- "Remind me next month" is recorded and shown to the advisor, who sends it from their sheet; nothing is sent on a timer.
- Real WhatsApp was built against the Twilio sandbox; the demo uses the phone preview.
- The figures are the plan's own. Projections are the plan's projections, in the dollars the plan states.
