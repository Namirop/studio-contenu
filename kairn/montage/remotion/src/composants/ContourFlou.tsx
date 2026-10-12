import React from "react";
import { AbsoluteFill } from "remotion";

/**
 * Contour flou du cadre (réf. V5, toute la vidéo) : les bords de l'image sont floutés progressivement sur ~7 % du
 * pourtour, le centre reste net, sans assombrissement. Calque posé par-dessus la scène (backdrop-filter + masque).
 */
export const ContourFlou: React.FC<{ flou?: number; bord?: number }> = ({ flou = 12, bord = 7 }) => {
  const masque = `linear-gradient(90deg, #000 0%, transparent ${bord}%, transparent ${100 - bord}%, #000 100%), linear-gradient(180deg, #000 0%, transparent ${bord * 0.6}%, transparent ${100 - bord * 0.6}%, #000 100%)`;
  return (
    <AbsoluteFill
      style={{
        backdropFilter: `blur(${flou}px)`,
        WebkitBackdropFilter: `blur(${flou}px)`,
        WebkitMaskImage: masque,
        maskImage: masque,
        WebkitMaskComposite: "source-over",
        maskComposite: "add",
        pointerEvents: "none",
      }}
    />
  );
};
