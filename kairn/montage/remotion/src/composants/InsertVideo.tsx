import React from "react";
import { interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { couleurs, courbe, FPS, polices } from "../da";

/** Un passage de l'enregistrement : [debut, fin] dans la source (s), et le haut de la fenêtre de recadrage (px CSS). */
export type Passage = { debut: number; fin: number; hautCss: number };

/**
 * Insert vidéo centré par-dessus le plan (réf. V4 33,37 s, coins arrondis et légende au-dessus comme V5) : une capture
 * d'écran mobile (enregistrée à deviceScaleFactor `dsf`, largeur CSS `largeurCss`) recadrée dans une carte arrondie ;
 * les passages s'enchaînent en coupe sèche, chacun avec sa propre fenêtre verticale. Entrée : fondu + défloutage +
 * 0,96 → 1 en 6 images ; sortie en coupe. `debut`/`fin` en secondes depuis le début de la composition.
 */
export const InsertVideo: React.FC<{
  src: string;
  passages: Passage[];
  debut: number;
  fin: number;
  legende?: string;
  x?: number;
  y?: number;
  largeur?: number;
  hauteurCss?: number;
  largeurCss?: number;
  dsf?: number;
}> = ({ src, passages, debut, fin, legende, x = 100, y = 400, largeur = 880, hauteurCss = 480, largeurCss = 390, dsf = 3 }) => {
  const s = useCurrentFrame() / FPS;
  if (s < debut || s >= fin) return null;
  const p = interpolate(s, [debut, debut + 6 / FPS], [0, 1], { extrapolateRight: "clamp", easing: courbe });
  const echelle = largeur / largeurCss; // px de sortie par px CSS
  const hauteur = hauteurCss * echelle;
  let t = debut;
  const sequences = passages.map((pa) => {
    const d = { ...pa, depart: t };
    t += pa.fin - pa.debut;
    return d;
  });
  return (
    <div style={{ position: "absolute", inset: 0, opacity: p, filter: `blur(${(1 - p) * 14}px)`, transform: `scale(${0.96 + 0.04 * p})` }}>
      {legende && (
        <div style={{ position: "absolute", left: 0, right: 0, top: y - 118, display: "flex", justifyContent: "center" }}>
          <div
            style={{
              padding: "0 40px",
              height: 88,
              display: "flex",
              alignItems: "center",
              borderRadius: 44,
              background: "linear-gradient(180deg, rgba(13,34,54,0.88) 0%, rgba(4,11,20,0.88) 100%)",
              boxShadow: "inset 0 1.5px 0 rgba(255,255,255,0.08), 0 0 0 1.5px rgba(255,255,255,0.12), 0 14px 36px rgba(0,0,0,0.35)",
              fontFamily: polices.texte,
              fontWeight: 700,
              fontSize: 46,
              letterSpacing: "-0.015em",
              color: couleurs.encre,
            }}
          >
            {legende}
          </div>
        </div>
      )}
      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          width: largeur,
          height: hauteur,
          borderRadius: 52,
          overflow: "hidden",
          background: couleurs.papier,
          boxShadow: "0 0 0 1.5px rgba(255,255,255,0.5), 0 30px 80px rgba(0,0,0,0.45)",
        }}
      >
        {sequences.map((pa, k) => (
          <Sequence key={k} from={Math.round(pa.depart * FPS)} durationInFrames={Math.max(1, Math.round((pa.fin - pa.debut) * FPS))} layout="none">
            <OffthreadVideo
              src={staticFile(src)}
              startFrom={Math.round(pa.debut * FPS)}
              muted
              style={{ position: "absolute", left: 0, top: -pa.hautCss * echelle, width: largeurCss * echelle, height: "auto" }}
            />
          </Sequence>
        ))}
      </div>
    </div>
  );
};

/** Hauteur de la carte (px de sortie) pour placer ce qui vient dessous (sous-titres). */
export const hauteurInsert = (largeur = 880, hauteurCss = 480, largeurCss = 390) => (hauteurCss * largeur) / largeurCss;
