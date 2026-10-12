import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { courbe, FPS } from "../../da";

/** Jaune de l'icône « Favoris » de TikTok une fois activée. */
const JAUNE_TIKTOK = "#FACE15";

/**
 * Ligne 1, sur « d'enregistrer » : l'icône « enregistrer » (Favoris) de TikTok sort de derrière l'épaule (posée sous la
 * personne détourée, voir DerriereLaTete), puis on « appuie » dessus comme dans l'app : elle s'enfonce (×0,82 en 3
 * images), devient jaune et ressort (×1,18 → 1 en 6 images) avec une petite gerbe de traits jaunes.
 * `sortie` : début de la sortie (s) ; `appui` : instant de l'appui (s) ; (cx, cy) = position finale ; `taille` en px.
 * Elle sort « en biais », perpendiculairement à la pente de l'épaule, comme une tête qui se penche pour regarder :
 * elle part `course` px en arrière (vers le bas-gauche, cachée dans le sweat), glisse vers le haut-droite en 350 ms en
 * se redressant de `inclinaison + 18`° à `inclinaison`°, et reste penchée.
 */
export const IconeEnregistrer: React.FC<{ sortie: number; appui: number; cx?: number; cy?: number; taille?: number; course?: number; inclinaison?: number }> = ({
  sortie,
  appui,
  cx = 925,
  cy = 760,
  taille = 280,
  course = 300,
  inclinaison = 22,
}) => {
  const s = useCurrentFrame() / FPS;
  if (s < sortie) return null;
  const monte = interpolate(s, [sortie, sortie + 0.35], [0, 1], { extrapolateRight: "clamp", easing: courbe });
  const enfonce = interpolate(s, [appui, appui + 3 / FPS], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
  const ressort = interpolate(s, [appui + 3 / FPS, appui + 9 / FPS], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
  const actif = s >= appui + 3 / FPS;
  const echelle = actif ? 1.18 - 0.18 * ressort : 1 - 0.18 * enfonce;
  const gerbe = interpolate(s, [appui + 3 / FPS, appui + 12 / FPS], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
  // Direction de sortie : perpendiculaire à l'épaule (qui descend vers la droite), donc vers le haut-droite
  const a = (inclinaison * Math.PI) / 180;
  const x = cx - (1 - monte) * course * Math.sin(a + 0.35);
  const y = cy + (1 - monte) * course * Math.cos(a + 0.35);
  const rotation = inclinaison + 18 * (1 - monte);
  const chemin = "M26 12 h48 a7 7 0 0 1 7 7 v70 l-31 -21 l-31 21 v-70 a7 7 0 0 1 7 -7 z";
  return (
    <div style={{ position: "absolute", left: x - taille / 2, top: y - taille / 2, width: taille, height: taille, transform: `rotate(${rotation}deg)` }}>
      {actif && gerbe < 1 && (
        <svg viewBox="0 0 100 100" width={taille * 2} height={taille * 2} style={{ position: "absolute", left: -taille / 2, top: -taille / 2, opacity: 1 - gerbe }}>
          {Array.from({ length: 8 }, (_, k) => {
            const a = (k / 8) * Math.PI * 2;
            const r1 = 30 + 10 * gerbe;
            const r2 = 34 + 16 * gerbe;
            return <line key={k} x1={50 + r1 * Math.cos(a)} y1={50 + r1 * Math.sin(a)} x2={50 + r2 * Math.cos(a)} y2={50 + r2 * Math.sin(a)} stroke={JAUNE_TIKTOK} strokeWidth={2.4} strokeLinecap="round" />;
          })}
        </svg>
      )}
      <svg
        viewBox="0 0 100 100"
        width={taille}
        height={taille}
        style={{ transform: `scale(${echelle})`, filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.35)) drop-shadow(0 1px 2px rgba(0,0,0,0.3))" }}
      >
        <path d={chemin} fill={actif ? JAUNE_TIKTOK : "#ffffff"} />
      </svg>
    </div>
  );
};
