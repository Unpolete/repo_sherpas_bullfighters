// Keeps the app running on your own computer, always on the latest version of this branch on GitHub.
// Run it once from the repo folder:  npm run live      (Windows, macOS and Linux; needs Node 22.5+ and git)
// Every 30 seconds it checks GitHub. When there is a new commit it pulls it, reinstalls what changed,
// rebuilds the web app and restarts the server. Open http://localhost:3001 and refresh after a change.
// Stop it with Ctrl+C. Local edits are never thrown away: if you changed files, it stops pulling and says so.
import { spawn, execSync } from "node:child_process";
import { existsSync } from "node:fs";

const EVERY = Number(process.env.LIVE_EVERY || 30) * 1000;
const PORT = process.env.PORT || "3001";
const run = (cmd) => execSync(cmd, { stdio: "inherit", shell: true });
const out = (cmd) => execSync(cmd, { encoding: "utf8", shell: true }).trim();
const time = () => new Date().toLocaleTimeString();

const branch = out("git rev-parse --abbrev-ref HEAD");
let server = null;

function build(changed = null) {
  // dependencies only when the lockfile changed (or never installed): the slow part
  if (!existsSync("web/node_modules") || !changed || changed.includes("web/package-lock.json")) run("npm --prefix web ci --no-audit --no-fund");
  run("npm run build");
}
function start() {
  if (server) server.kill();
  server = spawn(process.execPath, ["server/index.mjs"], { stdio: "inherit", env: { ...process.env, PORT } });
}
async function check() {
  try {
    out(`git fetch --quiet origin ${branch}`);
    const local = out("git rev-parse HEAD"), remote = out(`git rev-parse origin/${branch}`);
    if (local === remote) return;
    if (out("git status --porcelain --untracked-files=no")) {
      console.log(`[${time()}] New version on GitHub, but you have local changes: commit or undo them to keep updating.`);
      return;
    }
    const changed = out(`git diff --name-only ${local} ${remote}`);
    console.log(`\n[${time()}] New version: ${out(`git log --oneline -1 ${remote}`)}`);
    run(`git merge --ff-only --quiet origin/${branch}`);
    build(changed);
    start();
    console.log(`[${time()}] Updated. Refresh http://localhost:${PORT}`);
  } catch (e) {
    console.log(`[${time()}] Could not update (${e.message.split("\n")[0]}). Trying again in ${EVERY / 1000}s.`);
  }
}

console.log(`Following ${branch} on GitHub. First build...`);
build();
start();
console.log(`[${time()}] Open http://localhost:${PORT}  (Ctrl+C to stop)`);
setInterval(check, EVERY);
process.on("SIGINT", () => { server?.kill(); process.exit(0); });
