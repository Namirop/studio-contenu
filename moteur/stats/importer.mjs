#!/usr/bin/env node
// moteur/stats/importer.mjs — import d'un historique de posts au registre (tâche 1.7 : les 21 posts d'octobre).
//
//   node stats/importer.mjs collecter [--nombre 40] [--dry-run]   collecte des profils TikTok du compte (payant)
//   node stats/importer.mjs ecrire <import.json> [--a-blanc]       rapproche, puis écrit posts et relevés
//
// `ecrire` lit la table validée (comptes/<compte>/posts/import-AAAA-MM.json) et la dernière collecte des profils
// (donnees/brut/nos-posts/*-profil-<canal>.json). Un post se rapproche d'un contenu collecté du même compte
// publié à 5 minutes près ; une URL écrite à la main dans la table (`url`) prime. Sans rapprochement complet,
// rien n'est écrit. Relevés écrits : celui du diagnostic (manuel, avec la part passée en slide 2) et, si la
// collecte a rendu le post, ses compteurs du jour de la collecte (origine « collecte »).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { RACINE_STUDIO } from "../lib/chemins.mjs";
import { collecterProfils, releveDepuisItem } from "../sources/nos-posts.mjs";
import { ajouterPosts, ajouterReleves, idDepuisUrl, lireRegistre, prochainId } from "./registre.mjs";
import { isoParis } from "./posts.mjs";

const DOSSIER_BRUT = join(RACINE_STUDIO, "donnees", "brut", "nos-posts");
const TOLERANCE_MS = 5 * 60_000;

/** Dernière collecte de profil d'un canal : { items, le } ou null. */
function derniereCollecte(canal) {
  if (!existsSync(DOSSIER_BRUT)) return null;
  const f = readdirSync(DOSSIER_BRUT).filter((x) => x.endsWith(`-profil-${canal}.json`)).sort().at(-1);
  if (!f) return null;
  const chemin = join(DOSSIER_BRUT, f);
  return { items: JSON.parse(readFileSync(chemin, "utf8")), le: isoParis(statSync(chemin).mtime), fichier: f };
}

/** Rapproche une ligne d'import d'un item collecté (même canal, publication à 5 minutes près). */
export function rapprocher(ligne, items) {
  const t = Date.parse(ligne.publie_le);
  const proches = items.filter((i) => Math.abs((i.createTime ?? Date.parse(i.createTimeISO) / 1000) * 1000 - t) <= TOLERANCE_MS);
  return proches.length === 1 ? proches[0] : null;
}

/** Post du registre construit depuis une ligne d'import validée. */
export function postDepuisLigne(compte, ligne, id, url) {
  return {
    id, canal: ligne.canal, plateforme: "tiktok", langue: ligne.langue, statut: "publie", prevu_le: null,
    publie_le: ligne.publie_le, url, id_plateforme: idDepuisUrl(url), format: "carrousel",
    cadre: ligne.cadre, cible: ligne.cible, hook: { famille: ligne.hook_famille, fin: ligne.hook_fin, texte: ligne.hook_texte },
    angle: ligne.angle ?? null, sujet: ligne.sujet, slides: ligne.slides, produit: { position: ligne.produit_position },
    variantes: ligne.variantes, cycle: null, bloc: null, sortie: ligne.sortie, script: null,
  };
}

function ecrire(compte, fichier, aBlanc) {
  const table = JSON.parse(readFileSync(fichier, "utf8"));
  if (table.statut !== "validé") throw new Error(`${fichier} : statut « ${table.statut} », la table doit être validée par Romain (statut « validé »)`);
  const collectes = Object.fromEntries([...new Set(table.posts.map((l) => l.canal))].map((c) => [c, derniereCollecte(c)]));
  const manquants = [];
  const lignes = table.posts.map((l) => {
    const item = collectes[l.canal] ? rapprocher(l, collectes[l.canal].items) : null;
    const url = l.url ?? item?.webVideoUrl ?? null;
    if (!url) manquants.push(`${l.canal} ${l.publie_le} « ${l.hook_texte} »`);
    return { l, item, url };
  });
  if (manquants.length) throw new Error(`sans URL, rien n'est écrit :\n${manquants.map((m) => `  - ${m}`).join("\n")}`);
  const existants = lireRegistre(compte);
  const posts = [];
  for (const { l, url } of lignes) {
    const id = prochainId(compte, l.canal, l.publie_le.slice(0, 10), [...existants, ...posts]);
    posts.push(postDepuisLigne(compte, l, id, url));
  }
  const releves = lignes.flatMap(({ l, item }, k) => {
    const p = posts[k];
    const r = l.releve_19_10;
    const le = "2026-10-19T17:00:00+02:00";
    const manuel = { post: p.id, le, age_h: Math.round((Date.parse(le) - Date.parse(p.publie_le)) / 36e5), origine: "manuel",
      vues: r.vues, likes: r.likes, commentaires: r.commentaires, partages: null, enregistrements: r.enregistrements,
      prive: { passage_slide: [r.passage_slide_2], temps_moyen_s: null, sources: null } };
    return item ? [manuel, releveDepuisItem(p, item, collectes[l.canal].le)] : [manuel];
  });
  ajouterPosts(compte, posts, { aBlanc });
  if (aBlanc) {
    console.log(`[à blanc] ${posts.length} posts et ${releves.length} relevés valides ; rien d'écrit.`);
    for (const p of posts) console.log(`  ${p.id}  ${p.url}`);
    return;
  }
  ajouterReleves(compte, releves);
  console.log(`${posts.length} posts et ${releves.length} relevés écrits dans comptes/${compte}/posts/.`);
}

if (process.argv[1]?.endsWith("importer.mjs")) {
  const args = process.argv.slice(2);
  const opt = (nom, defaut) => { const i = args.indexOf(`--${nom}`); return i < 0 ? defaut : args[i + 1]; };
  const commande = args[0];
  const compte = opt("compte", "kairn");
  try {
    if (commande === "collecter") await collecterProfils({ compte, nombre: Number(opt("nombre", 40)), dryRun: args.includes("--dry-run") });
    else if (commande === "ecrire") ecrire(compte, args[1], args.includes("--a-blanc"));
    else throw new Error("usage : importer.mjs collecter [--nombre 40] [--dry-run] | ecrire <import.json> [--a-blanc]");
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
