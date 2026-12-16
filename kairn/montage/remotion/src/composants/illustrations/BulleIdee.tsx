import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { couleurs, courbe, FPS, polices } from "../../da";
import { largeurTexte } from "../../lib/mesure";

/**
 * Ligne 5 : l'idée apprise sort de la tête et file dans Kairn. Deux temps (secondes depuis le début de la séquence) :
 *  - `sortie` : la bulle (l'expression apprise) monte de derrière la tête jusqu'au-dessus d'elle en 400 ms — rendue
 *    sous la personne détourée (mode "derriere", voir DerriereLaTete) ;
 *  - `vol` → `arrivee` : rendue au premier plan (mode "devant"), elle rétrécit et plonge jusqu'au champ du dépôt
 *    (`cible`), où elle s'efface pile quand la phrase apparaît dans le champ.
 * Les deux modes se relaient à `vol` : à cet instant la bulle est entièrement au-dessus de la tête, le relais ne se voit pas.
 */
export const BulleIdee: React.FC<{
  mode: "derriere" | "devant";
  sortie: number;
  vol: number;
  arrivee: number;
  cx?: number;
  cy?: number;
  cible?: { x: number; y: number };
  /** L'idée, et ce qu'elle veut dire (absent : la bulle tient en une ligne). */
  titre?: string;
  sous?: string;
}> = ({ mode, sortie, vol, arrivee, cx = 540, cy = 230, cible = { x: 540, y: 575 }, titre = "« I'm rooting for you »", sous = "= je te soutiens" }) => {
  const s = useCurrentFrame() / FPS;
  if (s < sortie || s >= arrivee + 0.08) return null;
  if (mode === "derriere" && s >= vol) return null;
  if (mode === "devant" && s < vol) return null;
  const monte = interpolate(s, [sortie, sortie + 0.4], [0, 1], { extrapolateRight: "clamp", easing: courbe });
  const v = interpolate(s, [vol, arrivee], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (x) => x * x * (3 - 2 * x) });
  const efface = interpolate(s, [arrivee - 0.04, arrivee + 0.06], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const x = cx + (cible.x - cx) * v;
  const y = cy + 260 * (1 - monte) + (cible.y - cy) * v;
  const echelle = (0.85 + 0.15 * monte) * (1 - 0.62 * v);
  return (
    <div
      style={{
        position: "absolute",
        left: x - 380,
        top: y - 110,
        width: 760,
        height: 220,
        borderRadius: 44,
        background: couleurs.papier,
        boxShadow: "0 0 0 2px rgba(255,255,255,0.6), 0 24px 60px rgba(0,0,0,0.4)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        transform: `scale(${echelle})`,
        opacity: efface,
      }}
    >
      <div style={{ fontFamily: polices.texte, fontWeight: 900, fontSize: Math.min(58, Math.floor((690 / largeurTexte(titre, `900 100px ${polices.texte}`)) * 100)), letterSpacing: "-0.02em", color: couleurs.nuit, whiteSpace: "nowrap" }}>{titre}</div>
      {sous && <div style={{ fontFamily: polices.texte, fontWeight: 700, fontSize: 44, letterSpacing: "-0.01em", color: couleurs.accent, marginTop: 6, whiteSpace: "nowrap" }}>{sous}</div>}
    </div>
  );
};
