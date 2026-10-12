import React from "react";
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from "remotion";
import { courbe, ecranCoupe, FPS, H, W } from "../da";
import { FondProfond } from "./FondProfond";
import { Prise } from "./Prise";

/**
 * Écran coupé (réf. V1 39–44 s, V4 12 s) : contenu en haut sur fond profond, la prise en carte arrondie en bas.
 * Entrée : le plan plein écran se réduit et descend jusqu'à la carte (13 images, courbe unique) ; sortie : l'inverse,
 * terminée pile à `fin`. `debut`/`fin` en secondes depuis le début de la composition.
 * `cadrage` : décalage vertical de la prise dans la carte (px, négatif = on remonte l'image pour garder la tête) ;
 * `zoom` et `centreX` (abscisse du visage dans le rush, 0–1) : recadrage serré sur le visage dans la carte.
 */
/** Progression 0 (plein écran) → 1 (écran coupé) à l'instant `s` ; partagée avec les sous-titres qui suivent la carte. */
export function progressionEcranCoupe(s: number, debut: number, fin: number): number {
  const d = ecranCoupe.transitionImages / FPS;
  const entree = interpolate(s, [debut, debut + d], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
  const sortie = interpolate(s, [fin - d, fin], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
  return Math.min(entree, 1 - sortie);
}

export const EcranCoupe: React.FC<{
  video: string;
  decalage: number;
  debut: number;
  fin: number;
  cadrage?: number;
  zoom?: number;
  centreX?: number;
  children?: React.ReactNode;
}> = ({ video, decalage, debut, fin, cadrage = -400, zoom = 1.15, centreX = 0.43, children }) => {
  const s = useCurrentFrame() / FPS;
  const p = progressionEcranCoupe(s, debut, fin);

  const { marge, haut, rayon } = ecranCoupe;
  const x = marge * p;
  const y = haut * p;
  const w = W - 2 * marge * p;
  const h = H - (haut + marge) * p;
  // Dans la carte, la prise est zoomée (×1,15) et recentrée sur le visage (réf. V1 : visage serré dans la carte)
  const largeurPrise = w * (1 + (zoom - 1) * p);
  const decalagePrise = cadrage * p;
  const decalageX = (w / 2 - centreX * largeurPrise) * p;

  return (
    <AbsoluteFill>
      {p > 0 && <FondProfond />}
      {p > 0 && (
        <Sequence from={Math.round(debut * FPS)} durationInFrames={Math.max(1, Math.round((fin - debut) * FPS))} layout="none">
          <AbsoluteFill style={{ opacity: Math.min(1, p * 1.2) }}>{children}</AbsoluteFill>
        </Sequence>
      )}
      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          width: w,
          height: h,
          borderRadius: rayon * p,
          overflow: "hidden",
          boxShadow: p > 0 ? `0 0 0 ${1.5 * p}px rgba(255,255,255,0.16), 0 -20px 60px rgba(0,0,0,${0.5 * p})` : undefined,
        }}
      >
        <div style={{ position: "absolute", left: decalageX, top: decalagePrise, width: largeurPrise, height: (largeurPrise * H) / W }}>
          <Prise video={video} decalage={decalage} />
        </div>
      </div>
    </AbsoluteFill>
  );
};
