#!/usr/bin/env node
// moteur/stats/lire-captures.mjs — lecture des captures de TikTok Studio (PLAN-2026-12 §5.4, tâche 1.9).
//
//   node stats/lire-captures.mjs [--a-blanc] [--creer] [--compte kairn]
//
// donnees/captures/<compte>/a-lire/ : les fichiers posés directement forment UN post ; chaque sous-dossier en forme un
// autre. Chaque image est lue par claude -p (abonnement) avec un schéma imposé : type d'écran, date de publication,
// titre de couverture, valeurs affichées. Les courbes ne sont jamais lues point par point : seule la valeur écrite
// sous le curseur l'est. Tout champ est facultatif : une capture partielle donne ce qu'elle contient.
// Rapprochement avec le registre par date et heure de publication (5 minutes près), puis par le titre de couverture.
// Sans post au registre : la commande propose de le créer (--creer l'écrit). Sans correspondance unique, ou si un
// contrôle échoue : les images vont dans a-verifier/, rien n'est écrit. Sinon un relevé « capture » est écrit et les
// images vont dans lues/<AAAA-MM>/.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { RACINE_STUDIO, cheminsCompte } from "../lib/chemins.mjs";
import { appelCli } from "../lib/claude-cli.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { ajouterPosts, ajouterReleves, idDepuisUrl, lireRegistre, lireReleves, prochainId } from "./registre.mjs";
import { isoParis, versIso } from "./posts.mjs";

const MODELE = "opus";
const ECRANS = ["metriques", "retention", "trafic", "spectateurs", "age", "engagement", "autre"];
const n = { type: ["number", "null"] };
const s = { type: ["string", "null"] };
const liste = (cle) => ({ type: ["array", "null"], items: { type: "object", properties: { [cle]: { type: "string" }, pct: { type: "number" } }, required: [cle, "pct"] } });
const curseur = { type: ["object", "null"], properties: { photo: { type: "number" }, pct: { type: "number" } }, required: ["photo", "pct"] };

export const SCHEMA = {
  type: "object",
  properties: {
    ecran: { type: "string", enum: ECRANS },
    publie_le: s, publie_le_iso: s, maj_le: s, maj_le_iso: s, titre_couverture: s,
    valeurs: {
      type: "object",
      properties: {
        vues: n, likes: n, commentaires: n, partages: n, enregistrements: n,
        photos_vues: n, photos_total: n, temps_total: s, nouveaux_abonnes: n,
        retention_curseur: curseur, likes_curseur: curseur,
        sources: liste("nom"), recherches: liste("terme"),
        spectateurs: n, nouveaux_pct: n, recurrents_pct: n, non_abonnes_pct: n, abonnes_pct: n,
        genre: liste("nom"), age: liste("tranche"), pays: liste("nom"),
      },
    },
  },
  required: ["ecran", "valeurs"],
};

const CONSIGNE = (fichier) => `Lis la capture d'écran ${fichier} (outil Read, dossier courant) : un écran « Post analysis » de TikTok Studio.
Recopie UNIQUEMENT les valeurs écrites à l'écran ; mets null tout ce qui n'est pas visible. N'estime jamais une valeur depuis une courbe ou une barre.
- ecran : metriques (Key metrics), retention (Retention rate), trafic (Traffic sources, Search queries), spectateurs (Viewers : total, types, genre), age (Age, Locations), engagement (Likes, mots des commentaires), autre.
- publie_le : la ligne « Posted on … » telle qu'affichée ; publie_le_iso : la même en AAAA-MM-JJTHH:MM (heure affichée, 24 h ; interface anglaise = mois en toutes lettres).
- maj_le : « Updated on … » tel qu'affiché ; maj_le_iso : AAAA-MM-JJ (interface anglaise : la date courte est mois/jour/année).
- titre_couverture : le texte de la couverture du post s'il est lisible (première image de la rangée de vignettes ou aperçu de la photo 1), sinon null.
- valeurs.vues, likes, commentaires, partages, enregistrements : la rangée d'icônes sous la date (lecture, cœur, bulle, flèche, signet) ou les cases « Post views ».
- photos_vues / photos_total : « Photos viewed 2.4 / 7 » → 2.4 et 7. temps_total : « Total play time » tel qu'affiché. nouveaux_abonnes : « New followers ».
- retention_curseur : la valeur écrite sous le curseur du graphique de rétention, « 2(66%) » → photo 2, pct 66 ; une valeur de ce type visible en haut de l'écran (reste d'un graphique de rétention) compte aussi. likes_curseur : idem sous le graphique des likes. Jamais d'autre point de courbe.
- sources : Traffic sources, chaque ligne (nom tel qu'affiché, pct). recherches : Search queries (terme, pct).
- spectateurs : Total viewers ; nouveaux_pct / recurrents_pct : New / Returning viewers ; non_abonnes_pct / abonnes_pct : Non-followers / Followers.
- genre : Gender (Male, Female, Other tels qu'affichés) ; age : tranches telles qu'affichées ; pays : Locations.`;

/** Lit une image : copie dans un dossier temporaire, claude -p avec l'outil Read et le schéma. */
export async function lireImage(chemin, { appel = appelCli } = {}) {
  const d = mkdtempSync(join(tmpdir(), "capture-"));
  try {
    const nom = `capture${chemin.toLowerCase().endsWith(".png") ? ".png" : ".jpg"}`;
    copyFileSync(chemin, join(d, nom));
    const r = await appel({ consigne: CONSIGNE(nom), modele: MODELE, schema: SCHEMA, outils: ["Read"], cwd: d, delaiMs: 300_000 });
    return { fichier: basename(chemin), ...r.resultat };
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

/** « 2h:06m:59s », « 6m:12s », « 45s » → secondes. */
export function secondes(t) {
  if (!t) return null;
  const m = String(t).replace(/\s/g, "").match(/^(?:(\d+)h:?)?(?:(\d+)m(?:in)?:?)?(?:(\d+)s)?$/i);
  return m && (m[1] || m[2] || m[3]) ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : null;
}

const parNom = (l, cle = "nom") => (l?.length ? Object.fromEntries(l.map((x) => [x[cle].trim(), x.pct])) : null);
const normal = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Fusionne les lectures d'un même post. Une valeur lue deux fois différemment est une incohérence. */
export function fusionner(lectures) {
  const ecarts = [];
  const pris = {};
  // Une liste coupée par le bord de l'écran (ex. seule la ligne « For You ») se fond dans la liste complète si les
  // lignes communes concordent ; deux valeurs différentes pour une même ligne sont une incohérence.
  const prendre = (cle, v) => {
    if (v == null) return;
    const a = pris[cle];
    if (a == null) { pris[cle] = v; return; }
    if (typeof a === "object" && typeof v === "object") {
      const conflits = Object.keys(v).filter((k) => k in a && a[k] !== v[k]);
      if (conflits.length) ecarts.push(`${cle} : ${conflits.map((k) => `${k} ${a[k]} et ${v[k]}`).join(", ")}`);
      else pris[cle] = { ...a, ...v };
      return;
    }
    if (a !== v) ecarts.push(`${cle} : ${JSON.stringify(a)} et ${JSON.stringify(v)}`);
  };
  const retention = {};
  const likes = {};
  for (const l of lectures) {
    prendre("publie_le_iso", l.publie_le_iso); prendre("maj_le_iso", l.maj_le_iso); prendre("titre", l.titre_couverture);
    const v = l.valeurs ?? {};
    for (const k of ["vues", "likes", "commentaires", "partages", "enregistrements", "photos_vues", "photos_total", "nouveaux_abonnes", "spectateurs", "nouveaux_pct", "recurrents_pct", "non_abonnes_pct", "abonnes_pct"]) prendre(k, v[k]);
    prendre("temps_total_s", secondes(v.temps_total));
    for (const [k, cle] of [["sources", "nom"], ["recherches", "terme"], ["genre", "nom"], ["age", "tranche"], ["pays", "nom"]]) prendre(k, parNom(v[k], cle));
    if (v.retention_curseur) retention[String(v.retention_curseur.photo)] = v.retention_curseur.pct;
    if (v.likes_curseur) likes[String(v.likes_curseur.photo)] = v.likes_curseur.pct;
  }
  return { valeurs: { ...pris, retention: Object.keys(retention).length ? retention : null, likes_par_photo: Object.keys(likes).length ? likes : null }, ecarts };
}

/** Post du registre qui correspond : même heure de publication à 5 minutes près, sinon même titre de couverture. */
export function rapprocher(v, posts) {
  if (v.publie_le_iso) {
    const t = Date.parse(versIso(v.publie_le_iso));
    const p = posts.filter((x) => x.publie_le && Math.abs(Date.parse(x.publie_le) - t) <= 5 * 60_000);
    if (p.length === 1) return { post: p[0], par: "date" };
    if (p.length > 1) return { post: null, par: "date ambiguë" };
  }
  if (v.titre) {
    const p = posts.filter((x) => normal(x.hook.texte) === normal(v.titre) || normal(x.hook.texte).startsWith(normal(v.titre)) || normal(v.titre).startsWith(normal(x.hook.texte)));
    if (p.length === 1) return { post: p[0], par: "titre" };
  }
  return { post: null, par: null };
}

/** Relevé « capture » au format du registre. `le` : la date « mis à jour le », fin de journée à Paris. */
export function releveDepuisCaptures(post, v) {
  const le = v.maj_le_iso ? versIso(`${v.maj_le_iso}T23:59`) : isoParis();
  const passage = v.retention?.["2"] != null ? [v.retention["2"]] : null;
  const vues = v.vues ?? null;
  const audience = { spectateurs: v.spectateurs ?? null, nouveaux: v.nouveaux_pct ?? null, recurrents: v.recurrents_pct ?? null,
    non_abonnes: v.non_abonnes_pct ?? null, abonnes: v.abonnes_pct ?? null, genre: v.genre ?? null, age: v.age ?? null, pays: v.pays ?? null };
  return {
    post: post.id, le, age_h: Math.round((Date.parse(le) - Date.parse(post.publie_le)) / 36e5), origine: "capture",
    vues, likes: v.likes ?? null, commentaires: v.commentaires ?? null, partages: v.partages ?? null, enregistrements: v.enregistrements ?? null,
    prive: {
      passage_slide: passage, temps_moyen_s: v.temps_total_s != null && vues ? Math.round((v.temps_total_s / vues) * 10) / 10 : null,
      sources: v.sources ?? null, temps_total_s: v.temps_total_s ?? null, photos_vues: v.photos_vues ?? null, nouveaux_abonnes: v.nouveaux_abonnes ?? null,
      retention: v.retention, likes_par_photo: v.likes_par_photo, recherches: v.recherches ?? null,
    },
    audience: Object.values(audience).some((x) => x != null) ? audience : null,
  };
}

/** Dossier de sortie dont la couverture porte ce titre : { sortie, slides, position du produit } ou null. */
export function sortieParTitre(compte, langue, titre) {
  const d = join(cheminsCompte(compte).sorties, langue);
  if (!titre || !existsSync(d)) return null;
  for (const dossier of readdirSync(d)) {
    const f = join(d, dossier, "slides.json");
    if (!existsSync(f)) continue;
    const c = JSON.parse(readFileSync(f, "utf8"));
    if (normal([].concat(c.slides?.[0]?.titre ?? "").join(" ").replace(/\*/g, "")) !== normal(titre)) continue;
    const k = c.slides.findIndex((x) => ["kairn", "produit"].includes(x.type));
    return { sortie: `${langue}/${dossier}`, slides: c.slides.length, position: k >= 0 ? k + 1 : c.slides.length };
  }
  return null;
}

/** Post proposé pour des captures sans post au registre (étiquettes par défaut : etudiants, 4-erreurs si « 4 … »). */
export function postPropose(compte, v, existants, collecte = []) {
  const langue = /[éèàùç]|\b(les|des|que|tu|ton|ta)\b/i.test(v.titre ?? "") ? "fr" : "en";
  const canal = `tiktok-${langue}`;
  const publie = versIso(v.publie_le_iso);
  const item = collecte.find((i) => Math.abs(i.createTime * 1000 - Date.parse(publie)) <= 5 * 60_000);
  const url = item?.webVideoUrl ?? null;
  const sortie = sortieParTitre(compte, langue, v.titre);
  return {
    id: prochainId(compte, canal, publie.slice(0, 10), existants), canal, plateforme: "tiktok", langue, statut: url ? "publie" : "prevu",
    prevu_le: url ? null : publie, publie_le: url ? publie : null, url, id_plateforme: url ? idDepuisUrl(url) : null, format: "carrousel",
    cadre: /^4 /.test(v.titre ?? "") ? "4-erreurs" : "mecanisme", cible: "etudiants",
    hook: { famille: /^4 /.test(v.titre ?? "") ? "contradiction" : "question", fin: null, texte: v.titre ?? "(titre illisible)" },
    angle: null, sujet: v.titre ?? "", slides: sortie?.slides ?? v.photos_total ?? null, produit: { position: sortie?.position ?? null }, variantes: [], cycle: null, bloc: null, sortie: sortie?.sortie ?? null, script: null,
  };
}

function lots(dossier) {
  if (!existsSync(dossier)) return [];
  const entrees = readdirSync(dossier).map((f) => join(dossier, f));
  const images = (d) => readdirSync(d).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((f) => join(d, f));
  const racine = images(dossier);
  return [...(racine.length ? [{ nom: "a-lire", images: racine }] : []), ...entrees.filter((e) => statSync(e).isDirectory()).map((d) => ({ nom: basename(d), images: images(d) })).filter((l) => l.images.length)];
}

function deplacer(images, vers) {
  mkdirSync(vers, { recursive: true });
  for (const f of images) renameSync(f, join(vers, basename(f)));
}

async function main() {
  const args = process.argv.slice(2);
  const compte = args.includes("--compte") ? args[args.indexOf("--compte") + 1] : "kairn";
  const aBlanc = args.includes("--a-blanc");
  lireCompte(compte);
  const base = join(RACINE_STUDIO, "donnees", "captures", compte);
  for (const lot of lots(join(base, "a-lire"))) {
    console.log(`Lot « ${lot.nom} » : ${lot.images.length} capture(s), lecture par claude -p (abonnement)…`);
    const lectures = [];
    for (const f of lot.images) {
      const l = await lireImage(f);
      console.log(`  ${l.fichier} : écran ${l.ecran}`);
      lectures.push(l);
    }
    const { valeurs: v, ecarts } = fusionner(lectures);
    const posts = lireRegistre(compte);
    let { post, par } = rapprocher(v, posts);
    let nouveau = null;
    if (!post && v.publie_le_iso && !ecarts.length) {
      const brut = join(RACINE_STUDIO, "donnees", "brut", "nos-posts");
      const collecte = existsSync(brut) ? readdirSync(brut).filter((f) => f.includes("-profil-")).flatMap((f) => JSON.parse(readFileSync(join(brut, f), "utf8"))) : [];
      nouveau = postPropose(compte, v, posts, collecte);
      console.log(`  Aucun post au registre pour ces captures. Post proposé${args.includes("--creer") ? "" : " (--creer pour l'écrire)"} :\n${JSON.stringify(nouveau, null, 1)}`);
      if (args.includes("--creer") && !aBlanc) { ajouterPosts(compte, [nouveau]); post = nouveau; par = "créé"; }
    }
    if (!post && nouveau) {
      console.log(`  Relevé qui serait écrit une fois le post créé :\n${JSON.stringify(releveDepuisCaptures(nouveau, v), null, 1)}`);
      continue; // images laissées dans a-lire/ en attendant l'accord
    }
    if (!post) {
      console.log(`  ${ecarts.length ? `Lectures incohérentes : ${ecarts.join(" ; ")}.` : "Pas de correspondance unique au registre."} Rien n'est écrit.`);
      console.log(`  Valeurs lues : ${JSON.stringify(v)}`);
      if (!aBlanc && !nouveau) deplacer(lot.images, join(base, "a-verifier", lot.nom));
      continue;
    }
    const releve = releveDepuisCaptures(post, v);
    const derniers = lireReleves(compte).filter((r) => r.post === post.id);
    try {
      ajouterReleves(compte, [releve], { aBlanc });
    } catch (e) {
      console.log(`  Contrôle refusé : ${e.message}. Rien n'est écrit${aBlanc ? "" : ", images dans a-verifier/"}.`);
      if (!aBlanc) deplacer(lot.images, join(base, "a-verifier", lot.nom));
      continue;
    }
    console.log(`  Post ${post.id} (rapproché par ${par}, ${derniers.length} relevé(s) avant). Relevé${aBlanc ? " (à blanc)" : ""} :\n${JSON.stringify(releve, null, 1)}`);
    if (!aBlanc) deplacer(lot.images, join(base, "lues", releve.le.slice(0, 7)));
  }
}


if (process.argv[1]?.endsWith("lire-captures.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
