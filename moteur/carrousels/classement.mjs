// lib/classement.mjs
// Classement des candidates d'une slide par Claude Haiku (vision), sur les critères de la DA
// Kairn : lien avec le TEXTE de cette slide, lumière chaude de fin de journée, aspect photo de
// téléphone réelle (pas corporate), et une zone calme où poser le texte. Le gabarit science a ses
// propres critères (photo en encart sur page claire ; couverture = illustration du cerveau).

import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { extraireJson, texteSlide } from "./util.mjs";
import { coutClaude } from "./budget.mjs";
import { USER_AGENT } from "./commons.mjs";
import { appelCli, cliDisponible } from "../lib/claude-cli.mjs";

const SYSTEME = `Tu classes des photos candidates pour une slide d'un carrousel Kairn (contenu FR sobre, fond photo sombre + texte).
Critères, par ordre d'importance :
1. LIEN AVEC LE TEXTE DE CETTE SLIDE (pas le thème général) : la photo doit illustrer ce que dit précisément la slide.
2. LUMIÈRE chaude, fin d'après-midi ou soirée avec une lampe allumée. Ni pièce noire, ni photo surexposée.
3. Aspect PHOTO DE TÉLÉPHONE réelle, prise sur le vif — surtout pas une image corporate, stock posée ou studio.
4. Une ZONE CALME (peu chargée) où le texte pourra se poser sans gêner le sujet.
Si aucune candidate ne colle vraiment au texte, préfère un gros plan sur l'OBJET dont parle la slide à un joli décor hors sujet.
Une photo personnelle (source « perso ») qui correspond au texte est à préférer quand elle est pertinente.
Réponds UNIQUEMENT en JSON : {"classement":[{"id":"...","note":<0-10>,"raison":"<courte>"}]} du meilleur au moins bon, toutes les candidates classées.`;

const SYSTEME_SCIENCE = `Tu classes des images candidates pour une slide d'un carrousel Kairn de type « science » : page claire éditoriale, l'image est posée EN ENCART (elle n'est pas un fond, aucun texte ne passe dessus).
Critères, par ordre d'importance :
1. LIEN AVEC LE TEXTE DE CETTE SLIDE (pas le thème général) : l'image montre ce que dit précisément la slide.
2. Pour la COUVERTURE : une illustration du cerveau (gravure ou planche anatomique ancienne, ou coupe d'IRM), cerveau entier et bien lisible, sans lettres de légende envahissantes ni texte, sans pathologie. Préfère une planche ancienne à une image médicale.
3. Pour les autres slides : une PHOTO RÉELLE prise sur le vif (aspect photo de téléphone), lumière naturelle, sujet net et lisible même en encart. Jamais d'image corporate, stock posée, rendu 3D ou image générée par IA.
4. Image propre : pas de filigrane, pas de texte incrusté, pas de cadre.
Si aucune candidate ne colle vraiment au texte, préfère un gros plan sur l'OBJET dont parle la slide à un joli décor hors sujet.
Réponds UNIQUEMENT en JSON : {"classement":[{"id":"...","note":<0-10>,"raison":"<courte>"}]} du meilleur au moins bon, toutes les candidates classées.`;

async function blocImage(candidate) {
  // Wikimedia Commons : on télécharge l'aperçu nous-mêmes (User-Agent exigé par Wikimedia).
  if (candidate.source === "commons") {
    const r = await fetch(candidate.apercu, { headers: { "User-Agent": USER_AGENT } });
    if (!r.ok) throw new Error(`aperçu Commons : HTTP ${r.status}`);
    const type = (r.headers.get("content-type") || "image/jpeg").split(";")[0];
    const media = ["image/png", "image/gif", "image/webp"].includes(type) ? type : "image/jpeg";
    return { type: "image", source: { type: "base64", media_type: media, data: Buffer.from(await r.arrayBuffer()).toString("base64") } };
  }
  // Fichier local (photo perso) → base64 ; sinon URL (Anthropic récupère l'image).
  if (candidate.apercu && existsSync(candidate.apercu)) {
    const ext = candidate.apercu.toLowerCase().endsWith(".png") ? "png" : "jpeg";
    return {
      type: "image",
      source: { type: "base64", media_type: `image/${ext}`, data: readFileSync(candidate.apercu).toString("base64") },
    };
  }
  return { type: "image", source: { type: "url", url: candidate.apercu } };
}

const SCHEMA_CLASSEMENT = {
  type: "object",
  properties: { classement: { type: "array", items: { type: "object", properties: { id: { type: "string" }, note: { type: "number" }, raison: { type: "string" } }, required: ["id", "note", "raison"] } } },
  required: ["classement"],
};

/**
 * En-tête de la consigne d'une slide : son texte, le brief visuel, et les photos à écarter pour la cible
 * (`images_a_eviter` de compte.yaml). Sans liste, l'en-tête est inchangé.
 */
export function enTete(slide, consigne, eviter = []) {
  const lignes = [`TEXTE DE LA SLIDE : « ${texteSlide(slide)} »`];
  if (consigne) lignes.push(`CONSIGNE VISUELLE : ${consigne}`);
  if (eviter.length) {
    lignes.push(`IMAGES À ÉCARTER pour ce public : ${eviter.join(" ; ")}. Une candidate qui montre l'une d'elles, ou qui pourrait être prise pour l'une d'elles, prend la note 0 et va en fin de classement, même si elle colle au texte.`);
  }
  return lignes.join("\n");
}

/** Aperçu d'une candidate écrit sur disque (pour l'outil Read de claude -p) ; rend le nom du fichier. */
async function apercuSurDisque(candidate, dossier, n) {
  const local = candidate.apercu && existsSync(candidate.apercu);
  const ext = (local ? extname(candidate.apercu) : "").toLowerCase() || ".jpg";
  const nom = `${String(n).padStart(2, "0")}${ext === ".png" ? ".png" : ".jpg"}`;
  if (local) { copyFileSync(candidate.apercu, join(dossier, nom)); return nom; }
  const r = await fetch(candidate.apercu, { headers: candidate.source === "commons" ? { "User-Agent": USER_AGENT } : {} });
  if (!r.ok) throw new Error(`aperçu : HTTP ${r.status}`);
  writeFileSync(join(dossier, nom), Buffer.from(await r.arrayBuffer()));
  return nom;
}

/** Classement par claude -p (abonnement) : les aperçus sont posés dans un dossier temporaire et lus par Read. */
async function classerParCli(slide, candidates, consigne, { config, gabarit, eviter, appel = appelCli }) {
  const dossier = mkdtempSync(join(tmpdir(), "classement-"));
  try {
    const lignes = [];
    for (const [i, c] of candidates.entries()) {
      let nom;
      try { nom = await apercuSurDisque(c, dossier, i + 1); } catch (e) { console.warn(`  ! ${c.id} écartée : ${e.message}`); continue; }
      const infos = [c.perso ? "photo perso" : "", c.source === "commons" ? `Wikimedia Commons, ${c.licence} : ${c.alt.slice(0, 160)}` : ""].filter(Boolean).join(" ; ");
      lignes.push(`Candidate ${i + 1} — id=${c.id} — fichier ${nom}${infos ? ` (${infos})` : ""}`);
    }
    const consigneCli = `${enTete(slide, consigne, eviter)}\n\nOuvre chaque fichier avec l'outil Read, dans le dossier courant, puis classe toutes les candidates.\n${lignes.join("\n")}`;
    const r = await appel({ systeme: gabarit === "science" ? SYSTEME_SCIENCE : SYSTEME, consigne: consigneCli, modele: config.modeles.classement, schema: SCHEMA_CLASSEMENT, outils: ["Read"], cwd: dossier });
    return r.resultat.classement ?? [];
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Remet les candidates dans l'ordre du classement ; celles que le modèle n'a pas citées vont à la fin. */
export function ordonner(candidates, classement) {
  const notes = new Map();
  for (const e of classement) if (e?.id) notes.set(e.id, { note: e.note ?? 0, raison: e.raison || "" });
  const parId = new Map(candidates.map((c) => [c.id, c]));
  const ordre = [];
  for (const e of classement) if (parId.has(e.id) && !ordre.includes(parId.get(e.id))) ordre.push(parId.get(e.id));
  for (const c of candidates) if (!ordre.includes(c)) ordre.push(c);
  return { ordre, notes };
}

/**
 * Classe les candidates d'une slide. Rend { ordre: candidates triées, notes: Map<id,{note,raison}> }.
 * `consigne` = brief visuel de la slide (facultatif) ; `eviter` = images_a_eviter de la cible du carrousel. claude -p sur l'abonnement si config.moteur.classement = cli,
 * l'API en secours ; `appelCli` remplace la CLI dans les tests.
 */
export async function classerCandidates(slide, candidates, consigne, { client, config, prix, budget, gabarit = "memo", eviter = [], appelCli: appel }) {
  if (candidates.length === 0) return { ordre: [], notes: new Map() };
  if (candidates.length === 1) return { ordre: candidates, notes: new Map([[candidates[0].id, { note: 5, raison: "seule candidate" }]]) };

  if (config.moteur.classement === "cli" && (appel || cliDisponible())) {
    try {
      return ordonner(candidates, await classerParCli(slide, candidates, consigne, { config, gabarit, eviter, ...(appel ? { appel } : {}) }));
    } catch (e) {
      if (config.moteur.secours !== "api" || !client) throw new Error(`classement : claude -p en échec, pas de secours par l'API (${e.message})`);
      console.warn(`  ! classement : claude -p en échec (${e.message.slice(0, 160)}), secours par l'API.`);
    }
  }
  if (!client) throw new Error("classement : ni claude -p ni clé API disponible");
  budget.verifier(config.couts.estimationsUsd.classementParSlide, `classement d'une slide (${candidates.length} images)`);

  const contenu = [
    { type: "text", text: `${enTete(slide, consigne, eviter)}\n\nVoici les ${candidates.length} candidates :` },
  ];
  for (const [i, c] of candidates.entries()) {
    let bloc;
    try { bloc = await blocImage(c); } catch (e) { console.warn(`  ! ${c.id} écartée : ${e.message}`); continue; }
    const infos = [c.perso ? "photo perso" : "", c.source === "commons" ? `Wikimedia Commons, ${c.licence} : ${c.alt.slice(0, 160)}` : ""].filter(Boolean).join(" ; ");
    contenu.push({ type: "text", text: `Candidate ${i + 1} — id=${c.id}${infos ? ` (${infos})` : ""}` });
    contenu.push(bloc);
  }

  const rep = await client.messages.create({
    model: config.modeles.classement,
    max_tokens: config.classement.maxTokens,
    system: gabarit === "science" ? SYSTEME_SCIENCE : SYSTEME,
    messages: [{ role: "user", content: contenu }],
  });
  budget.ajouter(coutClaude(rep.usage, config.modeles.classement, prix));

  const texte = rep.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const parse = extraireJson(texte);
  const classement = Array.isArray(parse) ? parse : parse.classement || [];

  return ordonner(candidates, classement);
}
