import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { couleurs, courbe, FPS, polices } from "../da";

export type MotTitre = { texte: string; t: number; accent?: boolean };

/**
 * Titre d'ouverture mot par mot (réf. V3 0:00–2:97) : capitales très larges et très grasses, une ligne par groupe,
 * centrées ; relief « 3D » comme V3 (extrusion sombre et nette vers le bas à droite + ombre douce) ; blanc, les mots
 * marqués en accent (bleu Kairn profond, ou clair avec `accentClair` sur un fond sombre comme le sweat). Chaque mot claque à l'instant où il est dit :
 * il arrive à ×1,3 et se pose en 4 images (courbe unique, sans rebond). Tout disparaît d'un coup à `fin`.
 * `t`/`fin` en secondes depuis le début de la composition ; `y` = haut du bloc.
 */
export const TitreOuverture: React.FC<{ mots: MotTitre[]; fin: number; y?: number; taille?: number; accentClair?: boolean }> = ({ mots, fin, y = 940, taille = 92, accentClair = false }) => {
  const s = useCurrentFrame() / FPS;
  if (s >= fin) return null;
  return (
    <div style={{ position: "absolute", left: 30, right: 30, top: y, textAlign: "center" }}>
      {mots.map((m, k) => {
        const p = interpolate(s, [m.t, m.t + 4 / FPS], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
        return (
          <div
            key={k}
            style={{
              visibility: s >= m.t ? "visible" : "hidden",
              opacity: Math.min(1, p * 2),
              transform: `scale(${1.3 - 0.3 * p})`,
              fontFamily: polices.titre,
              fontWeight: 900,
              fontSize: taille,
              lineHeight: 1.12,
              letterSpacing: "-0.01em",
              textTransform: "uppercase",
              whiteSpace: "nowrap",
              color: m.accent ? (accentClair ? couleurs.accentSurVideo : couleurs.accent) : couleurs.encre,
              textShadow: relief(m.accent && !accentClair),
            }}
          >
            {m.texte}
          </div>
        );
      })}
    </div>
  );
};

/** Extrusion : 7 couches décalées de 1 px vers le bas à droite (tranche sombre), puis une ombre douce portée. */
function relief(accent?: boolean): string {
  const tranche = accent ? "#0b1f4d" : "#0d2236";
  const couches = Array.from({ length: 7 }, (_, k) => `${k + 1}px ${k + 1}px 0 ${tranche}`);
  return [...couches, "10px 14px 18px rgba(0,0,0,0.38)"].join(", ");
}

/** Zoom de la prise qui avance d'un cran à chaque mot du titre (« punch-in »), en 4 images, jusqu'à `fin`. */
export function zoomTitre(s: number, mots: MotTitre[], fin: number, pas = 0.035): number {
  if (s >= fin) return 1;
  return mots.reduce((z, m, k) => (k === 0 ? z : z + pas * interpolate(s, [m.t, m.t + 4 / FPS], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe })), 1);
}
