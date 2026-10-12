import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { courbe, FPS } from "../da";

/**
 * Vraie capture d'écran Kairn (HD, deviceScaleFactor 3) posée en carte arrondie dans le haut d'un écran coupé (réf. V4
 * 12,6 s : visuel réel dans la moitié haute). `haut`/`bas` = bande de la capture gardée (px de la capture). Entrée :
 * fondu + défloutage en 6 images à partir de `debut` (secondes depuis le début de la séquence).
 */
export const CaptureKairn: React.FC<{ src: string; debut: number; haut: number; bas: number; largeurSource?: number; x?: number; y?: number; largeur?: number }> = ({
  src,
  debut,
  haut,
  bas,
  largeurSource = 1170,
  x = 110,
  y = 120,
  largeur = 860,
}) => {
  const s = useCurrentFrame() / FPS;
  if (s < debut) return null;
  const p = interpolate(s, [debut, debut + 6 / FPS], [0, 1], { extrapolateRight: "clamp", easing: courbe });
  const echelle = largeur / largeurSource;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: largeur,
        height: (bas - haut) * echelle,
        borderRadius: 40,
        overflow: "hidden",
        opacity: p,
        filter: `blur(${(1 - p) * 14}px)`,
        transform: `scale(${0.96 + 0.04 * p})`,
        boxShadow: "0 0 0 1.5px rgba(255,255,255,0.4), 0 30px 80px rgba(0,0,0,0.5)",
      }}
    >
      <Img src={staticFile(src)} style={{ position: "absolute", left: 0, top: -haut * echelle, width: largeurSource * echelle }} />
    </div>
  );
};
