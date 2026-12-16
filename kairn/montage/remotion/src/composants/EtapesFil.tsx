import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { couleurs, courbe, FPS, polices } from "../da";
import { largeurTexte } from "../lib/mesure";

export type EtapeFil = { texte: string; t: number };

/**
 * Étapes reliées par un fil vertical (écran coupé, ligne 3) : chaque étape a un nœud sur le fil et une pastille verre à
 * sa droite. Quand une étape arrive, le fil se trace depuis le nœud précédent (200 ms), le nœud s'allume, puis la
 * pastille glisse de 24 px vers la droite en se défloutant. Les étapes passées se cochent, l'étape en cours a son
 * numéro sur fond accent. Le bloc est centré dans la zone (`haut`, `bas`) en hauteur, et sur sa largeur réelle (texte
 * mesuré) dans l'image.
 * `t` en secondes depuis le début de la séquence.
 */
export const EtapesFil: React.FC<{ etapes: EtapeFil[]; haut?: number; bas?: number; ecart?: number }> = ({ etapes, haut = 150, bas = 880, ecart: ECART = 96 }) => {
  const s = useCurrentFrame() / FPS;
  const HP = 140; // hauteur d'une pastille
  const TAILLE = 74;
  const hauteurBloc = etapes.length * HP + (etapes.length - 1) * ECART;
  const y0 = haut + (bas - haut - hauteurBloc) / 2;
  const NOEUD = 76;
  // Centrage sur la largeur réelle : nœud + écart + la plus longue pastille (texte mesuré + marges)
  const largeurPastille = Math.max(...etapes.map((e) => largeurTexte(e.texte, `700 ${TAILLE}px Satoshi`))) + 88;
  const x0 = (1080 - (NOEUD + 30 + largeurPastille)) / 2;
  const active = etapes.reduce((k, e, i) => (s >= e.t ? i : k), -1);
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {etapes.map((e, i) => {
        const yc = y0 + i * (HP + ECART) + HP / 2;
        // Fil depuis le nœud précédent
        const fil = i === 0 ? 0 : interpolate(s, [e.t - 0.2, e.t], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
        const noeud = interpolate(s, [e.t, e.t + 0.12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
        const pastille = interpolate(s, [e.t + 0.04, e.t + 0.3], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
        const fait = i < active;
        const yPrec = yc - HP - ECART;
        return (
          <React.Fragment key={i}>
            {i > 0 && (
              <>
                <div style={{ position: "absolute", left: x0 + NOEUD / 2 - 2, top: yPrec + NOEUD / 2, width: 4, height: yc - yPrec - NOEUD, background: "rgba(255,255,255,0.1)", borderRadius: 2 }} />
                <div style={{ position: "absolute", left: x0 + NOEUD / 2 - 2, top: yPrec + NOEUD / 2, width: 4, height: (yc - yPrec - NOEUD) * fil, background: couleurs.accentSurVideo, borderRadius: 2 }} />
              </>
            )}
            {noeud > 0 && (
              <div
                style={{
                  position: "absolute",
                  left: x0,
                  top: yc - NOEUD / 2,
                  width: NOEUD,
                  height: NOEUD,
                  borderRadius: NOEUD / 2,
                  transform: `scale(${0.6 + 0.4 * noeud})`,
                  opacity: noeud,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: i === active ? couleurs.accentSurVideo : "rgba(134,183,240,0.12)",
                  border: i === active ? "none" : "2.5px solid rgba(134,183,240,0.7)",
                  fontFamily: polices.texte,
                  fontWeight: 900,
                  fontSize: 30,
                  color: i === active ? couleurs.nuitProfonde : couleurs.accentSurVideo,
                }}
              >
                {fait ? (
                  <svg viewBox="0 0 24 24" width={30} height={30}>
                    <path d="M5 12.5 L10 17 L19 7.5" fill="none" stroke={couleurs.accentSurVideo} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  i + 1
                )}
              </div>
            )}
            {pastille > 0 && (
              <div
                style={{
                  position: "absolute",
                  left: x0 + NOEUD + 30,
                  top: yc - HP / 2,
                  height: HP,
                  display: "flex",
                  alignItems: "center",
                  padding: "0 44px",
                  borderRadius: HP / 2,
                  background: i === active ? "linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.05) 100%)" : "linear-gradient(180deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.03) 100%)",
                  border: `1.5px solid rgba(255,255,255,${i === active ? 0.18 : 0.1})`,
                  boxShadow: "inset 0 1.5px 0 rgba(255,255,255,0.07), 0 18px 40px rgba(0,0,0,0.4)",
                  opacity: pastille,
                  filter: `blur(${(1 - pastille) * 10}px)`,
                  transform: `translateX(${(pastille - 1) * 24}px)`,
                  fontFamily: polices.texte,
                  fontWeight: 700,
                  fontSize: TAILLE,
                  letterSpacing: "-0.025em",
                  whiteSpace: "nowrap",
                  color: i === active ? "#ffffff" : fait ? "rgba(226,232,240,0.6)" : "rgba(226,232,240,0.85)",
                }}
              >
                {e.texte}
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
