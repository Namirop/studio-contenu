// moteur/lib/segments.mjs
// Segments fins d'une transcription. Whisper servi par OpenRouter rend des blocs d'environ trente secondes : l'accroche,
// la relance et la bascule d'une vidéo tombent alors toutes à 0 s. Le même appel rend aussi chaque mot avec sa seconde
// (video/analyser_video.py), sans surcoût : on recoupe les blocs en phrases à partir des mots. Pur.

/** Au-delà, un segment couvre plusieurs phrases. Nettement plus que PHRASE_DURE_S : un segment recoupé ne doit jamais l'atteindre. */
const SEGMENT_LONG_S = 15;
const PAUSE_S = 0.7;
const PHRASE_MAX_S = 8;
/** Sans aucune ponctuation ni pause, on coupe quand même. */
const PHRASE_DURE_S = 10;
/** Part des lettres que les mots doivent retrouver pour remplacer les segments : sinon le service a rendu des mots troués. */
const COUVERTURE_MIN = 0.85;

/** Une transcription a-t-elle un bloc de plusieurs phrases ? */
export const estGrossiere = (segments) => Boolean(segments?.some((s) => s.end - s.start > SEGMENT_LONG_S));

const lettres = (t) => (t.match(/[\p{L}\p{N}]/gu) ?? []).length;

/** `segments` [{ start, end, text }], `mots` [{ start, end, word }] (espace de tête gardée). Rend des segments. */
export function segmentsFins(segments, mots) {
  if (!mots?.length || !estGrossiere(segments)) return segments;
  // Un mot sans espace de tête prolonge le précédent (« n » + « 'est ») ; un service qui n'en met aucune rend des mots entiers.
  const colles = mots.some((m) => /^\s/.test(m.word));
  const debute = (m) => !colles || /^\s/.test(m.word);
  const out = [];
  let lot = [];
  const fermer = () => {
    const text = lot.map((m) => m.word).join(colles ? "" : " ").replace(/\s+/g, " ").trim();
    if (text) out.push({ start: lot[0].start, end: lot.at(-1).end, text });
    lot = [];
  };
  for (const m of mots) {
    const avant = lot.at(-1);
    if (avant && debute(m)) {
      const duree = avant.end - lot[0].start;
      if (/[.!?…]["»”]?\s*$/.test(avant.word) || m.start - avant.end >= PAUSE_S || (duree >= PHRASE_MAX_S && /[,;:]\s*$/.test(avant.word)) || duree >= PHRASE_DURE_S) fermer();
    }
    lot.push(m);
  }
  if (lot.length) fermer();
  const total = (xs) => xs.reduce((n, s) => n + lettres(s.text), 0);
  return total(out) >= total(segments) * COUVERTURE_MIN ? out : segments;
}
