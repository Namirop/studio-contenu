// Étape A de la fiche de montage : casting de la voix de la pie.
// Porté de voix-off-bd/tools/voices (search.mjs + test.mjs + html.mjs) : recherche gratuite dans la
// bibliothèque partagée, draft par registre, extrait payant identique pour chaque voix, page d'écoute.
//
//   node projets/images-ia/production/casting.mjs               → présélection (gratuite) + plan, rien de payant
//   node projets/images-ia/production/casting.mjs --yes         → génère les extraits manquants
//   node projets/images-ia/production/casting.mjs --rechercher  → refait la présélection
//
// Déjà généré (même texte, voix, modèle, réglages) = jamais regénéré.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { api, chargerCle, debit, solde, synthese } from "./lib/elevenlabs.mjs";
import { pageCasting } from "./lib/page-casting.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const VEILLE = resolve(ICI, "..", "..", "..");
const DOSSIER = join(ICI, "casting");
const CANDIDATS = join(DOSSIER, "candidats.json");
const PAGE = join(DOSSIER, "voix.html");

const args = new Set(process.argv.slice(2));
const config = JSON.parse(readFileSync(join(ICI, "config-pie.json"), "utf8")).casting;
const cle = chargerCle(VEILLE);
mkdirSync(join(DOSSIER, "extraits"), { recursive: true });

const lireJson = (f, defaut) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : defaut);
const ecrireJson = (f, d) => writeFileSync(f, JSON.stringify(d, null, 2) + "\n");

// --- 1. Présélection (gratuite : seuls les extraits de présentation sont écoutés) ---

// Français de France uniquement (même filtre que voix-off-bd)
const ETRANGER = /quebec|québec|canad|belg|swiss|suisse|afri|maghreb|arab|caribb|antill|haiti|senegal|ivoir|congo|cameroun|morocc|maroc|alger|tunis|guyan/i;
const francaise = (v) =>
  v.language === "fr" &&
  (!v.locale || /^fr(-FR)?$/i.test(v.locale)) &&
  !ETRANGER.test([v.accent, v.locale, v.description, v.name].filter(Boolean).join(" "));

const texteDe = (v) => [v.name, v.description, v.descriptive, v.use_case].filter(Boolean).join(" ").toLowerCase();
const score = (v, reg) => {
  const t = texteDe(v);
  let s = 0;
  const titre = v.name.toLowerCase(); // le titre est ce que l'auteur revendique d'abord : compte double
  for (const m of reg.mots) if (t.includes(m.toLowerCase())) s += titre.includes(m.toLowerCase()) ? 6 : 3;
  if (["narrative_story", "characters_animation", "social_media", "entertainment_tv"].includes(v.use_case)) s += 1;
  s += { professional: 2, high_quality: 1 }[v.category] ?? 0;
  return s + Math.log10((v.cloned_by_count ?? 0) + 1); // popularité, à la marge
};

async function preselection() {
  const vivier = new Map();
  const chercher = async (params) => {
    const qs = new URLSearchParams({ page_size: "100", language: "fr", sort: "cloned_by_count", ...params });
    const { voices } = await api(cle, `/v1/shared-voices?${qs}`);
    for (const v of voices) if (!vivier.has(v.voice_id)) vivier.set(v.voice_id, v);
  };
  for (const genre of new Set(config.registres.map((r) => r.genre))) {
    await chercher({ gender: genre });
    for (const r of config.registres.filter((x) => x.genre === genre)) {
      for (const m of r.mots) await chercher({ gender: genre, search: m });
    }
  }
  const exclues = new Set(config.exclues.ids);
  const eligibles = [...vivier.values()].filter(
    (v) => francaise(v) && v.free_users_allowed !== false && !exclues.has(v.voice_id),
  );
  console.log(`Vivier : ${vivier.size} voix, dont ${eligibles.length} françaises utilisables`);

  // Draft : chaque registre prend à tour de rôle sa meilleure voix restante (sinon le premier
  // registre rafle tout). Un même nom n'apparaît qu'une fois (les comédiens publient plusieurs voix).
  const prises = new Set();
  const nomsPris = new Set();
  const nomCourt = (v) => v.name.split(/\s+[-–—]\s+/)[0].trim().toLowerCase();
  const restants = config.registres.map((r) => ({ ...r, reste: r.places }));
  const choisies = [];
  for (let tour = 0; restants.some((r) => r.reste > 0); tour++) {
    for (const r of restants.filter((x) => x.reste > 0)) {
      const v = eligibles
        .filter((x) => x.gender === r.genre && !prises.has(x.voice_id) && !nomsPris.has(nomCourt(x)))
        .sort((a, b) => score(b, r) - score(a, r))[0];
      r.reste--;
      if (!v) continue;
      prises.add(v.voice_id);
      nomsPris.add(nomCourt(v));
      choisies.push({
        voiceId: v.voice_id,
        publicOwnerId: v.public_owner_id,
        nom: v.name.trim(),
        genre: r.genre,
        registre: r.nom,
        age: v.age,
        accent: v.accent,
        locale: v.locale,
        usage: v.use_case,
        style: v.descriptive,
        description: (v.description ?? "").replace(/\s+/g, " ").trim(),
        apercu: v.preview_url,
        clonages: v.cloned_by_count,
        categorie: v.category,
        score: Math.round(score(v, r) * 10) / 10,
      });
    }
  }
  const ordre = (c) => (c.genre === "female" ? 0 : 1);
  choisies.sort((a, b) => ordre(a) - ordre(b));
  return { genereLe: new Date().toISOString(), candidats: choisies };
}

let donnees = lireJson(CANDIDATS, null);
if (!donnees || args.has("--rechercher")) {
  const anciens = new Map((donnees?.candidats ?? []).map((c) => [c.voiceId, c]));
  donnees = await preselection();
  for (const c of donnees.candidats) if (anciens.get(c.voiceId)?.extrait) c.extrait = anciens.get(c.voiceId).extrait;
  ecrireJson(CANDIDATS, donnees);
}

// --- 2. Extraits (payants) ---

const empreinte = (c) =>
  createHash("sha1")
    .update(JSON.stringify([config.extrait, c.voiceId, config.modele, config.reglages]))
    .digest("hex")
    .slice(0, 10);
const fichierDe = (c) => `extraits/${c.voiceId}-${empreinte(c)}.mp3`;
const aFaire = donnees.candidats.filter((c) => c.extrait?.fichier !== fichierDe(c) || !existsSync(join(DOSSIER, fichierDe(c))));
const caracteres = aFaire.length * Array.from(config.extrait).length;
const avant = await solde(cle);

console.log("\nCandidats :");
for (const c of donnees.candidats) {
  console.log(`  ${aFaire.includes(c) ? "→ à générer" : "✓ déjà là "}  ${c.genre === "female" ? "F" : "M"}  ${c.registre.padEnd(22)} ${c.nom.slice(0, 50)}`);
}
console.log(`\nModèle ${config.modele} · ${Array.from(config.extrait).length} caractères par extrait`);
console.log(`Caractères à générer : ${caracteres} (plafond ${config.plafondCaracteres})`);
console.log(`Solde : ${avant.restants} / ${avant.limite} (offre ${avant.offre}, remise à zéro le ${avant.remise.toLocaleDateString("fr-FR")})`);

let lancer = aFaire.length > 0;
if (!lancer) console.log("Rien à générer.");
else if (caracteres > config.plafondCaracteres) {
  console.error("Refusé : plafond de caractères dépassé (config-pie.json, casting.plafondCaracteres).");
  process.exitCode = 1;
  lancer = false;
} else if (caracteres > avant.restants) {
  console.error("Refusé : solde insuffisant.");
  process.exitCode = 1;
  lancer = false;
} else if (!args.has("--yes")) {
  console.log("Relancer avec --yes pour générer.");
  lancer = false;
}

if (lancer) {
  for (const c of aFaire) {
    try {
      const r = await synthese(cle, { voix: c, texte: config.extrait, modele: config.modele, reglages: config.reglages });
      const fichier = fichierDe(c);
      writeFileSync(join(DOSSIER, fichier), Buffer.from(r.audio_base64, "base64"));
      ecrireJson(join(DOSSIER, fichier.replace(/\.mp3$/, ".json")), r.alignment);
      c.extrait = { fichier, modele: config.modele, reglages: config.reglages, ...debit(config.extrait, r.alignment) };
      ecrireJson(CANDIDATS, donnees);
      console.log(`  ✓ ${c.nom.slice(0, 40).padEnd(40)} ${c.extrait.duree} s · ${c.extrait.motsParSeconde} mots/s`);
    } catch (e) {
      console.log(`  ! ${c.nom} : ${e.message}`);
      process.exitCode = 1;
    }
  }
}

const apres = lancer ? await solde(cle) : avant;
donnees.cout = {
  caracteresConsommes: (donnees.cout?.caracteresConsommes ?? 0) + (apres.utilises - avant.utilises),
  restants: apres.restants,
  limite: apres.limite,
  remise: apres.remise.toISOString(),
};
ecrireJson(CANDIDATS, donnees);
writeFileSync(PAGE, pageCasting(donnees, config));
if (lancer) console.log(`\nConsommé : ${apres.utilises - avant.utilises} caractères · solde ${apres.restants} / ${apres.limite}`);
console.log(`→ ${PAGE}`);
