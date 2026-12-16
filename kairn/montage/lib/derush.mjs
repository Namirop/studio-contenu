// Dérush d'une prise face caméra : aligne la transcription mot par mot (Groq) sur les lignes du script, repère les
// prises de chaque ligne, garde la DERNIÈRE prise complète et fluide, et coupe silences et respirations en trop.
// Fonctions pures (derush.test.mjs) ; l'accès disque et ffmpeg sont dans montage/derush.mjs.

// --- Normalisation ---

const CHIFFRES = { 0: "zero", 1: "un", 2: "deux", 3: "trois", 4: "quatre", 5: "cinq", 6: "six", 7: "sept", 8: "huit", 9: "neuf", 10: "dix" };

/** Jetons comparables d'un mot : minuscules, sans accents, coupé aux apostrophes et traits d'union, chiffres en lettres. */
export function jetons(mot) {
  return mot
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[’']/g, " ")
    .replace(/-/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => CHIFFRES[t] ?? t);
}

function levenshtein(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Similarité de deux jetons : 1 si égaux ; 0,8 si proches (même initiale, ≥ 2 lettres, Levenshtein ≤ 40 %) ; sinon 0. */
export function similarite(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2 || a[0] !== b[0]) return 0;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length) >= 0.6 ? 0.8 : 0;
}

/**
 * Alignement global (Needleman-Wunsch) de deux suites de jetons. Rend { score, paires: [[i|null, j|null], ...] }.
 * Correspondance = +similarité, trou = -0,4, substitution sans similarité = -0,6.
 */
export function aligner(a, b) {
  const TROU = -0.4, SUBST = -0.6;
  const n = a.length, m = b.length;
  const S = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const P = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1)); // 1 diag, 2 haut, 3 gauche
  for (let i = 1; i <= n; i++) (S[i][0] = i * TROU), (P[i][0] = 2);
  for (let j = 1; j <= m; j++) (S[0][j] = j * TROU), (P[0][j] = 3);
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const s = similarite(a[i - 1], b[j - 1]);
      const diag = S[i - 1][j - 1] + (s > 0 ? s : SUBST);
      const haut = S[i - 1][j] + TROU;
      const gauche = S[i][j - 1] + TROU;
      if (diag >= haut && diag >= gauche) (S[i][j] = diag), (P[i][j] = 1);
      else if (haut >= gauche) (S[i][j] = haut), (P[i][j] = 2);
      else (S[i][j] = gauche), (P[i][j] = 3);
    }
  }
  const paires = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (P[i][j] === 1) (paires.push([i - 1, j - 1]), i--, j--);
    else if (P[i][j] === 2) (paires.push([i - 1, null]), i--);
    else (paires.push([null, j - 1]), j--);
  }
  return { score: S[n][m], paires: paires.reverse() };
}

// --- Prises ---

/** Jetons de la transcription, chacun rattaché à son mot (index). */
export function jetonsTranscription(mots) {
  const out = [];
  mots.forEach((w, k) => { for (const t of jetons(w.mot)) out.push({ t, mot: k }); });
  return out;
}

/** Correspondances d'une fenêtre de mots de la transcription [d, f] avec une ligne : couverture, précision, extrémités. */
export function evaluerFenetre(tokLigne, tokMots) {
  const { paires } = aligner(tokLigne, tokMots.map((x) => x.t));
  let couverts = 0;
  const lignesCouvertes = new Set();
  for (const [i, j] of paires) if (i !== null && j !== null && similarite(tokLigne[i], tokMots[j].t) > 0) (couverts++, lignesCouvertes.add(i));
  const n = tokLigne.length;
  const couverture = couverts / n;
  const precision = couverts / Math.max(1, tokMots.length);
  const f1 = couverture + precision ? (2 * couverture * precision) / (couverture + precision) : 0;
  const debutOk = lignesCouvertes.has(0) || lignesCouvertes.has(1);
  const finOk = lignesCouvertes.has(n - 1) || lignesCouvertes.has(n - 2);
  return { couverture, precision, f1, debutOk, finOk };
}

/**
 * Prises candidates de chaque ligne : toutes les fenêtres de mots qui s'alignent bien (F1 ≥ seuil), puis attribution
 * gloutonne sans recouvrement (meilleur F1 d'abord, toutes lignes confondues). Rend, par ligne, ses prises dans l'ordre.
 */
export function trouverPrises(lignes, mots, { seuil = 0.55 } = {}) {
  const candidats = [];
  lignes.forEach((ligne, li) => {
    const tl = jetons(ligne);
    const n = tl.length;
    for (let d = 0; d < mots.length; d++) {
      const amorce = jetons(mots[d].mot)[0];
      if (!tl.slice(0, 3).some((t) => similarite(t, amorce) > 0)) continue; // une prise commence par un des 3 premiers mots
      for (let f = d; f < mots.length && f - d < n * 2 + 2; f++) {
        const tok = jetonsTranscription(mots.slice(d, f + 1));
        if (tok.length < n * 0.4) continue;
        const ev = evaluerFenetre(tl, tok);
        if (ev.f1 >= seuil) candidats.push({ ligne: li, d, f, ...ev });
      }
    }
  });
  candidats.sort((a, b) => b.f1 - a.f1 || b.f - b.d - (a.f - a.d));
  const pris = new Array(mots.length).fill(false);
  const parLigne = lignes.map(() => []);
  for (const c of candidats) {
    let libre = true;
    for (let k = c.d; k <= c.f; k++) if (pris[k]) { libre = false; break; }
    if (!libre) continue;
    for (let k = c.d; k <= c.f; k++) pris[k] = true;
    parLigne[c.ligne].push(c);
  }
  for (const p of parLigne) p.sort((a, b) => a.d - b.d);
  return parLigne;
}

/**
 * Pauses internes d'une prise : silences mesurés (ffmpeg) entièrement compris dans [debut, fin] et écarts entre mots
 * (Whisper) quand aucun silence ne les recouvre. Rend [{ debut, fin, duree }].
 */
export function pausesInternes({ debut, fin }, silences, mots) {
  const out = silences.filter((s) => s.debut > debut && s.fin < fin).map((s) => ({ debut: s.debut, fin: s.fin, duree: s.fin - s.debut }));
  for (let k = 1; k < mots.length; k++) {
    const g = { debut: mots[k - 1].fin, fin: mots[k].debut };
    if (g.fin - g.debut > 0.8 && !out.some((s) => s.debut < g.fin && s.fin > g.debut)) out.push({ ...g, duree: g.fin - g.debut });
  }
  return out.sort((a, b) => a.debut - b.debut);
}

/** Bornes d'une prise, recalées sur les silences mesurés (Whisper étire souvent la fin des mots). */
export function bornes(motsPrise, silences, { avant = 0.08, apres = 0.12 } = {}) {
  let debut = motsPrise[0].debut;
  let fin = motsPrise.at(-1).fin;
  // Début : si un silence finit juste avant le 1er mot, on démarre à sa fin (la parole y commence vraiment)
  const sAvant = silences.find((s) => s.fin <= debut + 0.15 && s.fin >= debut - 0.6);
  debut = Math.max(0, (sAvant ? Math.min(sAvant.fin, debut) : debut) - avant);
  // Fin : si un silence commence peu après le dernier mot (ou pendant sa fin étirée), on coupe à son début
  const sApres = silences.find((s) => s.debut >= motsPrise.at(-1).debut && s.debut <= fin + 0.4);
  fin = (sApres ? Math.min(sApres.debut, fin) : fin) + apres;
  return { debut: Math.round(debut * 100) / 100, fin: Math.round(fin * 100) / 100 };
}

// --- Coupe à l'énergie (enveloppe en dB par pas de 10 ms) ---
// Le micro (DJI) débruite : plancher vers −65 dB, respirations vers −60 à −50 dB, voix au-dessus de −42 dB. Couper sur
// la voix elle-même (et non sur la fin d'un silence, qui laisse passer l'inspiration d'avant la phrase) enlève les
// respirations en début de phrase et entre deux phrases.

export const PAS_ENVELOPPE = 0.01;

/** Enveloppe en dB (fenêtres de 10 ms) d'échantillons PCM 16 bits. */
export function enveloppe(echantillons, frequence = 16000) {
  const win = Math.round(frequence * PAS_ENVELOPPE);
  const db = [];
  for (let i = 0; i + win <= echantillons.length; i += win) {
    let a = 0;
    for (let k = 0; k < win; k++) a += echantillons[i + k] * echantillons[i + k];
    db.push(10 * Math.log10(a / win / 32768 / 32768 + 1e-12));
  }
  return db;
}

const indice = (t) => Math.max(0, Math.round(t / PAS_ENVELOPPE));
const r2b = (x) => Math.round(x * 100) / 100;

/** Suites de fenêtres au-dessus de `seuil` entre deux indices, réunies quand moins de `ecart` s les sépare : [[début, fin]]. */
function ilots(db, d, f, seuil, ecart) {
  const r = [];
  for (let k = d; k <= f; k++) {
    if (!(db[k] >= seuil)) continue;
    if (r.length && k - r.at(-1)[1] <= ecart / PAS_ENVELOPPE) r.at(-1)[1] = k;
    else r.push([k, k]);
  }
  return r;
}

/**
 * Bornes d'une prise sur la voix : début = 1re fenêtre ≥ `seuilVoix` dans [1er mot − 0,5 s, 1er mot + 0,3 s], moins
 * `avant` ; fin = dernière fenêtre ≥ `seuilFin` dans [début du dernier mot, sa fin + 0,6 s], plus `apres` (les fins de mot
 * douces, « reviens-y », passent sous le seuil de la voix : on les garde).
 *
 * Whisper étire parfois un mot jusqu'au début du suivant, ou date celui-ci en retard : la recherche attrape alors la phrase
 * voisine, qui serait entendue deux fois. `suivant` (début du mot d'après la prise) borne la recherche, et un bout de
 * voix collé au bord, séparé du mot par un silence, appartient à la phrase voisine : on le laisse.
 */
export function bornesVoix(db, motsPrise, { seuilVoix = -42, seuilFin = -50, avant = 0.06, apres = 0.22, suivant = Infinity } = {}) {
  const t0 = motsPrise[0].debut;
  let d = indice(t0 - 0.5);
  if (d > 0 && db[d] >= seuilVoix) {
    const apresVoisine = ilots(db, d, indice(t0 + 0.3), seuilVoix, 0.08)[1];
    d = apresVoisine ? apresVoisine[0] : indice(t0);
  }
  while (d < indice(t0 + 0.3) && !(db[d] >= seuilVoix)) d++;
  const derniere = motsPrise.at(-1);
  const limite = Math.max(indice(derniere.debut) + 1, indice(Math.min(derniere.fin + 0.6, suivant)));
  // Un souffle isolé après le mot dépasse le seuil de fin sans jamais atteindre celui de la voix : il ne compte pas
  const voix = ilots(db, indice(derniere.debut), limite, seuilFin, 0.3).filter(([a, b], k) => k === 0 || Math.max(...db.slice(a, b + 1)) >= seuilVoix);
  if (voix.length > 1 && limite - voix.at(-1)[1] <= 3) voix.pop();
  const f = voix.at(-1)?.[1] ?? indice(derniere.debut);
  return { debut: r2b(Math.max(0, d * PAS_ENVELOPPE - avant)), fin: r2b(f * PAS_ENVELOPPE + apres) };
}

/**
 * Pauses à raccourcir dans une prise : les trous de voix (fenêtres < `seuilVoix`) de plus de `pauseMin` s. Chaque pause
 * est réduite à `garde` s (une queue de `queue` s après la voix, puis `avant` s avant la reprise) : la respiration du
 * milieu disparaît. Rend [{ debut, fin, duree }] = la partie COUPÉE.
 */
export function pausesVoix(db, { debut, fin }, { seuilVoix = -42, pauseMin = 0.35, queue = 0.14, avant = 0.08 } = {}) {
  const coupes = [];
  let k = indice(debut);
  const kf = indice(fin);
  while (k < kf && !(db[k] >= seuilVoix)) k++;
  while (k < kf) {
    if (db[k] >= seuilVoix) { k++; continue; }
    let j = k;
    while (j < kf && !(db[j] >= seuilVoix)) j++;
    if (j >= kf) break; // fin de prise : la traîne est gérée par bornesVoix
    const trou = (j - k) * PAS_ENVELOPPE;
    if (trou >= pauseMin) {
      const c = { debut: r2b(k * PAS_ENVELOPPE + queue), fin: r2b(j * PAS_ENVELOPPE - avant) };
      if (c.fin > c.debut) coupes.push({ ...c, duree: r2b(c.fin - c.debut) });
    }
    k = j;
  }
  return coupes;
}

/** Segments gardés : la prise moins les parties coupées. */
export function retirer({ debut, fin }, coupes) {
  const segments = [];
  let c = debut;
  for (const p of coupes) {
    if (p.debut > c) segments.push({ debut: c, fin: p.debut });
    c = p.fin;
  }
  segments.push({ debut: c, fin });
  return segments;
}

/**
 * Segments gardés d'une prise : la prise entière moins ses pauses internes trop longues (respirations, hésitations),
 * chacune ramenée à `pauseGardee` s. Rend [{ debut, fin }] et la liste des coupes.
 */
export function segmenter({ debut, fin }, pauses, { pauseMax = 0.45, pauseGardee = 0.2 } = {}) {
  const coupes = pauses.filter((p) => p.duree > pauseMax);
  const segments = [];
  let curseur = debut;
  for (const p of coupes) {
    const garde = pauseGardee / 2;
    segments.push({ debut: curseur, fin: Math.round((p.debut + garde) * 100) / 100 });
    curseur = Math.round((p.fin - garde) * 100) / 100;
  }
  segments.push({ debut: curseur, fin });
  return { segments, coupes };
}

/** Whisper écrit « tu as » ce qu'on dit « t'as » : quand le script porte l'élision et pas la forme longue, elle fait foi. */
function recollerElisions(ligne, mots) {
  const script = ` ${ligne.toLowerCase().replace(/’/g, "'")}`;
  const r = [];
  for (const m of mots) {
    const avant = r.at(-1);
    const court = `t'${m.mot.toLowerCase().replace(/[^\p{L}]+$/u, "")}`;
    if (avant && /^tu$/i.test(avant.mot) && script.includes(` ${court}`) && !script.includes(` tu ${court.slice(2)}`)) r[r.length - 1] = { mot: `${avant.mot[0]}'${m.mot}`, debut: avant.debut, fin: m.fin };
    else r.push(m);
  }
  return r;
}

/**
 * Texte à afficher pour la prise retenue (« la prise fait foi ») : chaque mot dit est rattaché au mot du script qu'il
 * réalise (orthographe et ponctuation du script) ; un mot dit absent du script est gardé tel qu'il est dit ; un mot du
 * script non dit disparaît. `corrections` : { « motDit » : « forme écrite » } pour les erreurs de transcription connues
 * (noms propres). Rend [{ mot, debut, fin, source: "script"|"dit"|"correction" }].
 */
export function texteDit(ligne, dits, corrections = {}, nomsPropres = []) {
  const motsPrise = recollerElisions(ligne, dits);
  // Ponctuation détachée (« bien ? », « enregistrement : ») rattachée au mot d'avant, avec une espace insécable
  const motsScript = [];
  for (const w of ligne.split(/\s+/).filter(Boolean)) {
    if (/^[?!:;»]+$/.test(w) && motsScript.length) motsScript[motsScript.length - 1] += ` ${w}`;
    else motsScript.push(w);
  }
  const tokScript = [];
  motsScript.forEach((w, k) => { for (const t of jetons(w)) tokScript.push({ t, mot: k }); });
  const tokDit = jetonsTranscription(motsPrise);
  const { paires } = aligner(tokScript.map((x) => x.t), tokDit.map((x) => x.t));
  // Pour chaque mot dit : les mots du script auxquels TOUS ses jetons se rattachent
  const rattache = motsPrise.map(() => ({ jetons: 0, script: new Set(), ok: 0 }));
  tokDit.forEach((x) => rattache[x.mot].jetons++);
  for (const [i, j] of paires) {
    if (j === null) continue;
    if (i !== null && similarite(tokScript[i].t, tokDit[j].t) > 0) {
      rattache[tokDit[j].mot].ok++;
      rattache[tokDit[j].mot].script.add(tokScript[i].mot);
    }
  }
  const out = [];
  const dejaEcrits = new Set();
  motsPrise.forEach((w, k) => {
    const r = rattache[k];
    const brut = w.mot.trim();
    const cle = brut.toLowerCase().replace(/[.,;:!?…]+$/, "");
    if (corrections[cle]) return out.push({ mot: corrections[cle] + (brut.match(/[.,;:!?…]+$/)?.[0] ?? ""), debut: w.debut, fin: w.fin, source: "correction" });
    if (r.jetons && r.ok === r.jetons && r.script.size === 1) {
      const s = [...r.script][0];
      // Forme écrite du script seulement si c'est bien le même mot (à l'accord près : question/questions) ; sinon le mot
      // dit fait foi (« faire » dit pour « fais » écrit)
      const a = jetons(brut).join(""), b = jetons(motsScript[s]).join("");
      const memeMot = a === b || (a.length >= 3 && (b === `${a}s` || a === `${b}s` || b === `${a}e` || a === `${b}e` || b === `${a}x`));
      if (memeMot) {
        if (dejaEcrits.has(s)) return; // un mot du script déjà écrit (deux mots dits pour un écrit) : on ne le double pas
        dejaEcrits.add(s);
        return out.push({ mot: motsScript[s], debut: w.debut, fin: w.fin, source: "script" });
      }
    }
    out.push({ mot: brut, debut: w.debut, fin: w.fin, source: "dit" });
  });
  // Casse : majuscule en début de ligne et après une fin de phrase ; minuscule ailleurs, sauf noms propres
  const propre = (m) => nomsPropres.some((n) => m.replace(/[^\p{L}]/gu, "").toLowerCase().startsWith(n.toLowerCase()));
  out.forEach((w, k) => {
    const debutPhrase = k === 0 || /[.?!…]\s*$/.test(out[k - 1].mot);
    if (debutPhrase) w.mot = w.mot.charAt(0).toLocaleUpperCase("fr-FR") + w.mot.slice(1);
    else if (!propre(w.mot)) w.mot = w.mot.charAt(0).toLocaleLowerCase("fr-FR") + w.mot.slice(1);
  });
  return out;
}
