/** Timeline montée d'une vidéo : séquence de segments du rush (derush/edl.json) et mots recalés sur le montage. */
export type Segment = { ligne: number; debut: number; fin: number };
export type Mot = { mot: string; debut: number; fin: number };
export type Edl = {
  source: string;
  sequence: Segment[];
  lignes: { numero: number; texte: string; mots: Mot[] }[];
  dureeMontee: number;
};

/** Début de chaque segment sur la timeline montée. */
export function placements(edl: Edl): (Segment & { t: number })[] {
  let t = 0;
  return edl.sequence.map((s) => {
    const p = { ...s, t };
    t += s.fin - s.debut;
    return p;
  });
}

/** Temps monté d'un instant du rush (null s'il a été coupé). */
export function versMontee(edl: Edl, tRush: number): number | null {
  for (const p of placements(edl)) if (tRush >= p.debut - 1e-3 && tRush <= p.fin + 1e-3) return p.t + (tRush - p.debut);
  return null;
}

/** Mots d'une ligne, en temps monté (les mots tombés dans une coupe sont rattachés au bord le plus proche). */
export function motsMontes(edl: Edl, ligne: number): Mot[] {
  const l = edl.lignes.find((x) => x.numero === ligne);
  if (!l) return [];
  const segs = placements(edl).filter((p) => p.ligne === ligne);
  const caler = (t: number) => {
    let mieux = segs[0].t;
    let ecart = Infinity;
    for (const p of segs) {
      const c = Math.min(Math.max(t, p.debut), p.fin);
      if (Math.abs(c - t) < ecart) { ecart = Math.abs(c - t); mieux = p.t + (c - p.debut); }
    }
    return mieux;
  };
  return l.mots.map((m) => ({ mot: m.mot, debut: caler(m.debut), fin: caler(m.fin) }));
}

export function bornesLigne(edl: Edl, ligne: number): { debut: number; fin: number } {
  const segs = placements(edl).filter((p) => p.ligne === ligne);
  const der = segs[segs.length - 1];
  return { debut: segs[0].t, fin: der.t + der.fin - der.debut };
}
