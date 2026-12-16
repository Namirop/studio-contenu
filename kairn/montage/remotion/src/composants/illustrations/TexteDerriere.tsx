import React from "react";
import { couleurs, polices } from "../../da";
import { largeurTexte } from "../../lib/mesure";

/**
 * Fin (ligne 9, « … reviens-y ») : un mot en très grand posé derrière la tête (« kairn.me »), même police et même relief
 * 3D que le titre d'ouverture. Sa taille s'ajuste à la largeur (`largeur` px) ; `basY` = ligne de base : la tête passe
 * devant le bas des lettres, la plus grande partie reste lisible.
 */
export const TexteDerriere: React.FC<{ texte: string; basY?: number; largeur?: number }> = ({ texte, basY = 455, largeur = 940 }) => {
  const taille = Math.min(230, Math.floor((largeur / largeurTexte(texte, `900 100px ${polices.titre}`)) * 100));
  const tranche = Array.from({ length: 9 }, (_, k) => `${k + 1}px ${k + 1}px 0 ${couleurs.nuit}`).join(", ");
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: basY - taille,
        textAlign: "center",
        fontFamily: polices.titre,
        fontWeight: 900,
        fontSize: taille,
        lineHeight: 1,
        letterSpacing: "-0.02em",
        whiteSpace: "nowrap",
        color: couleurs.encre,
        textShadow: `${tranche}, 14px 20px 26px rgba(0,0,0,0.35)`,
      }}
    >
      {texte}
    </div>
  );
};
