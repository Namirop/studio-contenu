// Mouvements de caméra par image, repris de VoixOffBD (src/lib/camera.ts, cameraPlan.ts) :
// zoom avant / arrière (1,00 ↔ 1,08), panoramiques à zoom fixe (1,06) dans la marge disponible,
// plus un zoom avec glissé en diagonale. Jamais deux fois le même mouvement d'affilée.
// Fonctions pures (testées dans mouvements.test.mjs).

export const NOMS = {
  "zoom-avant": "zoom avant",
  "zoom-arriere": "zoom arrière",
  "pan-gd": "panoramique gauche→droite",
  "pan-dg": "panoramique droite→gauche",
  "pan-hb": "panoramique haut→bas",
  "pan-bh": "panoramique bas→haut",
  diagonale: "zoom + glissé en diagonale",
  "zoom-visage": "zoom lent vers le visage",
};

/**
 * Dernière image d'une vidéo (la question) : zoom lent de 1 à cfg.zoomVisage (~1,30) vers le visage de la pie
 * (atelier pie, 06/10/2026 : remplace le plan taille, qu'aucun modèle ne respectait). La fenêtre finale est placée
 * pour ramener le visage au plus près du centre, sans sortir de l'image. Pur.
 */
export function zoomVisage(visage, cfg) {
  const z = cfg.zoomVisage ?? 1.3;
  const f = (c) => borner((c - 0.5 / z) / (1 - 1 / z), 0, 1);
  return { type: "zoom-visage", z0: 1, z1: z, fx0: f(visage.x), fx1: f(visage.x), fy0: f(visage.y), fy1: f(visage.y) };
}

const borner = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Un mouvement = zoom de z0 à z1 et position de la fenêtre de fx0,fy0 à fx1,fy1 (0 = bord
 * gauche/haut de la marge, 1 = bord droit/bas ; fx = cx garde le point cx immobile pendant un zoom).
 * `interet` : point d'intérêt de l'image (0..1), qui oriente le sens quand il est net.
 */
export function mouvement(type, { cfg, interet = { x: 0.5, y: 0.5 }, origine = 0.5 }) {
  const { zoomDe, zoomA, panZoom, decentrage } = cfg;
  const ox = borner(interet.x, 0.25, 0.75);
  const oy = borner(interet.y, 0.3, 0.7);
  switch (type) {
    case "zoom-avant":
      return { type, z0: zoomDe, z1: zoomA, fx0: ox, fx1: ox, fy0: oy, fy1: oy };
    case "zoom-arriere":
      return { type, z0: zoomA, z1: zoomDe, fx0: ox, fx1: ox, fy0: oy, fy1: oy };
    case "pan-gd":
      return { type, z0: panZoom, z1: panZoom, fx0: 0, fx1: 1, fy0: 0.5, fy1: 0.5 };
    case "pan-dg":
      return { type, z0: panZoom, z1: panZoom, fx0: 1, fx1: 0, fy0: 0.5, fy1: 0.5 };
    case "pan-hb":
      return { type, z0: panZoom, z1: panZoom, fx0: 0.5, fx1: 0.5, fy0: 0, fy1: 1 };
    case "pan-bh":
      return { type, z0: panZoom, z1: panZoom, fx0: 0.5, fx1: 0.5, fy0: 1, fy1: 0 };
    case "diagonale": {
      // Glisse vers le point d'intérêt (ou vers un coin alterné s'il est centré) en zoomant
      const sx = Math.abs(interet.x - 0.5) > decentrage ? Math.sign(interet.x - 0.5) : origine < 0.5 ? -1 : 1;
      const sy = Math.abs(interet.y - 0.5) > decentrage ? Math.sign(interet.y - 0.5) : 1;
      return { type, z0: zoomDe, z1: zoomA, fx0: 0.5 - 0.35 * sx, fx1: 0.5 + 0.35 * sx, fy0: 0.5 - 0.35 * sy, fy1: 0.5 + 0.35 * sy };
    }
    default:
      throw new Error(`mouvement inconnu : ${type}`);
  }
}

/**
 * Plan des mouvements : familles en rotation (zoom avant, panoramique horizontal, zoom arrière,
 * panoramique vertical, diagonale), sens des panoramiques vers le point d'intérêt quand il est
 * décentré (sinon alterné). Jamais deux fois le même mouvement d'affilée.
 */
export function planifier(interets, cfg) {
  const familles = ["zoom-avant", "pan-h", "zoom-arriere", "pan-v", "diagonale"];
  const plan = [];
  let dernierH = "pan-dg";
  let dernierV = "pan-bh";
  interets.forEach((it, i) => {
    let famille = familles[i % familles.length];
    let type;
    if (famille === "pan-h") {
      const d = it.x - 0.5;
      type = Math.abs(d) > cfg.decentrage ? (d > 0 ? "pan-gd" : "pan-dg") : dernierH === "pan-gd" ? "pan-dg" : "pan-gd";
      dernierH = type;
    } else if (famille === "pan-v") {
      const d = it.y - 0.5;
      type = Math.abs(d) > cfg.decentrage ? (d > 0 ? "pan-hb" : "pan-bh") : dernierV === "pan-hb" ? "pan-bh" : "pan-hb";
      dernierV = type;
    } else type = famille;
    if (plan.length && plan.at(-1).type === type) type = type === "zoom-avant" ? "zoom-arriere" : "zoom-avant";
    plan.push(mouvement(type, { cfg, interet: it, origine: i % 2 }));
  });
  return plan;
}

/**
 * Point d'intérêt d'une image à partir d'une carte de contours en niveaux de gris (largeur × hauteur,
 * valeurs 0..255) : barycentre des contours les plus marqués (au-dessus de la médiane), bords exclus.
 */
export function pointInteret(pixels, largeur, hauteur) {
  const marge = 2;
  const vals = [];
  for (let y = marge; y < hauteur - marge; y++) for (let x = marge; x < largeur - marge; x++) vals.push(pixels[y * largeur + x]);
  const seuil = [...vals].sort((a, b) => a - b)[Math.floor(vals.length * 0.6)];
  let sx = 0;
  let sy = 0;
  let sp = 0;
  for (let y = marge; y < hauteur - marge; y++) {
    for (let x = marge; x < largeur - marge; x++) {
      const p = Math.max(0, pixels[y * largeur + x] - seuil);
      sx += p * (x + 0.5);
      sy += p * (y + 0.5);
      sp += p;
    }
  }
  if (!sp) return { x: 0.5, y: 0.5 };
  return { x: sx / sp / largeur, y: sy / sp / hauteur };
}

/**
 * Images en double (même fichier réutilisé, ex. plan B d'une scène ratée) : la répétition reçoit un mouvement
 * différent de l'original pour ne pas faire doublon — de préférence un zoom avant lent centré sur le visage
 * (tiers haut de l'image), sinon une diagonale, puis le premier type qui ne répète ni l'original ni ses voisins.
 * `cles` : empreinte du fichier de chaque image. Rend le plan corrigé et la liste des changements.
 */
export function differencierDoublons(plan, cles, interets, cfg) {
  const sortie = [...plan];
  const changes = [];
  const visage = (it) => ({ x: Math.min(0.7, Math.max(0.3, it.x)), y: 0.3 });
  cles.forEach((cle, i) => {
    const j = cles.indexOf(cle);
    if (j === i) return;
    const interdits = new Set([sortie[j].type, sortie[i - 1]?.type, sortie[i + 1]?.type]);
    const type = ["zoom-avant", "diagonale", "zoom-arriere", "pan-hb", "pan-bh", "pan-gd", "pan-dg"].find((t) => !interdits.has(t));
    sortie[i] = mouvement(type, { cfg, interet: type === "zoom-avant" || type === "diagonale" ? visage(interets[i]) : interets[i] });
    changes.push({ index: i, original: j, type });
  });
  return { plan: sortie, changes };
}
