// carrousels/selection.mjs
// Choix de l'image d'une slide, sans appel réseau ni modèle : recherche, tri, choix final et nouveaux tours sont
// fournis par l'appelant (carrousel.mjs), ce qui rend la règle testable.
//
// Règle (config.json, section images) :
// - les premières slides (couverture et slide 2) partent d'une trentaine de candidates : un premier tri, puis un
//   choix final sur les finalistes, vus en grand ; les autres slides n'ont qu'un classement, sur moins d'images ;
// - la note retenue doit atteindre `noteMin`. En dessous : nouvelles requêtes, `toursMax` tours au plus. Si ça ne
//   suffit toujours pas, la meilleure image est gardée et la slide est marquée « à revoir », jamais acceptée en silence ;
// - l'orientation demandée aux banques suit la place réelle de l'image (encart presque carré du type science).

/** Vrai pour les slides qui ont droit à la recherche large et au choix final (couverture et slide 2 par défaut). */
export const estPremiere = (index, config) => index < (config.images.premieres?.nombre ?? 0);

/** Orientation demandée aux banques pour cette slide : par gabarit et par type de slide, puis le défaut. */
export function orientationPour(config, gabarit, slide) {
  const o = config.images.orientation;
  if (typeof o === "string") return o;
  const g = o[gabarit] || {};
  return g[slide.type] || g.defaut || o.defaut || "portrait";
}

/** Meilleure note des candidates notées (null si aucune). */
const meilleure = (candidates) =>
  candidates.filter((c) => c.note != null).sort((a, b) => b.note - a.note)[0] || null;

/**
 * Choisit l'image d'une slide.
 * @param recherche { requetes, commons } : les requêtes de départ de la slide.
 * @param deps.sources   facultatif : les banques dans l'ordre de la cascade
 * @param deps.chercher  async ({ requetes, commons }, { plafond, orientation, tour, source, premiereSource }) → candidates
 * @param deps.classer   async (candidates, { etape: "tri" | "final" | "simple" }) → { ordre, notes: Map<id,{note,raison}> }
 * @param deps.relancer  async (essais) → { requetes, commons } : de nouvelles requêtes, ou des listes vides pour arrêter
 * @returns { candidates (notées, la meilleure en tête), choisie, note, aRevoir, tours }
 */
export async function choisirImageSlide({ slide, index, gabarit, config, recherche }, deps) {
  const I = config.images;
  const premiere = estPremiere(index, config);
  const plafond = premiere ? I.premieres.candidates : I.candidatesParSlide;
  const orientation = orientationPour(config, gabarit, slide);
  const vues = new Map(); // id → candidate notée, tous tours confondus
  const essais = [];
  let courante = recherche;
  let tours = 0;

  // Cascade : à chaque jeu de requêtes, les sources dans l'ordre (`deps.sources`, une seule recherche mêlée sinon) ;
  // on s'arrête dès qu'une image atteint la note minimale. Puis, s'il le faut, de nouvelles requêtes.
  const sources = deps.sources?.length ? deps.sources : [null];
  let atteint = false;
  for (let tour = 0; tour <= I.toursMax && !atteint; tour++) {
    tours = tour + 1;
    for (const [k, source] of sources.entries()) {
      const pool = (await deps.chercher(courante, { plafond, orientation, tour, source, premiereSource: k === 0 })).filter((c) => !vues.has(c.id));
      if (pool.length) {
        let finalistes = pool;
        const notesTri = new Map();
        if (premiere && pool.length > I.premieres.finalistes) {
          const tri = await deps.classer(pool, { etape: "tri" });
          for (const [id, n] of tri.notes) notesTri.set(id, n);
          finalistes = tri.ordre.slice(0, I.premieres.finalistes);
          for (const c of tri.ordre.slice(I.premieres.finalistes)) {
            vues.set(c.id, { ...c, note: null, noteTri: notesTri.get(c.id)?.note ?? null, raison: notesTri.get(c.id)?.raison || "" });
          }
        }
        const final = await deps.classer(finalistes, { etape: premiere ? "final" : "simple" });
        for (const c of final.ordre) {
          const n = final.notes.get(c.id);
          vues.set(c.id, { ...c, note: n?.note ?? null, noteTri: notesTri.get(c.id)?.note ?? null, raison: n?.raison || "" });
        }
      }
      const top = meilleure([...vues.values()]);
      essais.push({ ...courante, source, meilleure: top ? { note: top.note, raison: top.raison } : null, trouvees: pool.length });
      if (top && top.note >= I.noteMin) { atteint = true; break; }
    }
    if (atteint || tour === I.toursMax) break;
    courante = await deps.relancer(essais);
    if (!courante?.requetes?.length && !courante?.commons?.length) break;
  }

  // Ordre rendu : les candidates notées au choix final, de la meilleure à la moins bonne, puis celles écartées au tri.
  const toutes = [...vues.values()];
  const notees = toutes.filter((c) => c.note != null).sort((a, b) => b.note - a.note);
  const triees = toutes.filter((c) => c.note == null).sort((a, b) => (b.noteTri ?? -1) - (a.noteTri ?? -1));
  const candidates = [...notees, ...triees];
  const top = notees[0] || null;
  const aRevoir = !top
    ? "aucune image trouvée"
    : top.note < I.noteMin
      ? `meilleure note ${top.note}/10 après ${tours} tour(s), sous le seuil de ${I.noteMin} : ${top.raison}`
      : null;
  return { candidates, choisie: top?.id || null, note: top?.note ?? null, aRevoir, tours, essais };
}
