import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { couleurs, FPS, polices } from "../../da";

/** Une vidéo du fil : un fond (dégradé) et une légende en gros, comme les vidéos éducatives verticales. */
export type VideoFil = { fond: string; legende: string; sousLegende?: string };

/**
 * Variante de la ligne 5 (« Dès qu'un TikTok t'apprend un truc ») : un fil de vidéos verticales défile très vite
 * derrière la tête (posé sous la personne détourée, voir DerriereLaTete), ralentit et s'arrête net sur la dernière, celle
 * qui montre l'expression, à `arret`. Le défilement part à `debut` ; la vitesse décroît selon une courbe de freinage
 * (cubique), sans rebond. Les légendes sont en haut des vidéos pour rester lisibles au-dessus de la tête.
 * Temps en secondes depuis le début de la séquence.
 */
export const Defilement: React.FC<{ videos: VideoFil[]; debut: number; arret: number; largeur?: number; y?: number }> = ({ videos, debut, arret, largeur = 560, y = 40 }) => {
  const s = useCurrentFrame() / FPS;
  if (s < debut) return null;
  const hauteur = largeur * (16 / 9);
  const pas = hauteur + 24;
  const total = (videos.length - 1) * pas;
  // Progression du défilement : rapide au départ, freinage jusqu'à l'arrêt sur la dernière vidéo
  const p = interpolate(s, [debut, arret], [0, 1], { extrapolateRight: "clamp", easing: (x) => 1 - Math.pow(1 - x, 3) });
  const decalage = -total * p;
  const apparition = interpolate(s, [debut, debut + 0.15], [0, 1], { extrapolateRight: "clamp" });
  const flou = (1 - p) * 6; // flou de bougé pendant le défilement rapide
  return (
    <div style={{ position: "absolute", inset: 0, opacity: apparition, filter: `blur(${flou}px)` }}>
      {videos.map((v, k) => (
        <div
          key={k}
          style={{
            position: "absolute",
            left: (1080 - largeur) / 2,
            top: y + k * pas + decalage,
            width: largeur,
            height: hauteur,
            borderRadius: 36,
            overflow: "hidden",
            background: v.fond,
            boxShadow: "0 0 0 2px rgba(255,255,255,0.35), 0 24px 60px rgba(0,0,0,0.4)",
          }}
        >
          <div style={{ position: "absolute", left: 34, right: 34, top: 70, textAlign: "center", fontFamily: polices.texte, color: "#ffffff" }}>
            <div style={{ fontWeight: 900, fontSize: 54, lineHeight: 1.1, letterSpacing: "-0.02em", textShadow: "0 3px 12px rgba(0,0,0,0.45)" }}>{v.legende}</div>
            {v.sousLegende && <div style={{ fontWeight: 700, fontSize: 42, marginTop: 12, color: couleurs.accentSurVideo, textShadow: "0 3px 12px rgba(0,0,0,0.45)" }}>{v.sousLegende}</div>}
          </div>
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 6, background: "rgba(255,255,255,0.25)" }}>
            <div style={{ width: `${30 + ((k * 23) % 50)}%`, height: "100%", background: "#ffffff" }} />
          </div>
        </div>
      ))}
    </div>
  );
};
