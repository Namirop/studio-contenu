// Fonctions pures du montage : lecture du script, mots horodatés, calage des images, écrans de
// sous-titres. Aucun accès disque ni réseau (testées dans calage.test.mjs).

import { lireScenes, lireTexteVoix } from "./scenes.mjs";

// --- Script ---

/** Texte dit (citations de la section « Script ») et prompts numérotés (« ### N. titre »). */
export function lireScript(md) {
  const section = md.split(/^## /m).find((s) => s.startsWith("Script"));
  if (!section) throw new Error("script.md : section « ## Script » introuvable");
  const paragraphes = [];
  let courant = [];
  for (const ligne of section.split(/\r?\n/)) {
    if (!ligne.startsWith(">")) continue;
    const t = ligne.replace(/^>\s?/, "").trim();
    if (t) courant.push(t);
    else if (courant.length) (paragraphes.push(courant.join(" ")), (courant = []));
  }
  if (courant.length) paragraphes.push(courant.join(" "));
  // Format « tableau » (vidéo 2 et suivantes) : texte sans « > », scènes | # | P/N | Phrase | Scène |
  if (!paragraphes.length && /^\|\s*\d+\s*\|\s*[PN]\s*\|/m.test(md)) {
    return { texte: lireTexteVoix(md), prompts: lireScenes(md).map((sc) => ({ numero: sc.numero, titre: sc.phrase, suite: false })) };
  }
  const prompts = [...md.matchAll(/^### (\d+)\.\s+(.+)$/gm)].map((m) => {
    const titre = m[2].trim();
    return { numero: Number(m[1]), titre, suite: /^\(.*\)$/.test(titre) };
  });
  prompts.forEach((p, i) => {
    if (p.numero !== i + 1) throw new Error(`script.md : prompt ${p.numero} à la place ${i + 1}`);
  });
  return { texte: paragraphes.join("\n\n"), prompts };
}

// --- Mots ---

const plier = (c) => c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const estLettre = (c) => /[\p{L}\p{N}]/u.test(c);

/** Mots horodatés depuis l'alignement par caractère ; la ponctuation isolée (« : ») rejoint le mot d'avant. */
export function motsDepuis(al) {
  const mots = [];
  let m = null;
  al.characters.forEach((c, i) => {
    if (/\s/.test(c)) {
      m = null;
      return;
    }
    if (!m) {
      if (!estLettre(c) && mots.length && /^[^\p{L}\p{N}]+$/u.test(c)) {
        m = mots.at(-1); // ponctuation séparée par une espace : collée au mot précédent
        m.ponctuation = true;
      } else {
        m = { texte: "", debut: al.character_start_times_seconds[i], fin: 0, index: i };
        mots.push(m);
      }
    }
    m.texte += c;
    if (estLettre(c)) m.fin = al.character_end_times_seconds[i];
  });
  for (const w of mots) if (!w.fin) w.fin = w.debut;
  return mots;
}

/** Position (index de caractère) de chaque titre dans l'alignement, dans l'ordre, lettres seules comparées. */
export function reperer(al, titres) {
  const plat = [];
  const origine = [];
  al.characters.forEach((c, i) => {
    if (estLettre(c)) (plat.push(plier(c)), origine.push(i));
  });
  const chaine = plat.join("");
  let curseur = 0;
  return titres.map((titre) => {
    const cle = [...titre].filter(estLettre).map(plier).join("");
    const k = chaine.indexOf(cle, curseur);
    if (k < 0) throw new Error(`phrase introuvable dans la voix : « ${titre} »`);
    curseur = k + cle.length;
    return { debut: origine[k], fin: origine[k + cle.length - 1] };
  });
}

// --- Images ---

/**
 * Début et durée de chaque image, en images (frames). Une image apparaît quand sa phrase
 * commence et tient jusqu'à la phrase illustrée suivante ; les « (suite) » se partagent la
 * durée de leur phrase à parts égales. La première part de 0, la dernière tient `finTenue` s
 * après la fin de la voix.
 *
 * Durée minimale `dureeMin` : tant qu'une image est trop courte (la plus courte d'abord),
 * 1. une « (suite) » de sa phrase est écartée (la dernière d'abord) ;
 * 2. sinon, l'image seule de sa phrase est avancée d'au plus `avanceMax` s si l'image
 *    d'avant peut céder ce temps sans passer sous le minimum (on garde l'image de la phrase) ;
 * 3. sinon elle est écartée et sa voisine la couvre (celle d'avant, ou celle d'après si celle
 *    d'avant dépasserait `dureeMax`).
 *
 * `tenirJusqua` (s, hook v2) : la 1re image est tenue jusque-là, sans coupe : les « (suite) » de la 1re phrase
 * sont écartées, aucune image suivante ne commence avant, et l'étape 2 ne peut pas l'avancer en deçà.
 */
export function calerImages({ al, prompts, finVoix, fps, finTenue, dureeMin, dureeMax, avanceMax = 0.5, tenirJusqua = null }) {
  const groupes = [];
  for (const [i, p] of prompts.entries()) {
    if (p.suite && groupes.length) groupes.at(-1).images.push(i);
    else groupes.push({ titre: p.titre, images: [i] });
  }
  const pos = reperer(al, groupes.map((g) => g.titre));
  const t = al.character_start_times_seconds;
  const fins = al.character_end_times_seconds;
  const total = Math.round((finVoix + finTenue) * fps);
  const alertes = [];
  groupes.forEach((g, k) => {
    g.debut = k === 0 ? 0 : Math.round(t[pos[k].debut] * fps);
    g.phrase = { debut: t[pos[k].debut], fin: fins[pos[k].fin] };
    // Texte dit entre la fin de la phrase et la phrase illustrée suivante : l'image le couvre
    if (k + 1 < groupes.length) {
      const entre = al.characters.slice(pos[k].fin + 1, pos[k + 1].debut).join("").trim().replace(/^[^\p{L}]+/u, "");
      if (/\p{L}/u.test(entre)) alertes.push(`phrase sans image, couverte par l'image ${g.images.at(-1) + 1} : « ${entre} »`);
    }
  });

  const minF = dureeMin * fps;
  const maxF = dureeMax * fps;
  const tenirF = tenirJusqua ? Math.round(tenirJusqua * fps) : 0;
  const ecartees = [];
  const ecarter = (idx, g, raison) => ecartees.push({ numero: idx + 1, titre: prompts[idx].titre, phrase: g.titre, raison });
  if (tenirF) {
    // Hook v2 : 1re image tenue jusqu'à la fin de la 1re phrase de la voix
    while (groupes[0].images.length > 1) ecarter(groupes[0].images.pop(), groupes[0], "suite");
    groupes.forEach((g, k) => {
      if (k > 0 && g.debut < tenirF) {
        alertes.push(`image ${g.images[0] + 1} décalée de ${((tenirF - g.debut) / fps).toFixed(2)} s : la 1re image est tenue jusqu'à la fin de la 1re phrase (${tenirJusqua.toFixed(2)} s)`);
        g.debut = tenirF;
      }
    });
  }
  const fin = (k) => (k + 1 < groupes.length ? groupes[k + 1].debut : total);
  const parImage = (k) => (fin(k) - groupes[k].debut) / groupes[k].images.length;
  for (let garde = 0; garde < prompts.length * 3; garde++) {
    let k = -1;
    groupes.forEach((_, j) => {
      if (parImage(j) < minF && (k < 0 || parImage(j) < parImage(k))) k = j;
    });
    if (k < 0) break;
    const g = groupes[k];
    if (g.images.length > 1) {
      ecarter(g.images.pop(), g, "suite");
      continue;
    }
    const deficit = Math.ceil(minF - parImage(k));
    const prec = groupes[k - 1];
    if (prec && deficit <= avanceMax * fps && g.debut - deficit >= tenirF && (g.debut - deficit - prec.debut) / prec.images.length >= minF) {
      g.debut -= deficit;
      alertes.push(`image ${g.images[0] + 1} avancée de ${(deficit / fps).toFixed(2)} s pour tenir ${dureeMin} s`);
      continue;
    }
    const suivant = groupes[k + 1];
    const arriereOk = prec && (fin(k) - prec.debut) / prec.images.length <= maxF;
    const avantOk = suivant && (fin(k + 1) - g.debut) / suivant.images.length <= maxF;
    ecarter(g.images[0], g, "phrase trop courte");
    if (suivant && (!prec || (!arriereOk && avantOk))) suivant.debut = g.debut;
    groupes.splice(k, 1);
  }

  const images = [];
  groupes.forEach((g, k) => {
    const n = g.images.length;
    const f = fin(k);
    g.images.forEach((idx, j) => {
      const a = g.debut + Math.round(((f - g.debut) * j) / n);
      const b = g.debut + Math.round(((f - g.debut) * (j + 1)) / n);
      images.push({ numero: idx + 1, titre: prompts[idx].titre, debut: a, frames: b - a, phrase: g.phrase });
    });
  });
  for (const im of images) {
    const s = im.frames / fps;
    const derniere = im === images.at(-1);
    if (s < dureeMin) alertes.push(`image ${im.numero} : ${s.toFixed(2)} s (< ${dureeMin} s)`);
    else if (s > dureeMax && !derniere) alertes.push(`image ${im.numero} : ${s.toFixed(2)} s (> ${dureeMax} s)`);
  }
  ecartees.sort((x, y) => x.numero - y.numero);
  return { images, ecartees, alertes, totalFrames: total };
}

// --- Sous-titres ---

// Mots qui s'appuient sur le suivant (articles, prépositions, pronoms sujets, négation, nombres) :
// jamais seuls ni en fin d'écran. Comparés en minuscules avec accents (« à » ≠ « a »).
const PROCLITIQUES = new Set([
  "de", "d'", "du", "des", "à", "au", "aux", "la", "le", "les", "l'", "un", "une", "ton", "ta", "tes", "mon", "ma",
  "sa", "son", "ce", "cet", "cette", "et", "ou", "mais", "si", "s'il", "quand", "que", "qui", "qu'", "il", "elle",
  "tu", "te", "on", "y", "ne", "n'", "en", "pour", "par", "dans", "sur", "avec", "sans", "deux", "trois", "dix", "quelque", "c'est",
]);
const nu = (m) => m.texte.replace(/[^\p{L}\p{N}'’-]+$/u, "").replace(/^[^\p{L}\p{N}]+/u, "");
const proclitique = (m) => {
  const w = nu(m).toLocaleLowerCase("fr-FR").replace(/’/g, "'");
  if (PROCLITIQUES.has(w) || /^[a-z]'$/.test(w)) return true;
  const elision = w.match(/^(qu|n)'(.+)$/); // « qu'un », « qu'on », « n'a » s'appuient aussi sur la suite
  return Boolean(elision);
};
const finDePhrase = (m) => /[.,:;!?…]$/.test(m.texte);

/**
 * Regroupe les mots en écrans de 1 à `motsMax` mots, coupés aux ponctuations. Un petit mot reste
 * collé au mot qui le suit (« UN DÉMÉNAGEMENT », « DIX ANS ») : on assemble d'abord ces unités,
 * puis on remplit les écrans unité par unité. Une unité seule peut dépasser caracteresMax de 3.
 */
export function ecrans(mots, { motsMax = 3, caracteresMax = 14 } = {}) {
  const unites = [];
  let u = [];
  for (const m of mots) {
    u.push(m);
    if (finDePhrase(m) || !proclitique(m)) (unites.push(u), (u = []));
  }
  if (u.length) unites.push(u);
  const longueur = (l) => l.map(nu).join(" ").length;
  // Unité trop longue (« qu'on ne le croit ») : redécoupée en morceaux de motsMax mots, depuis la fin
  const morceaux = unites.flatMap((x) => {
    if (x.length <= motsMax && longueur(x) <= caracteresMax + 3) return [x];
    const r = [];
    for (let i = x.length; i > 0; i -= motsMax) r.unshift(x.slice(Math.max(0, i - motsMax), i)); // le mot plein garde ses appuis
    return r;
  });
  const sortie = [];
  let ecran = [];
  for (const x of morceaux) {
    if (ecran.length && (ecran.length + x.length > motsMax || longueur([...ecran, ...x]) > caracteresMax)) {
      sortie.push(ecran);
      ecran = [];
    }
    ecran.push(...x);
    if (finDePhrase(x.at(-1))) (sortie.push(ecran), (ecran = []));
  }
  if (ecran.length) sortie.push(ecran);
  return sortie;
}

/** Temps de chaque écran : du premier mot au début de l'écran suivant (sans chevauchement). */
export function minuterEcrans(groupes, { tenue = 0.5, finVideo }) {
  return groupes.map((g, i) => {
    const debut = g[0].debut;
    const suivant = groupes[i + 1]?.[0].debut;
    const fin = suivant === undefined ? finVideo : Math.min(suivant, g.at(-1).fin + tenue);
    return { mots: g.map(nu), debut, fin };
  });
}
