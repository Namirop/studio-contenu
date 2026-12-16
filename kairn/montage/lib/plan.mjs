// Plan de montage d'une vidéo face caméra : proposé depuis le script et le dérush, corrigé à la main, puis traduit en
// images pour la composition générique (remotion/src/Video.tsx). Fonctions pures ; l'accès disque est dans monter.mjs.
//
// Dans plan.json, rien n'est en secondes : un visuel s'accroche à un mot de sa ligne (`sur: "questions"`). Un nouveau
// dérush décale les temps sans casser le plan. Deux fois le même mot dans la ligne : `sur: "tu#2"` vise le deuxième.

import { estMotOutil, grouper } from "../remotion/src/lib/groupes.ts";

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

const CAPTURE_MIN = 1; // en dessous d'une seconde, un écran ne se lit pas

/**
 * Écrans de l'app appelés par les mots d'une ligne, dans l'ordre où ils sont dits ; un écran une fois, et jamais moins
 * d'une seconde après le précédent (un autre mot de la ligne peut encore l'appeler plus loin).
 */
export function proposerCaptures(mots, ecrans, langue) {
  const r = [];
  let dernier = -Infinity;
  mots.forEach((m, k) => {
    if (m.debut - dernier < CAPTURE_MIN) return;
    for (const [nom, e] of Object.entries(ecrans)) {
      if (r.some((c) => c.ecran === nom)) continue;
      if ((e.mots?.[langue] ?? []).some((d) => nu(m.mot).replace(/^(l|d|t|m|s)'/, "").startsWith(d))) { r.push({ ecran: nom, sur: ancre(mots, k) }); dernier = m.debut; break; }
    }
  });
  return r;
}

/**
 * Plan proposé. Règles reprises de la vidéo 1 : titre sur l'accroche ; capture sur les phrases produit (par-dessus le
 * plan la première fois, en écran coupé ensuite) ; cadrage normal / serré en alternance ; au plus deux écrans coupés et
 * un texte derrière la tête, l'adresse du site sur la dernière ligne.
 */
export function proposerPlan(edl, cale, { compte, config, da, langue = "fr", script = [] }) {
  const lignes = [];
  const montees = edl.lignes.map((l) => ({ numero: l.numero, texte: l.texte, ...ligneMontee(edl, cale, l.numero) }));
  let coupes = 0;
  let produitVu = false;
  const texteFin = config.texte_derriere_tete?.[langue];
  // L'adresse dite dans le script passe derrière la tête à ce moment-là ; sinon, sur la dernière ligne
  const adresse = texteFin ? montees.findIndex((l) => l.mots.some((m) => nu(m.mot) === nu(texteFin))) : -1;
  let serre = false;
  montees.forEach((l, i) => {
    const gras = script[l.numero - 1]?.gras ?? [];
    const marqueEn = l.mots.findIndex((m) => sansElision(m.mot) === nu(config.marque));
    const aMarque = marqueEn >= 0;
    let visuel = null;
    if (i === 0) {
      const mots = proposerTitre(l.mots, da.titre);
      if (mots) visuel = { type: "titre", mots };
    } else if (aMarque) {
      let captures = proposerCaptures(l.mots, config.ecrans, langue);
      if (!captures.length) captures = [{ ecran: "question", sur: ancre(l.mots, marqueEn) }];
      if (produitVu && coupes < 2) { visuel = { type: "ecran-coupe", captures }; coupes += 1; }
      else visuel = { type: "capture", captures };
    } else {
      const etapes = coupes < 2 && l.duree > 2 ? proposerEtapes(l.mots, da.ecranCoupe.etapes.max) : null;
      if (etapes) { visuel = { type: "ecran-coupe", etapes }; coupes += 1; }
    }
    if (!visuel && i > 0 && i === adresse) visuel = { type: "derriere-tete", texte: texteFin, sur: ancre(l.mots, l.mots.findIndex((m) => nu(m.mot) === nu(texteFin))) };
    if (!visuel && i === montees.length - 1 && i > 0 && texteFin && produitVu && adresse < 0) {
      // Sur le début de la deuxième moitié de la ligne, au début d'un groupe de sens
      const milieu = l.duree * 0.45;
      let k = 0;
      const debuts = grouper(l.mots.map((m) => m.mot), { maxMots: 6, maxCar: 30 }).map((g) => { const d = k; k += g.length; return d; });
      const choisi = debuts.find((d) => l.mots[d].debut >= milieu) ?? debuts.at(-1);
      visuel = { type: "derriere-tete", texte: texteFin, sur: ancre(l.mots, choisi) };
    }
    const coupe = visuel?.type === "ecran-coupe";
    const titreEntier = visuel?.type === "titre" && visuel.mots.reduce((a, m) => a + enMots(m.texte).length, 0) >= l.mots.length;
    const cadrage = i === 0 || coupe || !serre ? "normal" : "serre";
    serre = coupe ? true : cadrage === "normal";
    lignes.push({ ligne: l.numero, texte: l.texte, cadrage, motCle: titreEntier ? null : motCle(l.mots, { gras, marque: config.marque, premiereMention: aMarque && !produitVu }), visuel });
    if (aMarque) produitVu = true;
  });
  return {
    lire: "Plan proposé par monter.mjs, à corriger à la main : la commande ne le réécrit jamais, et ne recalcule que les lignes changées. Mode d'emploi : docs/regles/montage.md",
    compte, langue, cible: config.cible, da: config.da, contourFlou: true, effets: true, lignes,
  };
}

// --- Contrôle et traduction en images ---

const TYPES = ["titre", "capture", "ecran-coupe", "derriere-tete"];

/** Erreurs d'un plan corrigé à la main, en phrases. Vide s'il est bon. */
export function erreursDuPlan(plan, edl, cale, { config, da }) {
  const e = [];
  const presentes = new Set(edl.lignes.map((l) => l.numero));
  const vues = new Set();
  if (!Array.isArray(plan.lignes) || !plan.lignes.length) return ["plan.json : « lignes » est vide"];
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
    if (!TYPES.includes(v.type)) { e.push(`${ou} : visuel « ${v.type} » inconnu (${TYPES.join(", ")})`); continue; }
    const listes = { titre: v.mots, capture: v.captures, "ecran-coupe": v.captures ?? v.etapes, "derriere-tete": [v] }[v.type];
    if (!Array.isArray(listes) || !listes.length) { e.push(`${ou} : visuel « ${v.type} » sans contenu`); continue; }
    let avant = -1;
    for (const x of listes) {
      const k = x.sur === undefined ? -1 : trouverMot(mots, x.sur);
      if (k < 0) e.push(`${ou} : « sur » vise « ${x.sur} », absent de la ligne`);
      else if (k < avant) e.push(`${ou} : « ${x.sur} » est dit avant l'élément précédent ; range-les dans l'ordre de la voix`);
      avant = Math.max(avant, k);
      if (v.type !== "capture" && !v.captures && !x.texte) e.push(`${ou} : un élément n'a pas de « texte »`);
      if ((v.type === "capture" || v.captures) && !x.fichier && !config.ecrans[x.ecran]) e.push(`${ou} : écran « ${x.ecran} » inconnu (${Object.keys(config.ecrans).join(", ")}, ou « fichier »)`);
    }
    if (v.etapes && v.etapes.length > da.ecranCoupe.etapes.max) e.push(`${ou} : ${v.etapes.length} étapes, ${da.ecranCoupe.etapes.max} au plus`);
    if (v.type === "ecran-coupe" && ligneMontee(edl, cale, l.ligne).images < 2 * IMAGES_TRANSITION + 12) e.push(`${ou} : trop courte pour un écran coupé (1,3 s au moins)`);
  }
  return e;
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

/** Réserves qui n'empêchent pas le rendu : budgets d'effets de la vidéo 1. */
export function reservesDuPlan(plan) {
  const n = (t) => plan.lignes.filter((l) => l.visuel?.type === t).length;
  const r = [];
  if (n("ecran-coupe") > 2) r.push(`${n("ecran-coupe")} écrans coupés : la règle est deux au plus`);
  if (n("derriere-tete") > 1) r.push(`${n("derriere-tete")} textes derrière la tête : la règle est un seul`);
  return r;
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
    const fichier = c.fichier ?? fichierEcran(c.ecran, { config, cible: plan.cible, langue: plan.langue });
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
 * `visage` : { haut, x, largeur } de la tête dans la prise (px) ; `tailles` : { fichier: { largeur, hauteur } }.
 */
export function resoudre(plan, edl, cale, { config, da, visage, tailles, source }) {
  const lignes = [...plan.lignes].sort((a, b) => a.ligne - b.ligne).map((l) => {
    const m = ligneMontee(edl, cale, l.ligne);
    const mots = motsDuPlan(l, m.mots);
    const zoom = typeof l.cadrage === "number" ? l.cadrage : da.cadrages[l.cadrage];
    const t = (sur) => mots[trouverMot(mots, sur)].debut;
    const v = l.visuel;
    const captures = (boite) => v.captures.map((c, k) => {
      const fichier = c.fichier ?? fichierEcran(c.ecran, { config, cible: plan.cible, langue: plan.langue });
      const reglage = { ...(c.ecran ? config.ecrans[c.ecran] : {}), ...c };
      const suivante = v.captures[k + 1];
      return {
        src: `captures/${fichier.split(/[\\/]/).at(-1)}`, video: /\.(mp4|mov|webm)$/i.test(fichier), de: c.de ?? 0,
        debut: t(c.sur), fin: suivante ? t(suivante.sur) : m.duree,
        ...placerCapture(boite, tailles[fichier], reglage),
      };
    });
    let visuel = null;
    let sousTitresDes = 0;
    if (v?.type === "titre") {
      // Le titre disparaît quand ses mots sont dits ; ce qui reste de la ligne passe en sous-titres
      const apres = trouverMot(mots, v.mots.at(-1).sur) + enMots(v.mots.at(-1).texte).length;
      const suite = mots[apres];
      const reste = suite && m.duree - suite.debut > 0.5;
      visuel = { type: "titre", mots: v.mots.map((x) => ({ texte: x.texte, t: t(x.sur), accent: !!x.accent })), fin: reste ? suite.debut - 0.05 : m.duree };
      sousTitresDes = reste ? apres : mots.length;
    } else if (v?.type === "capture") visuel = { type: "capture", captures: captures(da.capture) };
    else if (v?.type === "ecran-coupe") {
      visuel = {
        type: "ecran-coupe",
        ...(v.captures ? { captures: captures(da.ecranCoupe.capture) } : { etapes: v.etapes.map((x) => ({ texte: x.texte, t: Math.max(0.32, t(x.sur)) })) }),
        ...cadrerCarte(visage),
      };
      // Le haut de l'écran se vide le temps de la transition : la première capture arrive dès qu'il est ouvert
      if (v.captures) visuel.captures[0].debut = Math.min(visuel.captures[0].debut, 0.3);
    } else if (v?.type === "derriere-tete") {
      const debut = t(v.sur);
      visuel = { type: "derriere-tete", texte: v.texte, debut, basY: Math.round(Math.max(da.derriereTete.basMin, zoomerY(visage.haut, zoom) + da.derriereTete.chevauchement)), masqueDebut: Math.floor(debut * FPS), masqueImages: m.images - Math.floor(debut * FPS) };
    }
    return { ligne: l.ligne, image: m.premiere, images: m.images, zoom, origineX: Math.round((visage.x / LARGEUR) * 100), motCle: l.motCle ?? null, mots: mots.slice(sousTitresDes), visuel };
  });
  return { source, images: cale.images, contourFlou: plan.contourFlou !== false, da, lignes };
}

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

/** Effets sonores d'un montage résolu : les mêmes que la vidéo 1 (impacts du titre, souffles, jamais de « pop »). */
export function sonsDuMontage(montage) {
  const reperes = [];
  const poser = (l, t, son, gain, note) => reperes.push({ t: arrondi(l.image / FPS + t), son, gain, note: `ligne ${l.ligne} : ${note}` });
  for (const l of montage.lignes) {
    const v = l.visuel;
    const duree = l.images / FPS;
    if (v?.type === "titre") v.mots.forEach((m, k) => poser(l, m.t, k === v.mots.length - 1 ? "impact-fort" : "impact", k === v.mots.length - 1 ? 1 : 0.88, m.texte));
    if (v?.type === "ecran-coupe") {
      poser(l, 0, "souffle-descente", 1, "écran coupé, entrée");
      v.captures?.slice(1).forEach((c) => poser(l, c.debut, "souffle-doux", 0.8, "capture suivante"));
      poser(l, duree - IMAGES_TRANSITION / FPS, "souffle-montee", 0.9, "écran coupé, sortie");
    }
    if (v?.type === "capture") v.captures.forEach((c, k) => poser(l, c.debut, k ? "souffle-doux" : "souffle-descente", k ? 0.8 : 0.9, "capture"));
    if (v?.type === "derriere-tete") poser(l, v.debut, "souffle-doux", 1, v.texte);
  }
  return { reperes };
}

/** Zone libre commune aux plateformes : [x0, y0, x1, y1] en px. */
export function zoneCommune(plateformes) {
  const p = Object.values(plateformes).filter((x) => typeof x === "object");
  const max = (c) => Math.max(...p.map((x) => x[c]));
  return [max("gauche"), max("haut"), LARGEUR - max("droite"), HAUTEUR - max("bas")];
}
