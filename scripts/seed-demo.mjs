// Puts one reminder on each family's phone preview, so the demo never opens on an empty phone.
// It goes through the app's own POST /api/nudge (kind "date"), so the text is the server's nudge logic, nothing written here.
// Run by hand with the server up: npm run seed-demo  (BASE=http://localhost:3001 by default). Never run automatically.
// Note: with Twilio set up in .env, the server also sends these as real WhatsApp messages to WHATSAPP_PEOPLE.
const BASE = process.env.BASE || "http://localhost:3001";
const families = await fetch(`${BASE}/api/families`).then((r) => r.json());
for (const f of families) {
  const p = f.people[0];
  const r = await fetch(`${BASE}/api/nudge`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ family: f.id, person: p.id, kind: "date" }) });
  const out = await r.json();
  if (!r.ok) { console.error(`${f.id}/${p.id}: ${out.error ?? r.status}`); process.exitCode = 1; continue; }
  console.log(`${f.id}/${p.id}: ${out.text}`);
}
