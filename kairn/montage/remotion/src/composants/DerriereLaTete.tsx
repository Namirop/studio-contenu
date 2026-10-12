import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { courbe, FPS } from "../da";
import { Prise } from "./Prise";

/**
 * Élément posé derrière la personne (réf. V5 4,10 s, V4 0,07 s) : la prise, puis la carte, puis la personne détourée
 * reposée par-dessus (masque RVM image par image, montage/detourer.py). La tête ne recouvre que le bas de la carte.
 * Entrée de la carte comme V5 : fondu + défloutage + 0,96 → 1 en 6 images.
 *
 * `masques` : dossier des masques (NNNN.png) ; `masqueDebut` : temps monté de la première image de masque.
 * `zoom`/`origine` : cadrage serré appliqué à la prise et au masque ensemble (la carte, elle, ne bouge pas).
 * `debut`/`fin` en secondes depuis le début de la composition. `fondu` (vrai par défaut) : entrée fondu + défloutage de
 * l'élément ; à faux, l'élément gère lui-même son animation (ex. l'icône qui sort de derrière l'épaule).
 */
export const DerriereLaTete: React.FC<{
  video: string;
  decalage: number;
  masques: string;
  masqueDebut: number;
  nbMasques: number;
  debut: number;
  fin: number;
  zoom?: number;
  origine?: string;
  fondu?: boolean;
  children: React.ReactNode;
}> = ({ video, decalage, masques, masqueDebut, nbMasques, debut, fin, zoom = 1, origine = "50% 35%", fondu = true, children }) => {
  const frame = useCurrentFrame();
  const s = frame / FPS;
  const p = fondu ? interpolate(s, [debut, debut + 6 / FPS], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe }) : 1;
  const visible = s >= debut && s < fin;
  const k = Math.round((decalage - masqueDebut) * FPS) + frame;
  const masque = k >= 0 && k < nbMasques ? staticFile(`${masques}/${String(k).padStart(4, "0")}.png`) : null;
  const cadrage: React.CSSProperties = { transform: `scale(${zoom})`, transformOrigin: origine };

  return (
    <AbsoluteFill>
      <AbsoluteFill style={cadrage}>
        <Prise video={video} decalage={decalage} />
      </AbsoluteFill>
      {visible && (
        <AbsoluteFill style={{ opacity: p, filter: `blur(${(1 - p) * 16}px)`, transform: `scale(${0.96 + 0.04 * p})` }}>{children}</AbsoluteFill>
      )}
      {visible && masque && (
        <>
          {/* L'<Img> caché fait attendre le rendu jusqu'au chargement du masque, que le CSS réutilise ensuite */}
          <Img src={masque} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} />
          <AbsoluteFill style={{ ...cadrage, WebkitMaskImage: `url(${masque})`, maskImage: `url(${masque})`, WebkitMaskSize: "100% 100%", maskSize: "100% 100%" }}>
            <Prise video={video} decalage={decalage} />
          </AbsoluteFill>
        </>
      )}
    </AbsoluteFill>
  );
};
