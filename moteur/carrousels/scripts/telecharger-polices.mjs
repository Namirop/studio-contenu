// scripts/telecharger-polices.mjs
// Télécharge les polices dans studio/polices/ (une fois). Sources aux licences libres :
// Bricolage Grotesque et Geist Mono (SIL OFL, dépôt google/fonts), Satoshi (Fontshare).
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { POLICES } from "../../lib/chemins.mjs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dossier = POLICES;
await mkdir(dossier, { recursive: true });

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

async function ecrire(nom, url, headers = {}) {
  const cible = join(dossier, nom);
  if (existsSync(cible)) {
    console.log(`= déjà là : ${nom}`);
    return;
  }
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  await writeFile(cible, buf);
  console.log(`+ ${nom} (${(buf.length / 1024).toFixed(0)} Ko)`);
}

// 1) Bricolage Grotesque et Geist Mono : TTF variables (un fichier, toutes les graisses).
async function depuisGoogle(dir, cibleLocale) {
  const api = `https://api.github.com/repos/google/fonts/contents/ofl/${dir}`;
  const r = await fetch(api, { headers: { "User-Agent": UA, Accept: "application/vnd.github+json" } });
  if (!r.ok) throw new Error(`${api} → HTTP ${r.status}`);
  const fichiers = await r.json();
  // Le .ttf variable (nom entre crochets), sinon le premier .ttf. Jamais l'italique : elle vient en tête de
  // liste et l'app ne l'utilise pas.
  const droits = fichiers.filter((f) => f.name.endsWith(".ttf") && !/italic/i.test(f.name));
  const ttf = droits.find((f) => f.name.includes("[")) || droits[0];
  if (!ttf) throw new Error(`aucun .ttf dans ${dir}`);
  await ecrire(cibleLocale, ttf.download_url, { "User-Agent": UA });
}

await depuisGoogle("bricolagegrotesque", "BricolageGrotesque.ttf");
await depuisGoogle("geistmono", "GeistMono.ttf");

// 2) Satoshi : woff2 par graisse, via le CSS de Fontshare.
const css = await (
  await fetch("https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700,900", { headers: { "User-Agent": UA } })
).text();
const blocs = [...css.matchAll(/url\(['"]?(\/\/[^'")]+\.woff2)['"]?\)[\s\S]*?font-weight:\s*(\d+)/g)];
if (blocs.length === 0) throw new Error("aucun woff2 Satoshi trouvé dans le CSS Fontshare");
for (const [, url, poids] of blocs) {
  const complet = url.startsWith("//") ? `https:${url}` : url;
  await ecrire(`Satoshi-${poids}.woff2`, complet, { "User-Agent": UA });
}

console.log("Polices prêtes dans", dossier);
