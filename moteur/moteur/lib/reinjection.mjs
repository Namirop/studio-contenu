// moteur/lib/reinjection.mjs
// Réinjection du texte parlé (Groq) dans la chronologie du Niveau 3 (fiche §5). Le modèle décrit ce
// qu'il « entend » (champ `entend`, gardé à part) ; le code y ajoute le verbatim Groq exact : chaque
// phrase transcrite est placée dans le segment de chronologie qui en contient la plus grande part
// (une phrase à cheval va dans un seul segment, celui du plus grand recouvrement). Pur, testable.

/** Recouvrement temporel (en secondes) entre une phrase [start,end] et un segment [debut_s,fin_s]. */
function recouvrement(phrase, seg) {
  const debut = Math.max(phrase.start ?? 0, seg.debut_s ?? 0);
  const fin = Math.min(phrase.end ?? phrase.start ?? 0, seg.fin_s ?? 0);
  return Math.max(0, fin - debut);
}

/**
 * Rend une copie de `chronologie` où chaque segment gagne un champ `verbatim` : le texte des phrases
 * Groq qui lui reviennent (dans l'ordre), le `entend` du modèle restant intact à côté. Une phrase de
 * durée nulle (start == end) est rattachée au segment qui contient son instant. Une phrase hors de
 * toute la chronologie est ignorée.
 */
export function reinjecterVerbatim(chronologie, transcription) {
  const parSeg = chronologie.map(() => []);
  for (const p of transcription ?? []) {
    let best = -1;
    let meilleur = 0;
    chronologie.forEach((seg, i) => {
      const ov = recouvrement(p, seg);
      if (ov > meilleur) {
        meilleur = ov;
        best = i;
      }
    });
    // Phrase de durée nulle (ou sans recouvrement mesurable) : rattachement par contenance de l'instant.
    if (best < 0) {
      const t = p.start ?? 0;
      best = chronologie.findIndex((seg) => (seg.debut_s ?? 0) <= t && t < (seg.fin_s ?? 0));
    }
    if (best >= 0) parSeg[best].push((p.text ?? "").trim());
  }
  return chronologie.map((seg, i) => ({ ...seg, verbatim: parSeg[i].filter(Boolean).join(" ").trim() }));
}
