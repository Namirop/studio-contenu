import { TOKEN } from "./commun.mjs";
const a = process.argv[2];
const r = await fetch(`https://api.apify.com/v2/acts/${a}/builds/default`, { headers: { Authorization: `Bearer ${TOKEN}` } });
const j = await r.json();
const s = j.data?.inputSchema ? JSON.parse(j.data.inputSchema) : j.data?.actorDefinition?.input;
for (const [k, v] of Object.entries(s?.properties ?? {})) console.log(k, "|", v.type, "|", (v.enum ?? "").toString(), "|", (v.description ?? "").replace(/\s+/g, " ").slice(0, 160));
