// moteur/lib/format-regles.mjs
// Règles PURES des projets « format » (fiche projets/lapiedetective/fiche.md §3-§4, §7.1) : quoi collecter
// par compte, période gardée sur un changement de format, versions de DA, contrastés. Aucun appel.

import { contrastes, mediane } from "./performance.mjs";

const EST_FORMAT = (f) => f === "conforme" || f === "variante";

/**
 * Règle des 40 contenus (§3) : si le compte a `seuil` contenus ou moins AU TOTAL (épinglés compris),
 * on les prend tous et il est `historique_complet` ; sinon les `contenusParCompte` plus récents.
 * `total` = authorMeta.video (0/absent = inconnu → règle normale).
 */
export function planCompte({ total, contenusParCompte, seuil }) {
  const complet = Number.isFinite(total) && total > 0 && total <= seuil;
  return { historiqueComplet: complet, nombre: complet ? total : contenusParCompte };
}

/** Suites de même classe (F = conforme/variante, H = hors_format) : [{ classe, debut, fin }]. */
function suites(classes) {
  const out = [];
  classes.forEach((c, i) => {
    const d = out.at(-1);
    if (d && d.classe === c) d.fin = i;
    else out.push({ classe: c, debut: i, fin: i });
  });
  return out;
}
const longueur = (s) => s.fin - s.debut + 1;

/**
 * Changement de format (§4) sur une suite CHRONOLOGIQUE [{ id, format }]. Les suites de moins de
 * `blocMin` vidéos sont du bruit (une vidéo hors format isolée ne coupe pas) : elles sont absorbées
 * par la précédente (ou la suivante en tête). S'il reste des blocs F et H, il y a changement : on ne
 * garde que le bloc F le plus fourni (à égalité, le plus récent). `seuilTropPeu` : moins de vidéos
 * conformes ou variantes dans la période gardée → `tropPeu` (rapport sans lift).
 * Rend { changement, sens, garde: [ids], debut, fin, nAnalysables, tropPeu }.
 */
export function periodeFormat(sequence, { blocMin = 3, seuilTropPeu = 15 } = {}) {
  if (!sequence.length) return { changement: false, sens: null, garde: [], debut: null, fin: null, nAnalysables: 0, tropPeu: true };
  const brutes = suites(sequence.map((v) => (EST_FORMAT(v.format) ? "F" : "H")));
  // Absorption du bruit, puis fusion des voisins devenus de même classe.
  const lissees = [];
  for (const s of brutes) {
    const prec = lissees.at(-1);
    if (prec && (longueur(s) < blocMin || prec.classe === s.classe)) prec.fin = s.fin;
    else lissees.push({ ...s });
  }
  if (lissees.length > 1 && longueur(lissees[0]) < blocMin) {
    lissees[1].debut = lissees[0].debut;
    lissees.shift();
  }
  const blocsF = lissees.filter((s) => s.classe === "F");
  const nF = (s) => sequence.slice(s.debut, s.fin + 1).filter((v) => EST_FORMAT(v.format)).length;
  const changement = blocsF.length > 0 && lissees.some((s) => s.classe === "H");
  let bloc = blocsF[0] ?? null;
  for (const s of blocsF) if (nF(s) >= nF(bloc)) bloc = s; // à égalité : le plus récent (dernier)
  if (!bloc) return { changement: false, sens: "jamais_au_format", garde: [], debut: null, fin: null, nAnalysables: 0, tropPeu: true };
  const iBloc = lissees.indexOf(bloc);
  const sens = !changement ? null
    : lissees.length > 2 ? "multiple"
    : iBloc === lissees.length - 1 ? "vers_format" : "hors_du_format";
  const garde = sequence.slice(bloc.debut, bloc.fin + 1).map((v) => v.id);
  const nAnalysables = nF(bloc);
  return { changement, sens, garde, debut: sequence[bloc.debut].id, fin: sequence[bloc.fin].id, nAnalysables, tropPeu: nAnalysables < seuilTropPeu };
}

/**
 * Versions de DA (§4) depuis les groupes CHRONOLOGIQUES de DA (une étiquette par vidéo, ex. « A »,
 * « B », attribuée par le modèle au compte). Une nouvelle version ne commence que si le nouveau groupe
 * tient au moins `persistanceMin` vidéos d'affilée ; un écart plus court garde la version courante.
 * Rend { versions: ["v1", …], changements: [{ index, de, vers }] }.
 */
export function versionsDa(groupes, { persistanceMin = 3 } = {}) {
  const versions = [];
  const changements = [];
  let courant = null;
  let n = 0;
  for (let i = 0; i < groupes.length; i++) {
    const g = groupes[i];
    if (courant === null) { courant = g; n = 1; }
    else if (g !== courant) {
      let k = i;
      while (k < groupes.length && groupes[k] === g) k++;
      if (k - i >= persistanceMin) {
        changements.push({ index: i, de: `v${n}`, vers: `v${n + 1}` });
        courant = g;
        n += 1;
      }
    }
    versions.push(`v${n}`);
  }
  return { versions, changements };
}

/** Contrastés (§7.1) : 20 % du haut et 20 % du bas par créateur, au lieu des 15 % de Kairn. */
export const contrastesFormat = (items, pct = 0.2) => contrastes(items, pct);

/**
 * Première vidéo qui décolle (§7.4) : dans l'ordre de publication, la première dont les vues atteignent
 * `ratio` × la médiane de ses voisines (jusqu'à `voisins` de chaque côté, elle exclue ; au moins 2
 * voisines). `demarrageRapide` = elle est parmi les `rangRapide` premières vidéos du compte (« a explosé dès
 * ses premières vidéos », à signaler). Rend { index, rapport, demarrageRapide } ou null.
 */
export function premierDecollage(vues, { ratio = 3, voisins = 3, rangRapide = 5 } = {}) {
  for (let i = 0; i < vues.length; i++) {
    const v = [...vues.slice(Math.max(0, i - voisins), i), ...vues.slice(i + 1, i + 1 + voisins)];
    if (v.length < 2) continue;
    const m = mediane(v);
    if (m > 0 && vues[i] >= ratio * m) return { index: i, rapport: vues[i] / m, demarrageRapide: i < rangRapide };
  }
  return null;
}

/**
 * Démarrage rapide (§7.4, règle durcie par Romain le 04/10) : un compte n'est signalé que si UNE de ses
 * `n` premières vidéos (ordre de publication) a fait AU MOINS autant de vues que la médiane ACTUELLE du
 * compte (vues de ses 30 dernières vidéos). Rend { signale, mediane, rang, vues, id } — rang (1 = la
 * toute première) et vues de la PREMIÈRE vidéo qui atteint la médiane, ou null si aucune. Pur.
 * `premieres` : [{ id, vues }] dans l'ordre de publication ; `recentes` : vues des dernières vidéos.
 */
export function demarrageRapide(premieres, recentes, { n = 10 } = {}) {
  const med = mediane(recentes);
  const k = med == null ? -1 : premieres.slice(0, n).findIndex((v) => (v.vues ?? 0) >= med);
  return k < 0
    ? { signale: false, mediane: med, rang: null, vues: null, id: null }
    : { signale: true, mediane: med, rang: k + 1, vues: premieres[k].vues, id: premieres[k].id };
}

// ---------------------------------------------------------------------------------------------
// Monétisation (§7.6) : premier tri PAR RÈGLES, gratuit, sur métadonnées + légende + transcription.
// Les vidéos avec un indice passent ensuite à un modèle (marque, secteur) ; sans indice → « aucune ».
// ---------------------------------------------------------------------------------------------

const normaliser = (s) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const REGLES_MONETISATION = [
  // [type, motif sur le texte normalisé (légende ou transcription), libellé de l'indice]
  ["partenariat_declare", /#(sponso\w*|partenariat\w*|ad|pub|collab\w*|publicite|paidpartnership|sponsored)\b/, "hashtag de partenariat"],
  ["partenariat_declare", /\b(en partenariat avec|sponsorise par|partenariat remunere|cette video est sponsorisee|collaboration commerciale)\b/, "mention de partenariat"],
  ["affiliation_code_promo", /\bcode( promo)?\s*:?\s*[«"']?\s*[a-z]*\d+[a-z0-9]*\b/, "code promo"],
  ["affiliation_code_promo", /\bcode promo\b/, "code promo"],
  ["affiliation_code_promo", /\bavec (le code )?[a-z]+\d{2,}\b/, "code promo"],
  ["affiliation_code_promo", /(-\s?\d{1,2}\s?%|\d{1,2}\s?% de (reduction|remise)|(reduction|remise) de \d{1,2}\s?%)/, "pourcentage de réduction"],
  ["auto_promo", /\b(mon|ma|mes|notre) (guide|livre|ebook|e-book|formation|boutique|programme|newsletter|cours)\b/, "produit du créateur"],
  ["auto_promo", /\b(guide|livre|ebook|formation) (du|de la|de l'|de) ?[a-z]+ (est )?(dispo|disponible)/, "produit du créateur"],
];
// Indices FAIBLES : à eux seuls, ils ne classent pas (une marque citée sans appel n'est pas un
// partenariat) ; ils font seulement passer la vidéo au modèle pour vérification.
const INDICES_FAIBLES = [
  [/\blien en bio\b|\blien dans (ma|la) bio\b/, "lien en bio"],
  [/\bgrace a (l'application|l'appli|l'app|[a-z0-9]+\.(com|fr|io|app))\b/, "« grâce à » + app/site"],
  [/\b(telecharge|telechargez|installe l'app|installez|inscris-toi|inscrivez-vous)\b/, "appel à télécharger ou s'inscrire"],
];

/**
 * Tri de monétisation d'une vidéo. `meta` = { isAd, isSponsored, hasTikTokShopProduct }. Rend
 * { type, indices: [libellés], faibles: [libellés], aVerifier } — `type` parmi aucune |
 * partenariat_declare | affiliation_code_promo | auto_promo (le modèle peut ensuite affiner en
 * partenariat_probable). Priorité : déclaré > code promo > auto-promo. Pur.
 */
export function detecterMonetisation({ texte = "", transcription = "", meta = {} } = {}) {
  const sources = [["légende", normaliser(texte)], ["transcription", normaliser(transcription)]];
  const indices = [];
  const types = new Set();
  if (meta.isAd || meta.isSponsored) { types.add("partenariat_declare"); indices.push("label de contenu commercial (métadonnées)"); }
  if (meta.hasTikTokShopProduct) { types.add("affiliation_code_promo"); indices.push("produit TikTok Shop (métadonnées)"); }
  for (const [type, motif, libelle] of REGLES_MONETISATION) {
    for (const [src, s] of sources) if (motif.test(s)) { types.add(type); indices.push(`${libelle} (${src})`); }
  }
  const faibles = INDICES_FAIBLES.flatMap(([motif, libelle]) => sources.filter(([, s]) => motif.test(s)).map(([src]) => `${libelle} (${src})`));
  const type = ["partenariat_declare", "affiliation_code_promo", "auto_promo"].find((x) => types.has(x)) ?? "aucune";
  return { type, indices: [...new Set(indices)], faibles: [...new Set(faibles)], aVerifier: type !== "aucune" || faibles.length > 0 };
}

/** Nature d'un lien de bio : agrégateur (linktree, beacons…), boutique, réseau social, site. Pur. */
export function typeLienBio(url) {
  const u = normaliser(url);
  if (!u) return null;
  if (/linktr\.ee|beacons\.ai|bio\.link|lnk\.bio|campsite\.bio|taplink|linkin\.bio|allmylinks|carrd\.co/.test(u)) return /shop\.beacons|\/shop|store/.test(u) ? "boutique (agrégateur)" : "agrégateur de liens";
  if (/shop|store|boutique|gumroad|stan\.store|payhip|systeme\.io|podia|etsy|amazon|amzn/.test(u)) return "boutique";
  if (/instagram|youtube|youtu\.be|tiktok|facebook|x\.com|twitter|snapchat|threads/.test(u)) return "réseau social";
  return "site";
}

/** Contacts « pro » d'une bio : e-mail, mention collab/partenariat. Pur. */
export function contactsBio(bio) {
  const b = normaliser(bio);
  return {
    email: /[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}/.test(b) || /\b(e-?mail|mail|contact)\s*:/.test(b),
    collab: /\b(collab\w*|partenariat\w*|business|sponsor\w*)\b/.test(b),
  };
}

// ---------------------------------------------------------------------------------------------
// Sujets demandés en commentaires (§7.3) : dédoublonnage
// ---------------------------------------------------------------------------------------------

const MOTS_VIDES = new Set("le la les l un une des de du d et ou a au aux en sur pour par avec sans que qui quoi est c ce cet cette ces fais faire fait faites video videos stp svp sil plait merci peux tu vous on nous moi mon ma mes ton ta tes son sa ses leur leurs".split(" "));

/** Clé de dédoublonnage d'un sujet : minuscules, sans accents ni ponctuation, sans mots vides, mots triés. Pur. */
export function cleSujet(s) {
  const mots = normaliser(s).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((m) => m && !MOTS_VIDES.has(m)).map((m) => (m.length > 3 ? m.replace(/[sx]$/, "") : m));
  return [...new Set(mots)].sort().join(" ");
}

/**
 * Dédoublonne les sujets demandés : [{ sujet, compte, id }] → [{ sujet, n, comptes, ids }], triés par
 * nombre de demandes décroissant. Deux formulations de même clé (cleSujet) fusionnent ; le libellé gardé
 * est la formulation la plus fréquente (à égalité, la plus courte). Pur.
 */
export function dedoublonnerSujets(demandes) {
  const groupes = new Map();
  for (const d of demandes) {
    const k = cleSujet(d.sujet);
    if (!k) continue;
    if (!groupes.has(k)) groupes.set(k, []);
    groupes.get(k).push(d);
  }
  return [...groupes.values()].map((g) => {
    const freq = new Map();
    for (const d of g) freq.set(d.sujet.trim(), (freq.get(d.sujet.trim()) ?? 0) + 1);
    const sujet = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];
    return { sujet, n: g.length, comptes: [...new Set(g.map((d) => d.compte))], ids: [...new Set(g.map((d) => d.id))] };
  }).sort((a, b) => b.n - a.n || a.sujet.localeCompare(b.sujet));
}

// ---------------------------------------------------------------------------------------------
// Compléments (§7.7)
// ---------------------------------------------------------------------------------------------

/** Numéro de partie d'une vidéo de série (« partie 2 », « part 3 », « épisode 4 », « la suite »). null sinon. Pur. */
export function partieSerie(texte) {
  const t = normaliser(texte);
  const m = t.match(/\b(?:partie|part|pt|episode|ep|chapitre)\.?\s*(\d{1,2})\b/);
  if (m) return Number(m[1]);
  if (/\b(la suite|suite de|suite et fin)\b/.test(t)) return 2;
  return null;
}

/**
 * Cadence de publication : `dates` = instants (ms). Rend { n, parSemaine, intervalleMedianJ, regularite
 * (coefficient de variation des intervalles : 0 = parfaitement régulier), jours, heures } — jours et
 * heures en heure de Paris. Pur.
 */
export function cadence(dates, { fuseau = "Europe/Paris" } = {}) {
  const t = [...dates].filter(Number.isFinite).sort((a, b) => a - b);
  if (t.length < 2) return { n: t.length, parSemaine: null, intervalleMedianJ: null, regularite: null, jours: {}, heures: {} };
  const ecarts = t.slice(1).map((x, i) => (x - t[i]) / 86_400_000);
  const moy = ecarts.reduce((s, x) => s + x, 0) / ecarts.length;
  const et = Math.sqrt(ecarts.reduce((s, x) => s + (x - moy) ** 2, 0) / ecarts.length);
  const spanJ = (t.at(-1) - t[0]) / 86_400_000;
  const fmtJ = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: fuseau });
  const fmtH = new Intl.DateTimeFormat("fr-FR", { hour: "numeric", hour12: false, timeZone: fuseau });
  const jours = {}, heures = {};
  for (const x of t) {
    const j = fmtJ.format(x).replace(".", "");
    jours[j] = (jours[j] ?? 0) + 1;
    const h = Number.parseInt(fmtH.format(x), 10) % 24;
    heures[h] = (heures[h] ?? 0) + 1;
  }
  return { n: t.length, parSemaine: spanJ > 0 ? ((t.length - 1) / spanJ) * 7 : null, intervalleMedianJ: mediane(ecarts), regularite: moy > 0 ? et / moy : null, jours, heures };
}

/** Hashtags d'une légende (minuscules, sans #). Pur. */
export const hashtags = (texte) => [...(texte ?? "").matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase());

/** Légende formulée comme une recherche (« comment… », « pourquoi… », « que faire si… »…). Pur. */
export const legendeCherchable = (texte) => /^(comment|pourquoi|que faire|quoi faire|quel(le)?s? |est-ce que|combien|peut-on|a-t-on le droit|ai-je le droit|c'est quoi)/.test(normaliser(texte).replace(/#\S+/g, "").replace(/^[^a-z0-9]+/, "").trim());
