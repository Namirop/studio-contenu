// carrousels/plan.mjs
// Sujets validés d'un cycle (rediger --plan <id>) : le calendrier comptes/<compte>/plans/cycle-NN.yaml cite le
// fichier de sujets (Markdown) ; on y lit, pour un sujet, la cible, la couverture et son type par langue, et
// les 4 points avec leurs références. Le calendrier donne aussi, pour une date et un canal, la cible, le type
// de couverture et la position de la slide produit du post.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { RACINE_STUDIO, cheminsCompte } from "../lib/chemins.mjs";

const TYPES_COUVERTURE = { "scène": "scene", scene: "scene", promesse: "promesse" };

/** Point que la slide produit reprend pour un sujet du plan : le #1, en position 3 comme en 4 (fichier de sujets). */
export const RENVOI_PLAN = 1;

/** Mention posée sous le titre d'un sujet « suite de » un autre (L10, R9) ; undefined sinon. */
export const mentionSuite = (sujet) => (sujet.suite ? "Pt. 2" : undefined);

/** Lit comptes/<compte>/plans/cycle-NN.yaml. */
export function lireCycle(cycle = "1", compte = "kairn") {
  const chemin = join(cheminsCompte(compte).plans, `cycle-${String(cycle).padStart(2, "0")}.yaml`);
  if (!existsSync(chemin)) throw new Error(`calendrier introuvable : ${chemin}`);
  return parse(readFileSync(chemin, "utf8"));
}

/** Retire les guillemets d'ouverture et de fermeture d'une couverture (« … », “…”, "…"). */
const sansGuillemets = (t) => t.trim().replace(/^(«\s*|“|")/, "").replace(/(\s*»|”|")$/, "").trim();

/**
 * Analyse le Markdown des sujets et rend le sujet `id` :
 * { id, suite, cible, couvertures: { fr: { texte, type, hook }, en: … }, points: [{ fr, en, refs }] }.
 */
export function analyserSujet(markdown, id) {
  const lignes = markdown.split(/\r?\n/);
  const debut = lignes.findIndex((l) => new RegExp(`^### ${id}(\\s|$)`).test(l));
  if (debut === -1) throw new Error(`sujet ${id} absent du plan`);
  let fin = lignes.findIndex((l, i) => i > debut && /^##/.test(l));
  if (fin === -1) fin = lignes.length;
  const bloc = lignes.slice(debut, fin);

  const suite = bloc[0].match(/suite de (\S+)/)?.[1] ?? null;
  const cible = bloc.map((l) => l.match(/^- Cible : `([^`]+)`/)?.[1]).find(Boolean);
  if (!cible) throw new Error(`sujet ${id} : ligne « Cible » absente`);

  const couvertures = {};
  for (const l of bloc) {
    const m = l.match(/^- Couverture (FR|EN) \(([^,]+), hook `([^`]+)`\) : (.+)$/);
    if (!m) continue;
    const type = TYPES_COUVERTURE[m[2].trim()];
    if (!type) throw new Error(`sujet ${id} : type de couverture inconnu « ${m[2]} »`);
    couvertures[m[1].toLowerCase()] = { texte: sansGuillemets(m[4]), type, hook: m[3] };
  }
  for (const l of ["fr", "en"]) if (!couvertures[l]?.texte) throw new Error(`sujet ${id} : couverture ${l.toUpperCase()} absente`);

  const points = [];
  for (const l of bloc) {
    const m = l.match(/^\|\s*(\d+)\s*\|(.*)\|\s*$/);
    if (!m) continue;
    const cellules = m[2].split("|").map((c) => c.trim());
    if (cellules.length !== 3) throw new Error(`sujet ${id}, point ${m[1]} : 4 colonnes attendues`);
    const refs = [...cellules[2].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
    if (!refs.length) throw new Error(`sujet ${id}, point ${m[1]} : aucune référence`);
    points.push({ numero: Number(m[1]), fr: cellules[0], en: cellules[1], refs });
  }
  if (!points.length) throw new Error(`sujet ${id} : aucun point`);
  points.forEach((p, i) => { if (p.numero !== i + 1) throw new Error(`sujet ${id} : points hors d'ordre (${p.numero} en position ${i + 1})`); });
  return { id, suite, cible, couvertures, points };
}

/** Sujet `id` du fichier de sujets cité par le calendrier du cycle. */
export function lireSujet(id, { cycle = "1", compte = "kairn" } = {}) {
  const cal = lireCycle(cycle, compte);
  if (!cal.sujets) throw new Error(`cycle ${cycle} : clé « sujets » absente du calendrier`);
  return analyserSujet(readFileSync(join(RACINE_STUDIO, cal.sujets), "utf8"), id);
}

/**
 * Post du calendrier pour un sujet, une date (AAAA-MM-JJ) et un canal : { langue, cible, couverture_type, hook,
 * produit, bloc, heure }. Erreur claire si le calendrier ne l'a pas.
 */
export function postDuCycle(cal, { id, date, canal }) {
  const jour = (cal.jours || []).find((j) => String(j.date) === date || (j.date instanceof Date && j.date.toISOString().slice(0, 10) === date));
  if (!jour) throw new Error(`aucun jour ${date} dans le calendrier du cycle ${cal.cycle}`);
  const post = (jour.posts || []).find((p) => p.sujet === id && (p.canaux || []).includes(canal));
  if (!post) {
    const la = (jour.posts || []).filter((p) => (p.canaux || []).includes(canal)).map((p) => p.sujet);
    throw new Error(`le ${date}, le canal ${canal} ne porte pas ${id} (il porte : ${la.join(", ") || "rien"})`);
  }
  const produit = post.produit ?? jour.produit ?? cal.produit?.[jour.variante];
  return { langue: post.langue, cible: post.cible, couverture_type: post.couverture_type, hook: post.hook, produit, bloc: jour.bloc, heure: post.heure };
}

/** Texte d'une couverture, lignes jointes et espaces normalisés (comparaison mot pour mot). */
export const texteCouverture = (titre) => (Array.isArray(titre) ? titre.join(" ") : String(titre ?? "")).replace(/\s+/g, " ").trim();

/**
 * Contrôle d'un carrousel rédigé depuis le plan : couverture identique, mot pour mot (seuls les retours à la
 * ligne sont libres) ; un mécanisme par point, dans l'ordre, avec exactement les références du point ; une slide
 * produit qui renvoie au point 1.
 * Rend la liste des erreurs (vide si conforme).
 */
export function controlerPlan(carrousel, sujet, langue) {
  const erreurs = [];
  const attendue = sujet.couvertures[langue].texte;
  const couverture = carrousel.slides[0];
  const ecrite = texteCouverture(couverture?.titre);
  if (couverture?.type !== "couverture" || ecrite !== texteCouverture(attendue)) {
    erreurs.push(`couverture différente du plan ${sujet.id} : attendu « ${attendue} », écrit « ${ecrite} » (recopie-la mot pour mot, seuls les retours à la ligne sont libres)`);
  }
  const mecas = carrousel.slides.filter((s) => s.type === "mecanisme");
  if (mecas.length !== sujet.points.length) erreurs.push(`${sujet.points.length} mécanismes attendus (un par point du plan), ${mecas.length} écrits`);
  sujet.points.forEach((p, i) => {
    const m = mecas[i];
    if (!m) return;
    if (m.numero !== i + 1) erreurs.push(`mécanisme en position ${i + 1} numéroté ${m.numero} : les points gardent l'ordre du plan`);
    const refs = [...(m.refs || [])].sort().join(", ");
    if (refs !== [...p.refs].sort().join(", ")) erreurs.push(`mécanisme #${i + 1} : références ${refs || "(aucune)"} au lieu de ${p.refs.join(", ")} (point ${i + 1} du plan)`);
  });
  const produit = carrousel.slides.find((s) => s.type === "produit" || s.type === "kairn");
  if (produit && (produit.renvoi !== RENVOI_PLAN || !texteCouverture(produit.titre).includes(`#${RENVOI_PLAN}`))) {
    erreurs.push(`slide produit : elle renvoie au #${RENVOI_PLAN}, dans "renvoi" et dans "titre", quelle que soit sa position`);
  }
  return erreurs;
}

/** Bloc de consigne : la couverture imposée et les points validés, que le modèle développe sans les changer. */
export function consignePlan(sujet, langue) {
  const c = sujet.couvertures[langue];
  const points = sujet.points.map((p, i) => `${i + 1}. ${p[langue]}\n   refs imposées : ${p.refs.join(", ")}`).join("\n");
  return `TEXTE VALIDÉ (plan ${sujet.id}) : tu ne choisis ni le sujet, ni la couverture, ni les points.
- COUVERTURE, MOT POUR MOT : « ${c.texte} ». Recopie-la à l'identique dans "titre" (mêmes mots, même ponctuation, mêmes apostrophes) ; tu choisis seulement où couper les lignes (1 à 3).
- POINTS VALIDÉS, un mécanisme par point, dans cet ordre (le #1 est le geste que Kairn fait à ta place). Pour chacun, développe sans en changer le sens : "titre" = l'instruction (ce qu'il faut faire ou ne plus faire), "corps" = ce que la recherche a vu, puis ce que ça change pour le lecteur. "refs" = exactement les références du point, rien d'autre. N'ajoute aucune affirmation que ces références ne portent pas.
${points}
- Tu écris aussi la slide produit, la slide de fin et la légende.`;
}

/**
 * Réglages d'une rédaction depuis le plan : langue, cible, position de la slide produit et type de couverture.
 * Avec un post du calendrier (date + canal), ils en viennent ; sinon des options, la cible par défaut étant
 * celle du sujet. Une option qui contredit le calendrier ou le sujet est refusée.
 * @param options  { lang, cible, produit, type } tels que donnés en ligne de commande (absents : undefined)
 */
export function reglagesDuPlan(sujet, { lang, cible, produit, type } = {}, post = null) {
  if (type && type !== "science") throw new Error(`plan ${sujet.id} : les sujets du plan sont de type science (reçu --type ${type})`);
  if (post && lang && lang !== post.langue) throw new Error(`--lang ${lang} : le calendrier publie ce post en ${post.langue}`);
  if (post && cible && cible !== post.cible) throw new Error(`--cible ${cible} : le calendrier donne la cible ${post.cible}`);
  if (post && produit != null && Number(produit) !== post.produit) throw new Error(`--produit ${produit} : le calendrier place la slide produit en ${post.produit}`);
  const langue = post?.langue ?? lang ?? "fr";
  if (!sujet.couvertures[langue]) throw new Error(`plan ${sujet.id} : pas de couverture en ${langue}`);
  const c = post?.cible ?? cible ?? sujet.cible;
  if (c !== sujet.cible) throw new Error(`cible ${c} : le sujet ${sujet.id} est écrit pour la cible ${sujet.cible}`);
  const couvertureType = sujet.couvertures[langue].type;
  if (post?.couverture_type && post.couverture_type !== couvertureType) {
    throw new Error(`type de couverture : ${post.couverture_type} au calendrier, ${couvertureType} au plan ${sujet.id} (${langue})`);
  }
  const position = post?.produit ?? produit;
  return { langue, cible: c, positionProduit: position == null ? null : Number(position), couvertureType, couverture: sujet.couvertures[langue].texte };
}
