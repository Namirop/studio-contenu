#!/usr/bin/env node
// moteur/outils/livrer.mjs — prépare les carrousels d'un bloc du calendrier à programmer (npm run livrer -- …).
//
//   --bloc 1 [--cycle 1]   pour chaque post du bloc et chacun de ses canaux :
//                          donnees/a-publier/cycle-01/<date>/<canal>-<heure>/ = 01.png… au format de la plateforme
//                          et legende.txt (titre de la couverture, puis la légende) ; post inscrit au registre en
//                          « prevu » (posts prevoir --sortie), ou mis à jour s'il y est encore « prevu »
//   --a-blanc              contrôle et affiche, n'écrit rien
//   --jours 2026-12-18,2026-12-19   seulement les posts de ces jours (les posts déjà publiés du bloc ne bougent pas)
//   --sujets L9,R8         seulement ces sujets (avec --jours ou non)
//   --reserve T4           sujet de réserve : copié à côté du post conditionnel (`si` du calendrier), hors registre
//
// Un carrousel dont la couverture, la position produit, la DA, la variante de couverture ou le nombre d'images ne suit
// pas le calendrier arrête tout, comme une slide encore « à revoir ».
// Écrit aussi planche-bloc-<n>.html : la couverture et la slide produit de chaque post, toutes ses slides dépliables.
// Ne publie rien.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cheminsCompte } from "../lib/chemins.mjs";
import { lireCycle, lireSujet, texteCouverture } from "../carrousels/plan.mjs";
import { estSlideProduit } from "../carrousels/gabarit.mjs";
import { lireRegistre, modifierPost } from "../stats/registre.mjs";
import { main as posts, versIso } from "../stats/posts.mjs";

const COMPTE = "kairn";
const dateIso = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));

/**
 * Les posts d'un bloc, un par canal : { date, heure, canal, plateforme, langue, sujet, cible, couverture_type, hook, produit,
 * bloc, si, da, styleCouverture }. `da` et `styleCouverture` (DA b : `couverture` du calendrier, titre ou affiche) sont
 * nuls pour les posts d'avant.
 */
export function postsDuBloc(cal, bloc) {
  return (cal.jours ?? []).filter((j) => String(j.bloc) === String(bloc)).flatMap((j) =>
    j.posts.flatMap((p) => p.canaux.map((canal) => ({
      date: dateIso(j.date), heure: p.heure, canal, plateforme: canal.split("-")[0], langue: p.langue, sujet: p.sujet, cible: p.cible,
      couverture_type: p.couverture_type, hook: p.hook, produit: p.produit ?? j.produit, bloc: String(j.bloc), si: p.si ?? null,
      da: p.da ?? null, styleCouverture: p.couverture ?? null,
    }))));
}

/** Variantes notées au registre : DA b et sa couverture, ou le type de couverture des posts d'avant. */
export const variantesDuPost = (p) => (p.da === "b" ? ["da-b", `couverture-${p.styleCouverture}`] : [`couverture-${p.couverture_type}`]);

/** legende.txt : le titre de la couverture en première ligne (à recopier comme titre du post), puis la légende. */
export function legendeAvecTitre(couverture, description) {
  return `${couverture}\n\n${description.trimStart()}`;
}

/** Sous-dossier d'un post : <date>/<canal>-<HHhMM> (pas de deux-points dans un nom de dossier Windows). */
export const dossierPost = (p) => join(p.date, `${p.canal}-${p.heure.replace(":", "h")}`);

/** Écarts entre un carrousel rendu et le post du calendrier (liste vide : conforme). `images` : nombre de PNG rendus. */
export function ecarts(carrousel, post, couverture, images) {
  const e = [];
  if (texteCouverture(carrousel.slides[0].titre) !== texteCouverture(couverture)) e.push(`couverture « ${texteCouverture(carrousel.slides[0].titre)} » au lieu de « ${couverture} »`);
  const position = carrousel.slides.findIndex(estSlideProduit) + 1;
  if (position !== post.produit) e.push(`slide produit en ${position}, le calendrier la veut en ${post.produit}`);
  if (carrousel.cible !== post.cible) e.push(`cible ${carrousel.cible} au lieu de ${post.cible}`);
  if (post.da && (carrousel.da ?? "2026-10") !== post.da) e.push(`DA ${carrousel.da ?? "2026-10"} au lieu de ${post.da}`);
  if (post.styleCouverture && carrousel.couverture !== post.styleCouverture) e.push(`couverture « ${carrousel.couverture ?? "?"} » au lieu de « ${post.styleCouverture} »`);
  if (images !== carrousel.slides.length) e.push(`${images} image(s) ${post.plateforme} pour ${carrousel.slides.length} slides`);
  // Image restée sous la note minimale : à choisir sur la planche (remplacer --candidate) avant de livrer.
  carrousel.slides.forEach((s, i) => { if (s.image?.aRevoir) e.push(`slide ${i + 1} à revoir : ${s.image.aRevoir}`); });
  return e;
}

/** Auteurs d'images sous licence CC BY que la légende ne cite pas : le crédit est obligatoire à la publication. */
export function creditsManquants(carrousel, legende) {
  const images = carrousel.slides.map((s) => (s.image?.candidates ?? []).find((c) => c.id === s.image?.choisie)).filter(Boolean);
  return [...new Set(images.filter((c) => /^cc[ -]by|^attribution$/i.test(c.licence ?? "") && !legende.includes(c.auteur)).map((c) => c.auteur))];
}

/** Dossier de sortie rendu pour un sujet du plan dans une langue (le plus récent s'il y en a plusieurs). */
function sortieDe(sujet, langue) {
  const base = join(cheminsCompte(COMPTE).sorties, langue);
  const trouves = (existsSync(base) ? readdirSync(base) : []).filter((d) => {
    const f = join(base, d, "slides.json");
    return existsSync(f) && JSON.parse(readFileSync(f, "utf8")).plan === sujet;
  }).sort();
  return trouves.length ? join(base, trouves.at(-1)) : null;
}

const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => /^\d\d\.png$/.test(f)).sort() : []);

function planche(posts, racine, bloc) {
  const ech = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const vus = new Set();
  const cartes = posts.filter((p) => { const k = `${p.sujet} ${p.langue}`; return vus.has(k) ? false : vus.add(k); }).map((p) => {
    const d = dossierPost(p).split("\\").join("/");
    return `<figure><div><img src="${d}/01.png"><img src="${d}/${String(p.produit).padStart(2, "0")}.png"></div>
      <figcaption><b>${p.sujet} ${p.langue.toUpperCase()}</b> · ${p.date.slice(8)}/${p.date.slice(5, 7)} à ${p.heure} · produit en ${p.produit}${p.si ? `<br><i>Sous condition : ${ech(p.si)}</i>` : ""}</figcaption>
      <details><summary>Toutes les slides et la légende</summary><div>${pngs(join(racine, dossierPost(p))).map((f) => `<img loading="lazy" src="${d}/${f}">`).join("")}</div>
      <pre>${ech(readFileSync(join(racine, dossierPost(p), "legende.txt"), "utf8"))}</pre></details></figure>`;
  });
  const f = join(racine, `planche-bloc-${bloc}.html`);
  writeFileSync(f, `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Bloc ${bloc}</title>
<style>body{margin:24px;font:16px/1.4 system-ui,sans-serif;color:#111;background:#fff}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(400px,1fr));gap:28px 20px}
figure{margin:0}details{margin-top:6px;font-size:14px}pre{white-space:pre-wrap;font:inherit;color:#444}figure div{display:grid;grid-template-columns:1fr 1fr;gap:6px}img{width:100%;display:block}figcaption{margin-top:6px}i{color:#a33}</style>
<h1>Bloc ${bloc} : couvertures et slides produit</h1><main>${cartes.join("\n")}</main></html>`);
  return f;
}

export async function main(argv = process.argv.slice(2)) {
  const opt = (nom, defaut = null) => { const i = argv.indexOf(`--${nom}`); return i === -1 ? defaut : argv[i + 1]; };
  const aBlanc = argv.includes("--a-blanc");
  const bloc = opt("bloc");
  const cycle = opt("cycle", "1");
  const reserve = opt("reserve");
  if (!bloc) throw new Error("--bloc <n> requis");
  const racine = join(cheminsCompte(COMPTE).aPublier, `cycle-${cycle.padStart(2, "0")}`);
  const liste = postsDuBloc(lireCycle(cycle, COMPTE), bloc);
  if (!liste.length) throw new Error(`aucun post au bloc ${bloc} du cycle ${cycle}`);
  const jours = opt("jours")?.split(",").map((j) => j.trim()).filter(Boolean) ?? null;
  const sujets = opt("sujets")?.split(",").map((j) => j.trim().toUpperCase()).filter(Boolean) ?? null;
  const choisis = liste.filter((p) => (!jours || jours.includes(p.date)) && (!sujets || sujets.includes(p.sujet)));
  if (!choisis.length) throw new Error(`aucun post du bloc ${bloc} pour ces jours et ces sujets`);
  const aLivrer = [...choisis, ...(reserve ? choisis.filter((p) => p.si).map((p) => ({ ...p, sujet: reserve, cible: lireSujet(reserve, { cycle }).cible, reserve: true })) : [])];

  // Tout est contrôlé avant la première écriture.
  const fautes = [];
  for (const p of aLivrer) {
    p.sujetPlan = lireSujet(p.sujet, { cycle });
    p.couverture = p.sujetPlan.couvertures[p.langue].texte;
    p.sortie = sortieDe(p.sujet, p.langue);
    if (!p.sortie) { fautes.push(`${p.sujet} ${p.langue} : pas de carrousel rendu`); continue; }
    const carrousel = JSON.parse(readFileSync(join(p.sortie, "slides.json"), "utf8"));
    for (const e of ecarts(carrousel, p, p.couverture, pngs(join(p.sortie, p.plateforme)).length)) fautes.push(`${p.sujet} ${p.langue} (${p.canal}) : ${e}`);
    for (const a of creditsManquants(carrousel, readFileSync(join(p.sortie, "description.txt"), "utf8"))) fautes.push(`${p.sujet} ${p.langue} : crédit CC BY absent de la légende (${a}) ; relancer carrousel.mjs images`);
  }
  if (fautes.length) throw new Error(`livraison arrêtée :\n${[...new Set(fautes)].map((f) => `  - ${f}`).join("\n")}`);

  if (!aBlanc) {
    mkdirSync(racine, { recursive: true });
    const classe = join(cheminsCompte(COMPTE).aPublier, "CLASSE");
    if (!existsSync(classe)) writeFileSync(classe, "regenerable-gratuit\n");
  }
  for (const p of aLivrer) {
    const dest = join(racine, dossierPost(p) + (p.reserve ? `-reserve-${p.sujet}` : ""));
    console.log(`${aBlanc ? "[à blanc] " : ""}${p.sujet} ${p.langue} → ${relative(racine, dest)}${p.si && !p.reserve ? `  (sous condition : ${p.si})` : ""}`);
    if (aBlanc) continue;
    rmSync(dest, { recursive: true, force: true }); // copie régénérable : repart toujours des sorties
    mkdirSync(dest, { recursive: true });
    for (const f of pngs(join(p.sortie, p.plateforme))) copyFileSync(join(p.sortie, p.plateforme, f), join(dest, f));
    writeFileSync(join(dest, "legende.txt"), legendeAvecTitre(p.couverture, readFileSync(join(p.sortie, "description.txt"), "utf8")));
  }
  // Registre : un post « prevu » par canal, jamais deux fois. La réserve n'y entre que si elle part.
  for (const p of choisis) {
    const le = versIso(`${p.date}T${p.heure}`);
    const deja = lireRegistre(COMPTE).find((r) => r.canal === p.canal && r.prevu_le === le);
    if (deja) {
      // Encore « prevu » : le post prend le texte, la DA et la sortie relivrés. Publié : on n'y touche plus.
      if (deja.statut !== "prevu") { console.log(`  déjà publié : ${p.canal} ${p.date} ${p.heure}`); continue; }
      modifierPost(COMPTE, deja.id, (r) => ({ ...r, hook: { ...r.hook, texte: p.couverture }, sujet: p.couverture, produit: { position: p.produit },
        variantes: variantesDuPost(p), sortie: `${p.langue}/${p.sortie.split(/[\\/]/).at(-1)}` }), { aBlanc });
      console.log(`  ${aBlanc ? "[à blanc] " : ""}mis à jour au registre : ${p.canal} ${p.date} ${p.heure}`);
      continue;
    }
    await posts(["prevoir", "--compte", COMPTE, "--canal", p.canal, "--cible", p.cible, "--cadre", lireCycle(cycle, COMPTE).cadre, "--hook-famille", p.hook,
      "--hook", p.couverture, "--sujet", p.couverture, "--le", `${p.date}T${p.heure}`, "--variantes", variantesDuPost(p).join(","),
      "--sortie", `${p.langue}/${p.sortie.split(/[\\/]/).at(-1)}`, "--cycle", cycle, "--bloc", p.bloc, ...(aBlanc ? ["--a-blanc"] : [])]);
  }
  if (!aBlanc) console.log(`Planche : ${planche(liste, racine, bloc)}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`Erreur : ${e.message}`); process.exitCode = 1; });
}
