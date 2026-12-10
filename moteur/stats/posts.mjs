#!/usr/bin/env node
// moteur/stats/posts.mjs — registre des posts d'un compte (npm run posts -- <commande> à la racine).
//
//   prevoir  --canal <c> --cible <c> --cadre <c> --hook-famille <f> --hook "<texte>" --sujet "<sujet>"
//            [--le AAAA-MM-JJTHH:MM] [--format carrousel] [--slides N] [--position-produit N] [--angle "…"]
//            [--variantes a,b] [--sortie <dossier>] [--cycle <id>] [--bloc <id>]     ajoute un post « prevu »
//   publier  <id> <url> [--le <date ISO>]                                            passe un post à « publie »
//   relever  <id> --vues N [--likes N --commentaires N --partages N --enregistrements N --passage-slide 78,53]
//            [--le <date ISO>]                                                       relevé manuel d'un post
//   relever  [--dry-run]                                  relevé automatique des posts dus (sources/nos-posts.mjs)
//   relever  --essai <url1,url2,url3> [--dry-run]          essai de l'actor sur des URL, rien d'écrit
//   etat                                                  posts par canal et statut, relevés dus
//
// Options communes : --compte <nom> (défaut kairn), --a-blanc (valide et affiche, n'écrit rien).
import { ajouterPosts, ajouterReleves, idDepuisUrl, infosSortie, lireRegistre, lireReleves, modifierPost, prochainId, relevesDus } from "./registre.mjs";
import { lireCompte } from "../lib/compte.mjs";

/** Date ISO locale avec le décalage de Paris, à la minute (ex. 2026-12-14T18:30:00+01:00). */
export function isoParis(d = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "longOffset" })
    .formatToParts(d).map((p) => [p.type, p.value]));
  const decalage = parts.timeZoneName.replace("GMT", "") || "+00:00";
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour === "24" ? "00" : parts.hour}:${parts.minute}:00${decalage}`;
}

/** « AAAA-MM-JJTHH:MM » sans fuseau = heure de Paris ; une date avec fuseau passe telle quelle. */
export function versIso(v) {
  if (/([+-]\d{2}:\d{2}|Z)$/.test(v)) return v;
  const d = new Date(`${v}${v.length <= 10 ? "T12:00" : ""}:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`date illisible : ${v}`);
  // Le décalage de Paris à cet instant (±1 h près, corrigé par un second passage).
  const essai = new Date(d.getTime() - Number(isoParis(d).slice(-6, -3)) * 36e5);
  return isoParis(essai);
}

function lireOptions(argv) {
  const opts = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const nom = a.slice(2);
      const suivant = argv[i + 1];
      if (suivant === undefined || suivant.startsWith("--")) opts[nom] = true;
      else { opts[nom] = suivant; i++; }
    } else opts._.push(a);
  }
  return opts;
}

const entier = (v) => (v === undefined ? null : Number.isInteger(Number(v)) ? Number(v) : (() => { throw new Error(`entier attendu : ${v}`); })());
const exiger = (opts, ...noms) => { for (const n of noms) if (!opts[n] || opts[n] === true) throw new Error(`--${n} requis`); };

function cmdPrevoir(compte, opts, aBlanc) {
  exiger(opts, "canal", "cible", "cadre", "hook-famille", "hook", "sujet");
  const canal = lireCompte(compte).canaux[opts.canal];
  if (!canal) throw new Error(`canal inconnu : ${opts.canal}`);
  const le = versIso(opts.le && opts.le !== true ? opts.le : isoParis());
  // Avec --sortie, le nombre de slides et la position du produit (choisie par `carrousel.mjs rediger --produit`)
  // sont lus dans le slides.json du carrousel rendu ; --slides et --position-produit les remplacent.
  const sortie = opts.sortie && opts.sortie !== true ? opts.sortie : null;
  const infos = sortie ? infosSortie(compte, sortie) : null;
  if (sortie && !infos) throw new Error(`sortie introuvable : ${sortie} (attendu : <langue>/<dossier> sous donnees/sorties/${compte})`);
  const post = {
    id: prochainId(compte, opts.canal, le.slice(0, 10)), canal: opts.canal, plateforme: canal.plateforme, langue: canal.langue,
    statut: "prevu", prevu_le: le, publie_le: null, url: null, id_plateforme: null,
    format: opts.format && opts.format !== true ? opts.format : "carrousel", cadre: opts.cadre, cible: opts.cible,
    hook: { famille: opts["hook-famille"], fin: opts["hook-fin"] && opts["hook-fin"] !== true ? opts["hook-fin"] : null, texte: opts.hook },
    angle: opts.angle && opts.angle !== true ? opts.angle : null, sujet: opts.sujet,
    slides: entier(opts.slides) ?? infos?.slides ?? null, produit: { position: entier(opts["position-produit"]) ?? infos?.position ?? null },
    variantes: opts.variantes && opts.variantes !== true ? opts.variantes.split(",").map((s) => s.trim()) : [],
    cycle: opts.cycle && opts.cycle !== true ? opts.cycle : null, bloc: opts.bloc && opts.bloc !== true ? opts.bloc : null,
    sortie, script: null,
  };
  const [p] = ajouterPosts(compte, [post], { aBlanc });
  console.log(`${aBlanc ? "[à blanc] " : ""}prévu : ${p.id} (${p.canal}, ${p.cible}, ${p.cadre}) le ${p.prevu_le}`);
}

function cmdPublier(compte, opts, aBlanc) {
  const [id, url] = opts._;
  if (!id || !url) throw new Error("usage : publier <id> <url> [--le <date>]");
  const le = versIso(opts.le && opts.le !== true ? opts.le : isoParis());
  const p = modifierPost(compte, id, (x) => ({ ...x, statut: "publie", publie_le: le, url, id_plateforme: idDepuisUrl(url) }), { aBlanc });
  console.log(`${aBlanc ? "[à blanc] " : ""}publié : ${p.id} le ${p.publie_le} → ${p.url}`);
}

function cmdReleverManuel(compte, opts, aBlanc) {
  const [id] = opts._;
  exiger(opts, "vues");
  const post = lireRegistre(compte).find((p) => p.id === id);
  if (!post) throw new Error(`post ${id} absent du registre`);
  if (!post.publie_le) throw new Error(`post ${id} pas encore publié`);
  const le = versIso(opts.le && opts.le !== true ? opts.le : isoParis());
  const passage = opts["passage-slide"] && opts["passage-slide"] !== true ? opts["passage-slide"].split(",").map(Number) : null;
  const [r] = ajouterReleves(compte, [{
    post: id, le, age_h: Math.round((Date.parse(le) - Date.parse(post.publie_le)) / 36e5), origine: "manuel",
    vues: entier(opts.vues), likes: entier(opts.likes), commentaires: entier(opts.commentaires), partages: entier(opts.partages),
    enregistrements: entier(opts.enregistrements), prive: { passage_slide: passage, temps_moyen_s: null, sources: null },
  }], { aBlanc });
  console.log(`${aBlanc ? "[à blanc] " : ""}relevé : ${r.post} à ${r.age_h} h, ${r.vues} vues`);
}

function cmdEtat(compte) {
  const posts = lireRegistre(compte);
  const releves = lireReleves(compte);
  const compteur = new Map();
  for (const p of posts) compteur.set(`${p.canal} ${p.statut}`, (compteur.get(`${p.canal} ${p.statut}`) ?? 0) + 1);
  console.log(`Registre ${compte} : ${posts.length} posts, ${releves.length} relevés.`);
  for (const [k, n] of [...compteur].sort()) console.log(`  ${k.padEnd(24)} ${n}`);
  const dus = relevesDus(compte);
  console.log(`Relevés dus maintenant : ${dus.length}${dus.length ? ` (${dus.map((d) => `${d.post.id} J+${d.echeance}`).slice(0, 8).join(", ")}${dus.length > 8 ? "…" : ""})` : ""}.`);
}

export async function main(argv = process.argv.slice(2)) {
  const opts = lireOptions(argv);
  const commande = opts._.shift();
  const compte = opts.compte && opts.compte !== true ? opts.compte : "kairn";
  const aBlanc = Boolean(opts["a-blanc"]);
  if (commande === "prevoir") return cmdPrevoir(compte, opts, aBlanc);
  if (commande === "publier") return cmdPublier(compte, opts, aBlanc);
  if (commande === "relever" && opts._.length) return cmdReleverManuel(compte, opts, aBlanc);
  if (commande === "relever") {
    const module = await import("../sources/nos-posts.mjs").catch(() => null);
    if (!module) throw new Error("relevé automatique pas encore branché (moteur/sources/nos-posts.mjs, tâche 1.8).");
    const urls = opts.essai && opts.essai !== true ? opts.essai.split(",").map((u) => u.trim()) : null;
    return module.releverPostsDus({ compte, dryRun: Boolean(opts["dry-run"]) || aBlanc, urls });
  }
  if (commande === "etat") return cmdEtat(compte);
  throw new Error("commande attendue : prevoir | publier | relever | etat (voir l'en-tête de moteur/stats/posts.mjs)");
}

if (import.meta.url === `file:///${process.argv[1]?.replaceAll("\\", "/")}` || process.argv[1]?.endsWith("posts.mjs")) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
