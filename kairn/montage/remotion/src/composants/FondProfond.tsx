import React from "react";
import { AbsoluteFill } from "remotion";
import { couleurs } from "../da";

/**
 * Fond du haut de l'écran coupé (réf. V1) : presque noir teinté, une lueur large et douce en haut à gauche, une grille
 * de lignes verticales à peine visible, un second halo faible à droite à mi-hauteur, un vignettage sur les bords. Teinte : le bleu nuit de Kairn.
 */
export const FondProfond: React.FC = () => (
  <AbsoluteFill style={{ background: couleurs.nuitProfonde }}>
    <AbsoluteFill
      style={{
        background:
          "radial-gradient(ellipse 70% 42% at 26% 12%, rgba(38,96,214,0.42) 0%, rgba(20,59,141,0.22) 38%, rgba(4,11,20,0) 100%), radial-gradient(ellipse 55% 30% at 78% 46%, rgba(27,79,196,0.14) 0%, rgba(4,11,20,0) 100%)",
      }}
    />
    <AbsoluteFill
      style={{
        backgroundImage: "linear-gradient(90deg, rgba(134,183,240,0.045) 1px, transparent 1px)",
        backgroundSize: "77px 100%",
        backgroundPosition: "38px 0",
        maskImage: "linear-gradient(180deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.5) 60%, rgba(0,0,0,0.2) 100%)",
      }}
    />
    <AbsoluteFill style={{ background: "radial-gradient(ellipse 95% 70% at 50% 40%, transparent 55%, rgba(0,0,0,0.55) 100%)" }} />
  </AbsoluteFill>
);
