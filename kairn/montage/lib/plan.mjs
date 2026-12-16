// Plan de montage d'une vidéo face caméra : proposé depuis le script et le dérush, corrigé à la main, puis traduit en
// images pour la composition générique (remotion/src/Video.tsx). Fonctions pures ; l'accès disque est dans monter.mjs.
//
// Dans plan.json, rien n'est en secondes : un visuel s'accroche à un mot de sa ligne (`sur: "questions"`). Un nouveau
// dérush décale les temps sans casser le plan. Deux fois le même mot dans la ligne : `sur: "tu#2"` vise le deuxième.

import { estMotOutil, grouper } from "../remotion/src/lib/groupes.ts";
import { enBulle, insecables, questionsAffichees } from "./exemple.mjs";

export const FPS = 30;
export const LARGEUR = 1080;
export const HAUTEUR = 1920;
const IMAGES_TRANSITION = 13; // écran coupé (da.ts, ecranCoupe.transitionImages)

// --- Timeline ---

/** Dérush calé sur la grille des images : bornes de segments en images du rush, pour que l'image et la voix coupent au même endroit. */
export function calerEdl(edl, fps = FPS) {
  const sequence = edl.sequence.map((s) => {
    const premiere = Math.round(s.debut * fps);
    return { ligne: s.ligne, premiere, images: Math.max(1, Math.round(s.fin * fps) - premiere) };
  });
  let depart = 0;
  for (const s of sequence) { s.depart = depart; depart += s.images; }
  return { sequence, images: depart };
}

/** Bornes d'une ligne (images montées) et ses mots, en secondes depuis le début de la ligne. */
export function ligneMontee(edl, cale, numero, fps = FPS) {
  const segs = cale.sequence.filter((s) => s.ligne === numero);
  const premiere = segs[0].depart;
  const images = segs.reduce((a, s) => a + s.images, 0);
  const monter = (t) => {
    let mieux = 0;
    let ecart = Infinity;
    for (const s of segs) {
      const d = s.premiere / fps;
      const c = Math.min(Math.max(t, d), d + s.images / fps);
      if (Math.abs(c - t) < ecart) { ecart = Math.abs(c - t); mieux = (s.depart - premiere) / fps + (c - d); }
    }
    return arrondi(mieux);
  };
  const l = edl.lignes.find((x) => x.numero === numero);
  return { premiere, images, duree: images / fps, mots: l.mots.flatMap(separer).map((m) => ({ mot: m.mot, debut: monter(m.debut), fin: monter(m.fin) })) };
}

/** Une correction de transcription peut tenir en deux mots (« dans Kairn ») : chacun reçoit sa part du temps. */
function separer(m) {
  const mots = enMots(m.mot);
  if (mots.length < 2) return [m];
  const total = mots.join("").length;
  let t = m.debut;
  return mots.map((mot) => { const d = t; t += ((m.fin - m.debut) * mot.length) / total; return { mot, debut: d, fin: t }; });
}

const arrondi = (x) => Math.round(x * 1000) / 1000;

// --- Mots ---

export const nu = (mot) => mot.toLowerCase().replace(/’/g, "'").replace(/^[«"“(*\s]+|[.,!?;:…»"”)*\s]+$/g, "");
const sansElision = (mot) => nu(mot).replace(/^(l|d|qu|j|t|m|s|n|c)'/, "");
const finDePhrase = (mot) => /[.!?…]\s*$/.test(mot);

/** Découpe un texte en mots comme le dérush : « bien ? » reste un seul mot. */
export function enMots(texte) {
  const mots = [];
  for (const m of texte.split(/\s+/).filter(Boolean)) {
    if (/^[?!:;»]+$/.test(m) && mots.length) mots[mots.length - 1] += ` ${m}`;
    else if (mots.length && /^«$/.test(mots.at(-1))) mots[mots.length - 1] += ` ${m}`;
    else mots.push(m);
  }
  return mots;
}

/** Indice du mot visé par une ancre (« mot » ou « mot#2 ») ; début de mot accepté. -1 si absent. */
export function trouverMot(mots, ancre) {
  const [, cible, rang] = /^(.*?)(?:#(\d+))?$/.exec(String(ancre));
  let reste = Number(rang ?? 1);
  return mots.findIndex((m) => nu(m.mot ?? m).startsWith(nu(cible)) && (reste -= 1) === 0);
}

/** Ancre d'un mot, avec son rang si un mot d'avant commence pareil. */
function ancre(mots, k) {
  const cible = nu(mots[k].mot);
  const rang = mots.slice(0, k + 1).filter((m) => nu(m.mot).startsWith(cible)).length;
  return rang > 1 ? `${cible}#${rang}` : cible;
}

/** Phrases d'une ligne, en suites d'indices de mots. */
export function phrases(mots) {
  const r = [[]];
  mots.forEach((m, k) => { r.at(-1).push(k); if (finDePhrase(m.mot) && k < mots.length - 1) r.push([]); });
  return r;
}

/** Mots marqués **en gras** dans une ligne du script ; la ligne rendue est sans astérisques. */
export function lireMarques(ligne) {
  return { texte: ligne.replace(/\*\*(.+?)\*\*/g, "$1"), gras: [...ligne.matchAll(/\*\*(.+?)\*\*/g)].map((m) => nu(m[1].split(/\s+/).at(-1))) };
}

// --- Proposition ---

// Mots qui portent peu de sens : jamais mots-clés (en plus des mots outils de groupes.ts)
const FAIBLES = new Set("ça cela faire fais fait faut falloir va vas vais aller avoir être suis es sont étaient était as a ai ont peux peut veux veut dire dis dit truc trucs chose choses place voilà voici donc alors aussi bien trop tout tous toute toutes rien même encore déjà puis quand vraiment jamais toujours ici là juste allez quelque quelques plusieurs fois t'as j'ai c'était the a an and or but to of in on at it its it's is are was you your i my me we this that these those so just do does don't not with for from what when then them they have has had be been get got will can".split(" "));

const plein = (m) => { const n = sansElision(m); return n.length >= 3 && !estMotOutil(m) && !FAIBLES.has(nu(m)) && !FAIBLES.has(n); };

/**
 * Mot-clé d'une ligne : celui mis en gras dans le script ; sinon la marque sur la première phrase produit ; sinon le
 * dernier mot plein de la dernière phrase qui n'est pas une négation (« Pas de la stocker » n'est pas le message).
 */
export function motCle(mots, { gras = [], marque, premiereMention = false } = {}) {
  const marques = mots.find((m) => gras.includes(nu(m.mot)));
  if (marques) return nu(marques.mot);
  if (premiereMention && mots.some((m) => nu(m.mot) === nu(marque))) return nu(marque);
  const suites = phrases(mots);
  const affirmees = suites.filter((p) => !/^(pas|jamais|not|never)$/.test(nu(mots[p[0]].mot)));
  for (const p of [...affirmees].reverse()) for (const k of [...p].reverse()) if (plein(mots[k].mot)) return nu(mots[k].mot);
  return null;
}

/** Titre d'ouverture : la première phrase de l'accroche en lignes courtes, la dernière en accent. null si elle est trop longue. */
export function proposerTitre(mots, { maxCar, maxLignes }) {
  const suites = phrases(mots);
  // Une accroche en deux phrases brèves tient entière ; sinon le titre s'arrête à la première, ou à sa première virgule,
  // et les sous-titres prennent la suite
  const virgule = suites[0].findIndex((k) => /,$/.test(mots[k].mot));
  for (const indices of [mots.map((_, k) => k), suites[0], suites[0].slice(0, virgule + 1)]) {
    if (!indices.length) continue;
    const lignes = couperTitre(indices.map((k) => mots[k].mot), maxCar);
    if (lignes.length > maxLignes) continue;
    let k = indices[0];
    return lignes.map((l, i) => {
      const r = { texte: l.join(" ").replace(/[.,;:]+$/, ""), sur: ancre(mots, k), ...(i === lignes.length - 1 ? { accent: true } : {}) };
      k += l.length;
      return r;
    });
  }
  return null;
}

/** Un mot outil resté seul sur sa ligne rejoint la suivante quand elle a la place. */
function couperTitre(mots, maxCar) {
  const r = [];
  for (const g of grouper(mots, { maxMots: 4, maxCar })) {
    const avant = r.at(-1);
    if (avant && avant.length === 1 && estMotOutil(avant[0]) && [...avant, ...g].join(" ").length <= maxCar + 2) r[r.length - 1] = [...avant, ...g];
    else r.push([...g]);
  }
  return r;
}

/** Énumération de trois éléments courts (« demain, dans trois jours, puis dans une semaine ») : des étapes. */
export function proposerEtapes(mots, max = 3) {
  for (const p of phrases(mots)) {
    const bouts = [[]];
    for (const k of p) { bouts.at(-1).push(k); if (/,$/.test(mots[k].mot)) bouts.push([]); }
    const courts = bouts.filter((b) => b.length).slice(-max);
    // Une énumération se reconnaît à son dernier élément (« puis… », « et… ») ; sinon ce sont des propositions à la suite
    if (courts.length < 3 || !/^(et|puis|ou|enfin|and|then|or)$/.test(nu(mots[courts.at(-1)[0]].mot))) continue;
    const textes = courts.map((b) => {
      const utiles = b.filter((k, i) => i > 0 || !/^(et|puis|ou|and|then|or)$/.test(nu(mots[k].mot)));
      return { texte: utiles.map((k) => mots[k].mot).join(" ").replace(/[.,;:!?]+$/, ""), sur: ancre(mots, b[0]) };
    });
    if (textes.every((t) => t.texte.length >= 3 && t.texte.length <= 24)) return textes.map((t) => ({ ...t, texte: t.texte.charAt(0).toLocaleUpperCase("fr-FR") + t.texte.slice(1) }));
  }
  return null;
}

// --- Ce que dit une ligne, et l'image qui le montre ---

const NOMBRES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, quinze: 15, vingt: 20, trente: 30, one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30 };

/** Durée dite en minutes ou en secondes (« cinq minutes par jour ») : { k, fin, minutes }, ou null. Les jours ne se chronomètrent pas. */
export function dureeDite(mots) {
  for (let k = 0; k < mots.length - 1; k += 1) {
    const n = NOMBRES[nu(mots[k].mot)] ?? (/^\d+$/.test(nu(mots[k].mot)) ? Number(nu(mots[k].mot)) : null);
    const unite = /^(minute|seconde|second)s?$/.exec(nu(mots[k + 1].mot))?.[1];
    if (!n || !unite) continue;
    let fin = k + 1;
    while (fin < mots.length - 1 && !/[.,!?:;]/.test(mots[fin].mot)) fin += 1;
    const minutes = unite === "minute" ? n : n / 60;
    if (minutes <= 60) return { k, fin, minutes: arrondi(minutes) };
  }
  return null;
}

const ETAPE_MIN = 0.9; // secondes : en dessous, une étape ne se lit pas

/** Le mot commence-t-il par une des racines ? L'élision ne compte pas (« t'apprend »). */
const deRacine = (mot, racines = []) => racines.some((r) => sansElision(mot).startsWith(r));
/** Premier mot à partir de `k` (et de l'instant `t`) qui commence par une racine ; -1 si aucun. */
const chercher = (mots, racines, k = 0, t = 0) => mots.findIndex((m, i) => i >= k && m.debut >= t && deRacine(m.mot, racines));
/** Premier mot dit à partir de l'instant `t`, de préférence au début d'un groupe de sens. -1 si la ligne est finie. */
function aPartirDe(mots, t) {
  let k = 0;
  const debuts = grouper(mots.map((m) => m.mot), { maxMots: 4, maxCar: 20 }).map((g) => { const d = k; k += g.length; return d; });
  return debuts.find((d) => mots[d].debut >= t) ?? mots.findIndex((m) => m.debut >= t);
}

/** Dépôt : la phrase collée au mot « colles », le bouton touché au nom de l'app, le résultat à la phrase suivante. */
function visuelDepot(l, d, marqueEn, racines, exemple) {
  const { mots } = l;
  const v = { type: "depot", sur: ancre(mots, d) };
  const depose = marqueEn > d && mots[marqueEn].debut - mots[d].debut >= 0.5 ? marqueEn : -1;
  if (depose > 0) {
    v.depose = ancre(mots, depose);
    const suite = phrases(mots).find((p) => p[0] > depose)?.[0];
    if (suite && mots[suite].debut - mots[depose].debut >= 0.3 && l.duree - mots[suite].debut >= ETAPE_MIN) v.resultat = ancre(mots, suite);
  }
  // L'idée qu'on vient d'apprendre sort de la tête, puis plonge dans le champ
  const appris = chercher(mots, racines.apprendre);
  if (appris >= 0 && mots[d].debut - mots[appris].debut >= 0.7) v.bulle = { sur: ancre(mots, appris), ...enBulle(exemple) };
  return v;
}

/** Questions : la phrase déposée, les questions que l'app en a tirées, puis l'une d'elles posée et répondue. */
function visuelQuestions(l, d, racines) {
  const { mots } = l;
  const depart = Math.max(0, d);
  const v = { type: "questions", sur: ancre(mots, depart) };
  const parle = [...(racines.questions ?? []), ...(racines.repose ?? [])];
  let q = chercher(mots, parle, depart + 1, mots[depart].debut + ETAPE_MIN);
  if (q < 0) q = chercher(mots, parle);
  if (q < 0) return null;
  v.transforme = ancre(mots, q);
  const apres = mots[q].debut + ETAPE_MIN;
  let r = chercher(mots, racines.repose, q + 1, apres);
  if (r < 0) r = aPartirDe(mots, apres + 0.3);
  if (r > q && l.duree - mots[r].debut >= 1.3) {
    v.repose = ancre(mots, r);
    const a = aPartirDe(mots, mots[r].debut + 0.6);
    if (a > r && l.duree - mots[a].debut >= 0.8) v.reponse = ancre(mots, a);
  }
  return v;
}

/** Ligne du temps : le point part au loin quand la voix dit « plus longtemps » ou « plus tard », revient quand elle dit l'erreur. */
function visuelRetour(l, racines) {
  const { mots } = l;
  const loin = chercher(mots, racines.loin);
  const depart = loin >= 0 ? loin : chercher(mots, racines.retour);
  if (depart < 0) return null;
  const pres = chercher(mots, racines.erreur, depart + 1, mots[depart].debut + ETAPE_MIN);
  return { type: "ligne-du-temps", sur: ancre(mots, depart), ...(pres > 0 ? { pres: ancre(mots, pres) } : {}) };
}

// Ce qui cède d'abord quand une vidéo a trop d'images : l'explication du produit reste
const PRIORITE = ["titre", "depot", "questions", "ligne-du-temps", "derriere-tete", "chronometre", "ecran-coupe", "icone-enregistrer"];

/**
 * Plan proposé. Une seule règle : une image montre ce que dit la voix, au moment où elle le dit ; sinon, le visage seul.
 * Donc un visuel par ligne au plus, et au moins une ligne sur trois sans rien. Le produit s'explique dans l'ordre du
 * script, toujours sur le même exemple : le dépôt, les questions, le retour dans le temps. Les mots qui appellent chaque
 * image sont des données de compte (montage.yaml, mots_visuels).
 */
export function proposerPlan(edl, cale, { compte, config, da, langue = "fr", script = [], exemple = null }) {
  const montees = edl.lignes.map((l) => ({ numero: l.numero, texte: l.texte, ...ligneMontee(edl, cale, l.numero) }));
  const racines = config.mots_visuels?.[langue] ?? {};
  const adresse = config.texte_derriere_tete?.[langue];
  const faits = new Set();
  let produitVu = false;

  const proposees = montees.map((l, i) => {
    const { mots } = l;
    const marqueEn = mots.findIndex((m) => sansElision(m.mot) === nu(config.marque));
    const aMarque = marqueEn >= 0;
    const produit = exemple && (aMarque || produitVu);
    const d = chercher(mots, racines.depot);
    const parleQuestions = chercher(mots, [...(racines.questions ?? []), ...(racines.repose ?? [])]) >= 0;
    const enregistrer = chercher(mots, racines.enregistrer);
    const icone = !faits.has("icone") && enregistrer >= 0 && l.duree - mots[enregistrer].debut >= 0.8 ? { sur: ancre(mots, enregistrer) } : null;
    const duree = dureeDite(mots);
    const ditAdresse = adresse ? mots.findIndex((m) => nu(m.mot) === nu(adresse)) : -1;
    let visuel = null;
    if (i === 0) {
      const titre = proposerTitre(mots, da.titre);
      if (titre) visuel = { type: "titre", mots: titre, ...(icone ? { icone } : {}) };
      if (icone) faits.add("icone");
    } else if (produit && parleQuestions && (d < 0 || aMarque)) visuel = visuelQuestions(l, d, racines);
    else if (produit && aMarque && d >= 0) visuel = visuelDepot(l, d, marqueEn, racines, exemple);
    if (!visuel && i > 0) {
      if (ditAdresse >= 0 && !faits.has("adresse")) { visuel = { type: "derriere-tete", texte: adresse, sur: ancre(mots, ditAdresse) }; faits.add("adresse"); }
      else if (produit && !faits.has("retour")) visuel = visuelRetour(l, racines);
      if (!visuel && duree && !faits.has("duree")) { visuel = { type: "chronometre", minutes: duree.minutes, sur: ancre(mots, duree.k), jusque: ancre(mots, duree.fin) }; faits.add("duree"); }
      const etapes = !visuel && l.duree > 2 ? proposerEtapes(mots, da.ecranCoupe.etapes.max) : null;
      if (etapes) visuel = { type: "ecran-coupe", etapes };
      if (!visuel && icone) { visuel = { type: "icone-enregistrer", ...icone }; faits.add("icone"); }
    }
    if (visuel?.type === "ligne-du-temps") faits.add("retour");
    const premiereMention = aMarque && !produitVu;
    if (aMarque) produitVu = true;
    return { l, visuel, premiereMention };
  });

  // Au moins une ligne sur trois où il n'y a que le visage
  const gardees = Math.max(1, montees.length - Math.ceil(montees.length / 3));
  const rang = (p) => PRIORITE.indexOf(p.visuel.type);
  proposees.filter((p) => p.visuel).sort((a, b) => rang(a) - rang(b) || a.l.numero - b.l.numero).slice(gardees).forEach((p) => { p.visuel = null; });

  let serre = false;
  const lignes = proposees.map(({ l, visuel, premiereMention }, i) => {
    const coupe = estCoupe(visuel);
    const titreEntier = visuel?.type === "titre" && visuel.mots.reduce((a, m) => a + enMots(m.texte).length, 0) >= l.mots.length;
    // Le chronomètre entoure la tête : il lui faut de la place au-dessus
    const cadrage = i === 0 || coupe || visuel?.type === "chronometre" || !serre ? "normal" : "serre";
    serre = coupe ? true : cadrage === "normal";
    return { ligne: l.numero, texte: l.texte, cadrage, motCle: titreEntier ? null : motCle(l.mots, { gras: script[l.numero - 1]?.gras ?? [], marque: config.marque, premiereMention }), visuel };
  });
  return {
    lire: "Plan proposé par monter.mjs, à corriger à la main : la commande ne le réécrit jamais, et ne recalcule que les lignes changées. Mode d'emploi : docs/regles/montage.md",
    compte, langue, da: config.da, exemple, contourFlou: true, effets: true, lignes,
  };
}

// --- Contrôle et traduction en images ---

/** Champs d'un visuel qui visent un mot, dans l'ordre où la voix doit les dire. */
const ANCRES = {
  titre: [], capture: [], "ecran-coupe": [], "derriere-tete": ["sur"], "icone-enregistrer": ["sur"], bulle: ["sur"], chronometre: ["sur", "jusque"],
  depot: ["sur", "depose", "resultat"], questions: ["sur", "transforme", "repose", "reponse"], "ligne-du-temps": ["sur", "pres"],
};
const OBLIGATOIRES = { questions: ["transforme"], chronometre: ["minutes"], bulle: ["titre"], "derriere-tete": ["texte"] };
const AVEC_EXEMPLE = new Set(["depot", "questions"]);

/** Visuels qui prennent le haut de l'écran, le visage en carte dessous. */
export const estCoupe = (v) => ["ecran-coupe", "questions", "ligne-du-temps"].includes(v?.type);
/** Le plan montre-t-il l'app ? Alors il faut l'exemple enregistré (npm run exemple). */
export const veutLExemple = (plan) => plan.lignes.some((l) => AVEC_EXEMPLE.has(l.visuel?.type));

/** Erreurs d'un plan corrigé à la main, en phrases. Vide s'il est bon. */
export function erreursDuPlan(plan, edl, cale, { config, da }) {
  const e = [];
  const presentes = new Set(edl.lignes.map((l) => l.numero));
  const vues = new Set();
  if (!Array.isArray(plan.lignes) || !plan.lignes.length) return ["plan.json : « lignes » est vide"];
  if (veutLExemple(plan) && !plan.exemple) e.push("« exemple » est vide : écris la phrase que la vidéo suit du début à la fin");
  for (const l of plan.lignes) {
    const ou = `ligne ${l.ligne}`;
    if (!presentes.has(l.ligne)) { e.push(`${ou} : absente du dérush (retire-la du plan, ou lance avec --replan)`); continue; }
    if (vues.has(l.ligne)) e.push(`${ou} : écrite deux fois`);
    vues.add(l.ligne);
    const dits = ligneMontee(edl, cale, l.ligne).mots;
    const ecrits = l.texte === undefined ? dits.length : enMots(l.texte).length;
    if (ecrits !== dits.length) { e.push(`${ou} : « texte » a ${ecrits} mots, la prise en a ${dits.length}. Corrige les mots sans en ajouter ni en enlever`); continue; }
    const mots = motsDuPlan(l, dits);
    if (typeof l.cadrage !== "number" && !(l.cadrage in da.cadrages)) e.push(`${ou} : cadrage « ${l.cadrage} » inconnu (${Object.keys(da.cadrages).join(", ")}, ou un nombre comme 1.2)`);
    if (l.motCle && !mots.some((m) => nu(m.mot) === nu(l.motCle))) e.push(`${ou} : le mot-clé « ${l.motCle} » n'est pas dans la ligne`);
    const v = l.visuel;
    if (!v) continue;
    if (!(v.type in ANCRES)) { e.push(`${ou} : visuel « ${v.type} » inconnu (${Object.keys(ANCRES).join(", ")})`); continue; }
    for (const c of OBLIGATOIRES[v.type] ?? []) if (v[c] === undefined) e.push(`${ou} : « ${c} » manque au visuel « ${v.type} »`);
    const viser = (ancres) => {
      let avant = -1;
      for (const a of ancres) {
        const k = a === undefined ? -1 : trouverMot(mots, a);
        if (k < 0) e.push(`${ou} : « ${a} », visé par un visuel, n'est pas dans la ligne`);
        else if (k < avant) e.push(`${ou} : « ${a} » est dit avant l'élément précédent ; range-les dans l'ordre de la voix`);
        avant = Math.max(avant, k);
      }
    };
    viser(ANCRES[v.type].filter((c, i) => i === 0 || v[c] !== undefined).map((c) => v[c]));
    for (const c of ["icone", "bulle"]) if (v[c]) viser([v[c].sur]);
    const listes = { titre: v.mots, capture: v.captures, "ecran-coupe": v.captures ?? v.etapes }[v.type];
    if (["titre", "capture", "ecran-coupe"].includes(v.type)) {
      if (!Array.isArray(listes) || !listes.length) { e.push(`${ou} : visuel « ${v.type} » sans contenu`); continue; }
      viser(listes.map((x) => x.sur));
      for (const x of listes) {
        if (v.type !== "capture" && !v.captures && !x.texte) e.push(`${ou} : un élément n'a pas de « texte »`);
        if ((v.type === "capture" || v.captures) && !x.fichier && !config.ecrans[x.ecran]) e.push(`${ou} : écran « ${x.ecran} » inconnu (${Object.keys(config.ecrans).join(", ")}, ou « fichier »)`);
      }
      if (v.etapes && v.etapes.length > da.ecranCoupe.etapes.max) e.push(`${ou} : ${v.etapes.length} étapes, ${da.ecranCoupe.etapes.max} au plus`);
    }
    if (estCoupe(v) && ligneMontee(edl, cale, l.ligne).images < 2 * IMAGES_TRANSITION + 12) e.push(`${ou} : trop courte pour un écran coupé (1,3 s au moins)`);
  }
  return e;
}

/** Réserves qui n'empêchent pas le rendu. */
export function reservesDuPlan(plan) {
  const seules = plan.lignes.filter((l) => !l.visuel).length;
  return seules < Math.ceil(plan.lignes.length / 3) ? [`${plan.lignes.length - seules} lignes sur ${plan.lignes.length} ont une image : garde-en un tiers où il n'y a que toi`] : [];
}

/**
 * Texte des lignes après un nouveau dérush : une ligne que Romain n'a pas retouchée (son texte est celui de
 * `anciens`, { ligne: texte proposé }) prend le nouveau ; les autres restent. Rend les numéros des lignes changées.
 */
export function suivreLeDerush(plan, edl, anciens = {}) {
  const changees = [];
  for (const l of plan.lignes) {
    const neuf = edl.lignes.find((x) => x.numero === l.ligne)?.texte;
    if (neuf === undefined || l.texte === neuf || l.texte !== anciens[l.ligne]) continue;
    l.texte = neuf;
    changees.push(l.ligne);
  }
  return changees;
}

/** Mots montés d'une ligne avec l'orthographe du plan. */
function motsDuPlan(l, mots) {
  if (l.texte === undefined) return mots;
  const ecrits = enMots(l.texte);
  return mots.map((m, k) => ({ ...m, mot: ecrits[k] }));
}

/** Fichier de la banque pour un écran : {cible} et {langue} remplacés. */
export function fichierEcran(nom, { config, cible, langue }) {
  const c = config.cibles_captures?.[langue]?.[cible] ?? cible;
  return config.ecrans[nom].fichier.replace("{cible}", c).replace("{langue}", langue);
}

/** Captures nommées par un plan : [{ fichier, banque }]. */
export function capturesDuPlan(plan, config) {
  const r = new Map();
  for (const l of plan.lignes) for (const c of l.visuel?.captures ?? []) {
    const fichier = c.fichier ?? fichierEcran(c.ecran, { config, cible: plan.cible ?? config.cible, langue: plan.langue });
    r.set(fichier, { fichier, banque: !c.fichier });
  }
  return [...r.values()];
}

/** Carte d'une capture : la bande [haut, bas] agrandie au plus grand qui tienne dans la boîte, centrée. */
function placerCapture(boite, { largeur, hauteur }, { haut = 0, bas = hauteur }) {
  const b = Math.min(bas, hauteur);
  const echelle = Math.min(boite.largeur / largeur, boite.hauteur / (b - haut));
  const l = Math.round(largeur * echelle);
  return { haut, bas: b, largeurSource: largeur, largeur: l, x: Math.round(boite.x + (boite.largeur - l) / 2), y: Math.round(boite.y + (boite.hauteur - (b - haut) * echelle) / 2) };
}

/** Ordonnée d'un point de la prise après le zoom du plan (origine à 35 % de la hauteur, comme la composition). */
const zoomerY = (y, zoom) => 0.35 * HAUTEUR + (y - 0.35 * HAUTEUR) * zoom;

/**
 * Montage résolu, entrée de la composition : tout en images ou en secondes depuis le début de la ligne.
 * `visage` : { haut, x, largeur } de la tête dans la prise (px) ; `tailles` : { fichier: { largeur, hauteur } } ;
 * `fiche` : l'exemple enregistré (exemple.json), sans quoi « depot » et « questions » n'ont rien à montrer.
 */
export function resoudre(plan, edl, cale, { config, da, visage, tailles = {}, source, fiche = null }) {
  const ordre = [...plan.lignes].sort((a, b) => a.ligne - b.ligne);
  const lignes = ordre.map((l, rang) => {
    const m = ligneMontee(edl, cale, l.ligne);
    const mots = motsDuPlan(l, m.mots);
    const zoom = typeof l.cadrage === "number" ? l.cadrage : da.cadrages[l.cadrage];
    const t = (sur) => mots[trouverMot(mots, sur)].debut;
    const v = l.visuel;
    const tete = zoomerY(visage.haut, zoom);
    // Deux écrans coupés à la suite n'en font qu'un : la carte du visage ne remonte pas entre les deux
    const coupe = estCoupe(v) ? { ...cadrerCarte(visage), ouvert: estCoupe(ordre[rang - 1]?.visuel), reste: estCoupe(ordre[rang + 1]?.visuel) } : null;
    const des = coupe && !coupe.ouvert ? 0.12 : 0.05; // premier élément du haut, quand l'écran s'ouvre
    let visuel = null;
    let sousTitresDes = 0;
    let masque = null; // [début, fin] en secondes où quelque chose passe derrière la personne
    const icone = (sur) => ({ sortie: t(sur), appui: t(sur) + 0.5, ...placerIcone(visage) });
    const captures = (boite) => v.captures.map((c, k) => {
      const fichier = c.fichier ?? fichierEcran(c.ecran, { config, cible: plan.cible ?? config.cible, langue: plan.langue });
      const reglage = { ...(c.ecran ? config.ecrans[c.ecran] : {}), ...c };
      const suivante = v.captures[k + 1];
      return { src: `captures/${fichier.split(/[\\/]/).at(-1)}`, video: /\.(mp4|mov|webm)$/i.test(fichier), de: c.de ?? 0, debut: t(c.sur), fin: suivante ? t(suivante.sur) : m.duree, ...placerCapture(boite, tailles[fichier], reglage) };
    });

    if (v?.type === "titre") {
      // Le titre disparaît quand ses mots sont dits ; ce qui reste de la ligne passe en sous-titres
      const apres = trouverMot(mots, v.mots.at(-1).sur) + enMots(v.mots.at(-1).texte).length;
      const suite = mots[apres];
      const reste = suite && m.duree - suite.debut > 0.5;
      visuel = { type: "titre", mots: v.mots.map((x) => ({ texte: x.texte, t: t(x.sur), accent: !!x.accent })), fin: reste ? suite.debut - 0.05 : m.duree, ...(v.icone ? { icone: icone(v.icone.sur) } : {}) };
      if (v.icone) masque = [visuel.icone.sortie, m.duree];
      sousTitresDes = reste ? apres : mots.length;
    } else if (v?.type === "icone-enregistrer") {
      visuel = { type: v.type, icone: icone(v.sur) };
      masque = [visuel.icone.sortie, m.duree];
    } else if (v?.type === "bulle") {
      visuel = { type: v.type, bulle: { titre: v.titre, sous: v.sous, sortie: t(v.sur), vol: m.duree + 1, arrivee: m.duree + 2, ...placerBulle(visage, tete), cible: { x: 0, y: 0 } } };
      masque = [visuel.bulle.sortie, m.duree];
    } else if (v?.type === "chronometre") {
      const debut = t(v.sur);
      const fin = v.jusque ? mots[trouverMot(mots, v.jusque)].fin : debut + 2.4;
      visuel = { type: v.type, debut, minutes: v.minutes, duree: arrondi(Math.min(m.duree - debut, Math.max(1.4, fin - debut))), ...placerChrono(visage, tete, da.chronometre) };
      masque = [debut, m.duree];
    } else if (v?.type === "derriere-tete") {
      visuel = { type: v.type, texte: v.texte, debut: t(v.sur), basY: Math.round(Math.max(da.derriereTete.basMin, tete + da.derriereTete.chevauchement)) };
      masque = [visuel.debut, m.duree];
    } else if (v?.type === "depot") {
      visuel = { type: v.type, ...resoudreDepot({ v, t, duree: m.duree, boite: da.capture, fiche, visage, tete }) };
      if (visuel.bulle) masque = [visuel.bulle.sortie, visuel.bulle.vol + 0.1];
    } else if (v?.type === "questions") visuel = { type: v.type, ...resoudreQuestions({ v, t, duree: m.duree, des, reste: coupe.reste, fiche }) };
    else if (v?.type === "ligne-du-temps") {
      const loin = Math.max(des + 0.35, t(v.sur));
      visuel = { type: v.type, apparition: des, loin, libelleLoin: arrondi(loin + 0.35), ...(v.pres ? { pres: t(v.pres) } : {}), joursLoin: v.jours ?? fiche?.delais.juste ?? DELAIS.juste, joursPres: fiche?.delais.rate ?? DELAIS.rate, rappel: plan.exemple ? insecables(plan.exemple) : null };
    } else if (v?.type === "capture") visuel = { type: "capture", captures: captures(da.capture) };
    else if (v?.type === "ecran-coupe") {
      visuel = { type: "ecran-coupe", ...(v.captures ? { captures: captures(da.ecranCoupe.capture) } : { etapes: v.etapes.map((x) => ({ texte: x.texte, t: Math.max(0.32, t(x.sur)) })) }) };
      if (v.captures) visuel.captures[0].debut = Math.min(visuel.captures[0].debut, 0.3);
    }
    const cadre = masque ? { debut: Math.floor(masque[0] * FPS), images: Math.min(m.images, Math.ceil(masque[1] * FPS)) - Math.floor(masque[0] * FPS) } : null;
    return { ligne: l.ligne, image: m.premiere, images: m.images, zoom, origineX: Math.round((visage.x / LARGEUR) * 100), motCle: l.motCle ?? null, mots: mots.slice(sousTitresDes), visuel, coupe, masque: cadre };
  });
  return { source, images: cale.images, langue: plan.langue ?? "fr", contourFlou: plan.contourFlou !== false, da, lignes };
}

/** Délais de l'app quand aucune fiche ne les donne : deuxième bonne réponse, et erreur (ts-fsrs, réglages par défaut). */
const DELAIS = { juste: 7, rate: 1 };

const FILM_AVANT = 0.3; // secondes de champ vide avant que la phrase s'y colle

/** Le geste du dépôt, coupé au rythme de la voix dans l'enregistrement, puis ce que l'app en a tiré. */
function resoudreDepot({ v, t, duree, boite, fiche, visage, tete }) {
  const { depot, resultat } = fiche;
  const debut = Math.max(0, t(v.sur) - 0.15);
  const colle = debut + FILM_AVANT;
  const tenue = depot.appui - depot.colle;
  const appui = Math.min(v.depose ? t(v.depose) : colle + 1.2, colle + tenue - 0.1);
  const suite = v.resultat ? t(v.resultat) : appui + 1;
  const montre = duree - suite >= 0.8;
  const finGeste = montre ? suite : Math.min(duree, appui + depot.fin - depot.appui);
  const place = placerCapture(boite, depot, depot);
  const r = {
    depot: {
      // Tenu deux dixièmes de plus : le résultat se fond par-dessus, sans laisser voir le visage entre les deux
      src: "exemple/depot.mp4", debut, fin: Math.min(duree, finGeste + 0.2), ...place,
      passages: [
        { debut: depot.colle - FILM_AVANT, fin: depot.colle - FILM_AVANT + appui - debut, hautCss: place.haut },
        { debut: depot.appui, fin: Math.min(depot.fin, depot.appui + finGeste + 0.2 - appui), hautCss: place.haut },
      ],
    },
    sons: { colle, appui },
    ...(montre ? { resultat: { src: "exemple/resultat.png", video: false, de: 0, debut: finGeste, fin: duree, ...placerCapture(boite, resultat, resultat) } } : {}),
  };
  if (v.bulle) {
    const echelle = place.largeur / place.largeurSource;
    // Elle plonge sur la première ligne du champ, où la phrase apparaît à cet instant
    r.bulle = { titre: v.bulle.titre, sous: v.bulle.sous, sortie: t(v.bulle.sur), vol: colle - 0.44, arrivee: colle, ...placerBulle(visage, tete), cible: { x: Math.round(place.x + place.largeur * 0.46), y: Math.round(place.y + 200 * echelle) } };
  }
  return r;
}

/** Les questions de l'exemple, puis l'une d'elles posée et répondue dans la vraie interface. */
function resoudreQuestions({ v, t, duree, des, reste, fiche }) {
  const fin = duree - (reste ? 0 : IMAGES_TRANSITION / FPS);
  const depot = Math.max(des, t(v.sur) - 0.1);
  const transforme = Math.max(depot + 0.5, t(v.transforme) - 0.1);
  const { quiz } = fiche;
  const repose = v.repose && quiz ? Math.max(transforme + 0.8, t(v.repose)) : undefined;
  const reponse = repose === undefined ? undefined : Math.min(fin - 0.35, Math.max(repose + 0.5, v.reponse ? t(v.reponse) : repose + 0.8));
  return {
    phrase: insecables(fiche.phrase), questions: questionsAffichees(fiche), depot, transforme, repose, appui: reponse,
    ...(quiz ? { capture: `exemple/${quiz.pose.fichier}`, quiz: { haut: quiz.pose.haut, bas: quiz.pose.bas, largeurSource: quiz.largeur, reponse: quiz.reponse, repondu: { src: `exemple/${quiz.repondu.fichier}`, haut: quiz.repondu.haut } } } : {}),
  };
}

/** Bulle au-dessus de la tête, le bas caché derrière elle : son texte reste sous le bandeau des plateformes. */
const placerBulle = (visage, tete) => ({ cx: Math.min(LARGEUR - 440, Math.max(440, visage.x)), cy: Math.round(Math.max(346, tete - 58)) });
/** Icône entre la joue et le bord, sortie de derrière l'épaule, et plus haut que la colonne de boutons (806 px). */
const placerIcone = (visage) => ({ cx: Math.round(Math.min(890, visage.x + visage.largeur * 1.1)), cy: Math.round(Math.min(690, visage.haut + visage.largeur * 0.8)), taille: 200, course: 230 });
/** Cadran centré derrière la tête, assez bas pour que le compteur se lise entre le bandeau et le crâne. */
const placerChrono = (visage, tete, { echelle, cyMin }) => ({ cx: visage.x, cy: Math.round(Math.max(cyMin, tete + 44)), echelle });

/**
 * Carte du bas de l'écran coupé, cadrée sur le visage : tête en haut de la carte, à la taille de la vidéo 1 (tête
 * mesurée à 363 px de large pour un zoom de 1,15), quelle que soit la distance de tournage.
 */
export function cadrerCarte(visage) {
  const zoom = Math.min(1.6, Math.max(1.02, (1.15 * 363) / visage.largeur));
  const echelle = (zoom * (LARGEUR - 54)) / LARGEUR;
  // Le visage ne peut pas être centré plus à gauche que le bord de la prise
  const bord = (LARGEUR - 54) / 2 / (zoom * (LARGEUR - 54));
  return { zoomCarte: arrondi(zoom), centreX: arrondi(Math.min(1 - bord, Math.max(bord, visage.x / LARGEUR))), decalageCarte: -Math.round(Math.max(0, visage.haut * echelle - 15)) };
}

/** Effets sonores d'un montage résolu : les mêmes que la vidéo 1 (impacts, souffles, clics, tics ; jamais de « pop »). */
export function sonsDuMontage(montage) {
  const reperes = [];
  const poser = (l, t, son, gain, note) => reperes.push({ t: arrondi(l.image / FPS + t), son, gain, note: `ligne ${l.ligne} : ${note}` });
  for (const l of montage.lignes) {
    const v = l.visuel;
    if (!v) continue;
    const duree = l.images / FPS;
    if (l.coupe && !l.coupe.ouvert) poser(l, 0, "souffle-descente", 1, "écran coupé, entrée");
    if (l.coupe && !l.coupe.reste) poser(l, duree - IMAGES_TRANSITION / FPS, "souffle-montee", 0.9, "écran coupé, sortie");
    if (v.type === "titre") v.mots.forEach((m, k) => poser(l, m.t, k === v.mots.length - 1 ? "impact-fort" : "impact", k === v.mots.length - 1 ? 1 : 0.88, m.texte));
    if (v.icone) { poser(l, v.icone.sortie, "souffle-doux", 0.8, "icône enregistrer"); poser(l, v.icone.appui, "clic", 1.2, "icône touchée"); }
    if (v.bulle) poser(l, v.bulle.sortie, "souffle-doux", 1, "l'idée sort de derrière la tête");
    if (v.type === "depot") {
      poser(l, v.depot.debut, "souffle-descente", 0.9, "dépôt");
      poser(l, v.sons.colle, "clic", 1, "phrase collée");
      poser(l, v.sons.appui, "clic", 1, "Déposer");
      if (v.resultat) poser(l, v.resultat.debut, "souffle-doux", 0.7, "résultat");
    }
    if (v.type === "questions") {
      poser(l, v.transforme, "souffle-doux", 1, "la phrase devient des questions");
      if (v.repose !== undefined) { poser(l, v.repose, "souffle-doux", 0.8, "la question revient"); poser(l, v.appui, "clic", 1.2, "réponse"); }
    }
    if (v.type === "ligne-du-temps") { poser(l, v.loin, "souffle-montee", 0.6, "elle part au loin"); if (v.pres !== undefined) poser(l, v.pres, "souffle-doux", 0.8, "elle revient vite"); }
    if (v.type === "chronometre") {
      poser(l, v.debut, "souffle-doux", 1, "chronomètre");
      const n = Math.round(v.duree * 12);
      // Même freinage que l'aiguille (Chrono.tsx)
      for (let k = 1; k < n; k += 1) poser(l, v.debut + 0.1 + (v.duree - 0.1) * (1 - Math.sqrt(1 - k / n)), "tic", 1, "tic");
    }
    if (v.type === "ecran-coupe") v.captures?.slice(1).forEach((c) => poser(l, c.debut, "souffle-doux", 0.8, "capture suivante"));
    if (v.type === "capture") v.captures.forEach((c, k) => poser(l, c.debut, k ? "souffle-doux" : "souffle-descente", k ? 0.8 : 0.9, "capture"));
    if (v.type === "derriere-tete") poser(l, v.debut, "souffle-doux", 1, v.texte);
  }
  return { reperes };
}

/**
 * Dérush imaginé depuis le script seul, au débit de la vidéo 1 : pour voir le plan et l'exemple avant de tourner. Les
 * durées sont des estimations, remplacées par les vraies au dérush.
 */
export function edlPrevu(lignes) {
  let t = 1;
  const edl = { previsionnel: true, lignes: [], sequence: [] };
  lignes.forEach((texte, i) => {
    const debut = t;
    const mots = enMots(texte).map((mot) => { const d = t; t += 0.1 + nu(mot).length * 0.042 + (finDePhrase(mot) ? 0.25 : /,$/.test(mot) ? 0.12 : 0); return { mot, debut: d, fin: t }; });
    edl.lignes.push({ numero: i + 1, script: texte, texte, mots });
    edl.sequence.push({ ligne: i + 1, debut, fin: t + 0.15 });
    t += 1;
  });
  return edl;
}

/** Ce qu'on voit d'une ligne, en une phrase, pour relire un plan sans le rendre. */
export function decrire(v) {
  if (!v) return "ton visage";
  const { type } = v;
  if (type === "titre") return `titre « ${v.mots.map((m) => m.texte).join(" / ")} »${v.icone ? `, icône enregistrer sur « ${v.icone.sur} »` : ""}`;
  if (type === "icone-enregistrer") return `icône enregistrer sur « ${v.sur} »`;
  if (type === "depot") return `${v.bulle ? `bulle de l'exemple sur « ${v.bulle.sur} », puis ` : ""}dépôt de l'exemple sur « ${v.sur} »${v.depose ? `, bouton touché sur « ${v.depose} »` : ""}${v.resultat ? `, résultat sur « ${v.resultat} »` : ""}`;
  if (type === "questions") return `l'exemple sur « ${v.sur} », ses questions sur « ${v.transforme} »${v.repose ? `, l'une d'elles posée sur « ${v.repose} »` : ""}`;
  if (type === "ligne-du-temps") return `ligne du temps : elle part au loin sur « ${v.sur} »${v.pres ? `, revient demain sur « ${v.pres} »` : ""}`;
  if (type === "chronometre") return `chronomètre jusqu'à ${v.minutes >= 1 ? `${v.minutes} min` : `${Math.round(v.minutes * 60)} s`} sur « ${v.sur} »`;
  if (type === "ecran-coupe" && v.etapes) return `étapes : ${v.etapes.map((e) => `« ${e.texte} »`).join(", ")}`;
  if (type === "derriere-tete") return `« ${v.texte} » derrière la tête sur « ${v.sur} »`;
  if (type === "bulle") return `bulle « ${v.titre} » sur « ${v.sur} »`;
  return `captures : ${v.captures.map((c) => c.ecran ?? c.fichier).join(", ")}`;
}

/** Zone libre commune aux plateformes : [x0, y0, x1, y1] en px. */
export function zoneCommune(plateformes) {
  const p = Object.values(plateformes).filter((x) => typeof x === "object");
  const max = (c) => Math.max(...p.map((x) => x[c]));
  return [max("gauche"), max("haut"), LARGEUR - max("droite"), HAUTEUR - max("bas")];
}
