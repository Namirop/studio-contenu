import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { courbe, FPS } from "../da";

/**
 * Apparition commune des illustrations : fondu + glissement de 12 px vers le haut en 280 ms (courbe unique), sortie en
 * fondu de 200 ms. `debut`/`fin` en secondes depuis le début de la séquence parente.
 */
export const Apparition: React.FC<{ debut: number; fin: number; children: React.ReactNode }> = ({ debut, fin, children }) => {
  const s = useCurrentFrame() / FPS;
  if (s < debut || s >= fin) return null;
  const e = interpolate(s, [debut, debut + 0.28], [0, 1], { extrapolateRight: "clamp", easing: courbe });
  const sortie = interpolate(s, [fin - 0.2, fin], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
  return <div style={{ position: "absolute", inset: 0, opacity: e * sortie, transform: `translateY(${(1 - e) * 12}px)` }}>{children}</div>;
};

/** Verre sombre partagé (pastilles, cartes) : lisible sur le plafond clair comme sur le sweat. */
export const verreSombre: React.CSSProperties = {
  background: "linear-gradient(180deg, rgba(13,34,54,0.86) 0%, rgba(4,11,20,0.86) 100%)",
  boxShadow: "inset 0 1.5px 0 rgba(255,255,255,0.08), 0 0 0 1.5px rgba(255,255,255,0.12), 0 18px 44px rgba(0,0,0,0.38)",
};
