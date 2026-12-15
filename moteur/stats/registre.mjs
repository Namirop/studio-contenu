// moteur/stats/registre.mjs
// Seul module qui écrit le registre des posts d'un compte (PLAN-2026-12 §5.3), quatre fichiers JSON Lines suivis
// par git dans comptes/<compte>/posts/ :
//   registre.jsonl   une ligne par post : identité et étiquettes (réécrit quand un post change de statut) ;
//   releves.jsonl    une ligne par relevé de compteurs, jamais réécrite ;
//   apparitions.jsonl  une ligne par post à nous rendu par une recherche de la veille : mot-clé, position, vues ;
//   entonnoir.jsonl  une ligne par jour et par source d'arrivée, tirée de l'export de l'app.
// Chaque écriture valide la ligne (Zod + listes fermées de compte.yaml), écrit dans un fichier temporaire puis
// le renomme (écriture atomique), et accepte { aBlanc: true } pour ne rien écrire.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { cheminsCompte } from "../lib/chemins.mjs";
import { lireCompte, listesFermees } from "../lib/compte.mjs";

/**
 * Nombre de slides et position de la slide produit d'un carrousel rendu (`sortie` = « fr/2026-12-14-… »), lus dans
 * son slides.json ; null si la sortie n'existe pas. Sans slide produit (type memo), la fin porte Kairn : sa position.
 */
export function infosSortie(compte, sortie) {
  const f = join(cheminsCompte(compte).sorties, sortie, "slides.json");
  if (!existsSync(f)) return null;
  const { slides } = JSON.parse(readFileSync(f, "utf8"));
  const k = slides.findIndex((x) => ["kairn", "produit"].includes(x.type));
  return { slides: slides.length, position: k >= 0 ? k + 1 : slides.length };
}

/** Âges (en jours après publication) auxquels un relevé de compteurs est dû. */
export const ECHEANCES_J = [1, 2, 7, 30];

const DateIso = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)$/, "date ISO avec fuseau");
const DateIsoZ = z.iso.datetime();
const Entier = z.number().int().min(0);
const Texte = z.string().min(1);
const Pct = z.number().min(0).max(100);

function schemas(compte) {
  const l = listesFermees(lireCompte(compte));
  const dans = (liste, quoi) => z.string().refine((v) => liste.includes(v), { message: `${quoi} hors liste (${liste.join(", ")})` });
  const Post = z.object({
    id: z.string().regex(/^[a-z0-9]+-[a-z0-9-]+-\d{8}-\d+$/, "id <compte>-<canal>-<AAAAMMJJ>-<n>"),
    canal: dans(l.canaux, "canal"),
    plateforme: z.enum(["tiktok", "instagram"]),
    langue: z.enum(["fr", "en"]),
    statut: z.enum(["prevu", "publie", "retire"]),
    prevu_le: DateIso.nullable(),
    publie_le: DateIso.nullable(),
    url: z.string().url().nullable(),
    id_plateforme: z.string().nullable(),
    format: dans(l.formats, "format"),
    cadre: dans(l.cadres, "cadre"),
    cible: dans(l.cibles, "cible"),
    hook: z.object({ famille: dans(l.familles_hook, "famille de hook"), fin: z.string().nullable(), texte: Texte }),
    angle: z.string().nullable(),
    sujet: Texte,
    slides: Entier.nullable(),
    produit: z.object({ position: z.number().int().min(1).nullable() }),
    variantes: z.array(dans(l.variantes, "variante")),
    cycle: z.string().nullable(),
    bloc: z.string().nullable(),
    sortie: z.string().nullable(),
    script: z.string().nullable(),
  }).strict().superRefine((p, ctx) => {
    const canal = lireCompte(compte).canaux[p.canal];
    if (canal && (canal.plateforme !== p.plateforme || canal.langue !== p.langue)) ctx.addIssue({ code: "custom", path: ["canal"], message: `plateforme ou langue ne correspondent pas au canal ${p.canal}` });
    if (p.statut === "publie" && (!p.publie_le || !p.url)) ctx.addIssue({ code: "custom", path: ["statut"], message: "un post publié a une date et une URL" });
    if (p.statut === "prevu" && !p.prevu_le) ctx.addIssue({ code: "custom", path: ["prevu_le"], message: "un post prévu a une date prévue" });
    if (!p.id.startsWith(`${compte}-${p.canal}-`)) ctx.addIssue({ code: "custom", path: ["id"], message: `l'id commence par ${compte}-${p.canal}-` });
  });
  const Releve = z.object({
    post: Texte,
    le: DateIso,
    age_h: z.number().min(0),
    origine: z.enum(["collecte", "capture", "manuel"]),
    vues: Entier,
    likes: Entier.nullable(),
    commentaires: Entier.nullable(),
    partages: Entier.nullable(),
    enregistrements: Entier.nullable(),
    // Champs privés : seulement des captures de TikTok Studio ou d'un relevé manuel. passage_slide[i] : part (en %) des
    // spectateurs arrivés à la slide i + 2 ; retention et likes_par_photo : valeurs lues sous le curseur, photo → %.
    prive: z.object({
      passage_slide: z.array(Pct).nullable(),
      temps_moyen_s: z.number().min(0).nullable(),
      sources: z.record(z.string(), Pct).nullable(),
      temps_total_s: z.number().min(0).nullable().optional(),
      photos_vues: z.number().min(0).nullable().optional(),
      nouveaux_abonnes: Entier.nullable().optional(),
      retention: z.record(z.string().regex(/^\d+$/), Pct).nullable().optional(),
      likes_par_photo: z.record(z.string().regex(/^\d+$/), Pct).nullable().optional(),
      recherches: z.record(z.string(), Pct).nullable().optional(),
    }).strict(),
    // Audience (captures seulement) : spectateurs uniques, nouveaux/récurrents, abonnés, genre, âge, pays ; parts en %.
    audience: z.object({
      spectateurs: Entier.nullable().optional(),
      nouveaux: Pct.nullable().optional(), recurrents: Pct.nullable().optional(),
      non_abonnes: Pct.nullable().optional(), abonnes: Pct.nullable().optional(),
      genre: z.record(z.string(), Pct).nullable().optional(),
      age: z.record(z.string(), Pct).nullable().optional(),
      pays: z.record(z.string(), Pct).nullable().optional(),
    }).strict().nullable().optional(),
  }).strict().superRefine((r, ctx) => {
    const p = r.prive.passage_slide;
    if (p && p.some((v, i) => i > 0 && v > p[i - 1])) ctx.addIssue({ code: "custom", path: ["prive", "passage_slide"], message: "le passage de slide en slide décroît" });
    const ret = Object.entries(r.prive.retention ?? {}).sort((a, b) => Number(a[0]) - Number(b[0])).map(([, v]) => v);
    if (ret.some((v, i) => i > 0 && v > ret[i - 1])) ctx.addIssue({ code: "custom", path: ["prive", "retention"], message: "la rétention décroît de photo en photo" });
    const somme = (o, quoi) => { const t = Object.values(o ?? {}).reduce((s, v) => s + v, 0); if (o && Object.keys(o).length > 1 && Math.abs(t - 100) > 2) ctx.addIssue({ code: "custom", path: [quoi], message: `${quoi} : la somme fait ${t.toFixed(1)} %, pas 100` }); };
    somme(r.prive.sources, "sources");
    somme(r.audience?.genre, "genre");
    somme(r.audience?.age, "age");
    const a = r.audience ?? {};
    if (a.nouveaux != null && a.recurrents != null && Math.abs(a.nouveaux + a.recurrents - 100) > 1) ctx.addIssue({ code: "custom", path: ["audience"], message: "nouveaux + récurrents ≠ 100" });
    if (a.abonnes != null && a.non_abonnes != null && Math.abs(a.abonnes + a.non_abonnes - 100) > 1) ctx.addIssue({ code: "custom", path: ["audience"], message: "abonnés + non-abonnés ≠ 100" });
  });
  const arrivees = [...Object.values(lireCompte(compte).canaux).map((c) => c.arrivee), "direct"];
  const Entonnoir = z.object({
    jour: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    arrivee: dans(arrivees, "arrivée"),
    visites: Entier, essais: Entier, inscriptions: Entier,
  }).strict();
  // Un de nos posts trouvé par une recherche de la découverte : mesure de visibilité, jamais une fiche de savoir/.
  const Apparition = z.object({
    le: DateIsoZ, post: Texte.nullable(), id_plateforme: Texte, url: z.url(), canal: dans(l.canaux, "canal"),
    motcle: Texte, langue: z.enum(["fr", "en"]), recherche: z.enum(["video", "hashtag", "photo"]),
    position: z.number().int().min(1), resultats: z.number().int().min(1), vues: Entier,
  }).strict();
  return { Post, Releve, Entonnoir, Apparition };
}

/** `dossier` ne sert qu'aux tests : par défaut comptes/<compte>/posts/. */
const fichiers = (compte, dossier) => {
  const d = dossier ?? cheminsCompte(compte).posts;
  return { dossier: d, registre: join(d, "registre.jsonl"), releves: join(d, "releves.jsonl"), entonnoir: join(d, "entonnoir.jsonl"), apparitions: join(d, "apparitions.jsonl") };
};

const lireJsonl = (f) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter((l) => l.trim()).map((l, i) => {
  try { return JSON.parse(l); } catch (e) { throw new Error(`${f}, ligne ${i + 1} : ${e.message}`); }
}) : []);

function ecrireAtomique(f, lignes) {
  mkdirSync(join(f, ".."), { recursive: true });
  const tmp = `${f}.tmp`;
  writeFileSync(tmp, lignes.map((l) => JSON.stringify(l)).join("\n") + (lignes.length ? "\n" : ""));
  renameSync(tmp, f);
}

function valider(schema, ligne, quoi) {
  const r = schema.safeParse(ligne);
  if (!r.success) throw new Error(`${quoi} refusé :\n${r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n")}`);
  return r.data;
}

export const lireRegistre = (compte = "kairn", { dossier } = {}) => lireJsonl(fichiers(compte, dossier).registre);
export const lireReleves = (compte = "kairn", { dossier } = {}) => lireJsonl(fichiers(compte, dossier).releves);
export const lireEntonnoir = (compte = "kairn", { dossier } = {}) => lireJsonl(fichiers(compte, dossier).entonnoir);

export const lireApparitions = (compte = "kairn", { dossier } = {}) => lireJsonl(fichiers(compte, dossier).apparitions);

/** Ajoute des apparitions de nos posts dans la découverte (une par date, post et recherche). Rend celles écrites. */
export function ajouterApparitions(compte, apparitions, { dossier } = {}) {
  const { Apparition } = schemas(compte);
  const existantes = lireApparitions(compte, { dossier });
  const cle = (a) => [a.le, a.id_plateforme, a.langue, a.motcle, a.recherche].join("|");
  const vues = new Set(existantes.map(cle));
  const neuves = apparitions.map((a) => valider(Apparition, a, `apparition de ${a.id_plateforme}`)).filter((a) => !vues.has(cle(a)));
  if (neuves.length) ecrireAtomique(fichiers(compte, dossier).apparitions, [...existantes, ...neuves]);
  return neuves;
}

/** Prochain id libre pour un canal et un jour (AAAA-MM-JJ). */
export function prochainId(compte, canal, jour, existants = lireRegistre(compte)) {
  const base = `${compte}-${canal}-${jour.replaceAll("-", "")}-`;
  const n = existants.filter((p) => p.id.startsWith(base)).map((p) => Number(p.id.slice(base.length)));
  return `${base}${n.length ? Math.max(...n) + 1 : 1}`;
}

/** Ajoute des posts (validés, ids uniques). Rend les posts écrits. */
export function ajouterPosts(compte, posts, { aBlanc = false, dossier } = {}) {
  const { Post } = schemas(compte);
  const existants = lireRegistre(compte, { dossier });
  const ids = new Set(existants.map((p) => p.id));
  const valides = posts.map((p) => {
    const v = valider(Post, p, `post ${p.id ?? "?"}`);
    if (ids.has(v.id)) throw new Error(`post ${v.id} déjà au registre`);
    ids.add(v.id);
    return v;
  });
  if (!aBlanc) ecrireAtomique(fichiers(compte, dossier).registre, [...existants, ...valides]);
  return valides;
}

/** Remplace un post existant par sa nouvelle version (changement de statut, d'URL…). */
export function modifierPost(compte, id, changer, { aBlanc = false, dossier } = {}) {
  const { Post } = schemas(compte);
  const existants = lireRegistre(compte, { dossier });
  const i = existants.findIndex((p) => p.id === id);
  if (i < 0) throw new Error(`post ${id} absent du registre`);
  const nouveau = valider(Post, changer(structuredClone(existants[i])), `post ${id}`);
  if (nouveau.id !== id) throw new Error("l'id d'un post ne change pas");
  if (!aBlanc) ecrireAtomique(fichiers(compte, dossier).registre, existants.map((p, k) => (k === i ? nouveau : p)));
  return nouveau;
}

/** Id de la plateforme tiré d'une URL TikTok (/video/<id> ou /photo/<id>) ou Instagram (/p/<code>, /reel/<code>). */
export function idDepuisUrl(url) {
  const m = String(url).match(/\/(?:video|photo)\/(\d+)/) || String(url).match(/instagram\.com\/(?:p|reel)\/([\w-]+)/);
  return m ? m[1] : null;
}

/** Heure de publication d'un post TikTok, portée par son identifiant (secondes Unix sur les 32 bits hauts) ; null sinon. */
export function dateDepuisUrl(url) {
  const id = String(url).match(/tiktok\.com\/.*\/(?:video|photo)\/(\d{17,20})/)?.[1];
  return id ? new Date(Number(BigInt(id) >> 32n) * 1000) : null;
}

/**
 * Post prévu auquel correspond un lien TikTok : son compte donne le canal, son heure le jour ; s'il en reste plusieurs
 * ce jour-là, le premier prévu. `jourDe` : date → AAAA-MM-JJ. Une erreur dit quoi faire quand rien ne correspond. Pur.
 */
export function postDuLien(url, { posts, canaux, jourDe }) {
  const le = dateDepuisUrl(url);
  const arobase = String(url).match(/tiktok\.com\/(@[\w.-]+)/)?.[1]?.toLowerCase();
  const aLaMain = "indiquer le post : publier <id> <url>";
  if (!le || !arobase) throw new Error(`${url} : le lien ne dit ni le compte ni l'heure ; ${aLaMain}`);
  const canal = Object.entries(canaux).find(([, c]) => c.plateforme === "tiktok" && c.compte?.toLowerCase() === arobase)?.[0];
  if (!canal) throw new Error(`${arobase} n'est pas un canal du compte`);
  const deja = posts.find((p) => p.id_plateforme === idDepuisUrl(url));
  if (deja) throw new Error(`${url} est déjà au registre (${deja.id})`);
  const prevus = posts.filter((p) => p.canal === canal && p.statut === "prevu" && p.prevu_le.slice(0, 10) === jourDe(le)).sort((a, b) => a.prevu_le.localeCompare(b.prevu_le));
  if (!prevus.length) throw new Error(`aucun post prévu sur ${canal} le ${jourDe(le)} ; ${aLaMain}`);
  return { post: prevus[0], le };
}

/** Ajoute des relevés. Refuse un post inconnu et des vues en baisse par rapport au dernier relevé du post. */
export function ajouterReleves(compte, releves, { aBlanc = false, dossier } = {}) {
  const { Releve } = schemas(compte);
  const posts = new Map(lireRegistre(compte, { dossier }).map((p) => [p.id, p]));
  const existants = lireReleves(compte, { dossier });
  const dernier = new Map();
  for (const r of [...existants].sort((a, b) => a.le.localeCompare(b.le))) dernier.set(r.post, r);
  const valides = releves.map((r) => {
    const v = valider(Releve, r, `relevé de ${r.post ?? "?"}`);
    if (!posts.has(v.post)) throw new Error(`relevé : post ${v.post} absent du registre`);
    const d = dernier.get(v.post);
    if (d && d.le < v.le && v.vues < d.vues) throw new Error(`relevé de ${v.post} : ${v.vues} vues < ${d.vues} au relevé du ${d.le}`);
    if (!d || d.le < v.le) dernier.set(v.post, v);
    return v;
  });
  if (!aBlanc && valides.length) ecrireAtomique(fichiers(compte, dossier).releves, [...existants, ...valides]);
  return valides;
}

/** Ajoute des lignes d'entonnoir (un jour et une source au plus une fois). */
export function ajouterEntonnoir(compte, lignes, { aBlanc = false, dossier } = {}) {
  const { Entonnoir } = schemas(compte);
  const existants = lireEntonnoir(compte, { dossier });
  const cles = new Set(existants.map((l) => `${l.jour}|${l.arrivee}`));
  const valides = lignes.map((l) => {
    const v = valider(Entonnoir, l, `entonnoir ${l.jour ?? "?"}`);
    if (cles.has(`${v.jour}|${v.arrivee}`)) throw new Error(`entonnoir : ${v.jour} ${v.arrivee} déjà présent`);
    cles.add(`${v.jour}|${v.arrivee}`);
    return v;
  });
  if (!aBlanc && valides.length) ecrireAtomique(fichiers(compte, dossier).entonnoir, [...existants, ...valides]);
  return valides;
}

/**
 * Relevés dus à `maintenant` : pour chaque post publié, chaque échéance (J+1, J+2, J+7, J+30) atteinte qui n'a pas
 * encore de relevé pris après elle. Un post en retard sur plusieurs échéances ne compte qu'une fois (la dernière).
 */
export function relevesDus(compte = "kairn", maintenant = new Date(), { posts = lireRegistre(compte), releves = lireReleves(compte) } = {}) {
  const parPost = new Map();
  for (const r of releves) (parPost.get(r.post) ?? parPost.set(r.post, []).get(r.post)).push(Date.parse(r.le));
  const dus = [];
  for (const p of posts.filter((x) => x.statut === "publie")) {
    const debut = Date.parse(p.publie_le);
    const atteintes = ECHEANCES_J.filter((j) => debut + j * 86_400_000 <= maintenant.getTime());
    const pris = parPost.get(p.id) ?? [];
    const manquantes = atteintes.filter((j) => !pris.some((t) => t >= debut + j * 86_400_000));
    if (manquantes.length) dus.push({ post: p, echeance: manquantes.at(-1), age_h: Math.round((maintenant.getTime() - debut) / 36e5) });
  }
  return dus;
}
