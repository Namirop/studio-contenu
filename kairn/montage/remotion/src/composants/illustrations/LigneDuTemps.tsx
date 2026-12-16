import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { couleurs, courbe, FPS, polices } from "../../da";

/**
 * Ligne 7 : « Tu réponds bien ? Il attend plus longtemps… Tu te plantes ? Il revient plus vite. » Une ligne du temps
 * au-dessus de la tête (aujourd'hui → 14 jours), sans boîte ; un point (la question) part d'aujourd'hui. À `loin`, il
 * saute en arc jusqu'au 12e jour ; « dans 12 jours » s'affiche à `libelleLoin` (fin de « … avant de revenir ») ; à
 * `pres`, il revient d'un petit saut au 1er jour (« demain »).
 * Les délais (`joursLoin`, `joursPres`) sont ceux de l'app ; sans `pres`, le point reste au loin. `efface` retire le libellé pendant le retour.
 * Sauts de 450 ms sur la courbe unique. Temps en secondes depuis le début de la séquence ; `y` = hauteur de la ligne.
 */
export const LigneDuTemps: React.FC<{ apparition: number; loin: number; libelleLoin: number; pres?: number; y?: number; x0?: number; x1?: number; joursLoin?: number; joursPres?: number; efface?: boolean; langue?: "fr" | "en" }> = ({
  apparition,
  loin,
  libelleLoin,
  pres = Infinity,
  y = 300,
  x0 = 185,
  x1 = 940,
  joursLoin = 12,
  joursPres = 1,
  efface = false,
  langue = "fr",
}) => {
  const etendue = joursLoin <= 14 ? 14 : joursLoin <= 30 ? 30 : 60;
  const s = useCurrentFrame() / FPS;
  if (s < apparition) return null;
  const e = interpolate(s, [apparition, apparition + 0.28], [0, 1], { extrapolateRight: "clamp", easing: courbe });
  const jour = (j: number) => x0 + ((x1 - x0) * j) / etendue;
  const saut1 = interpolate(s, [loin, loin + 0.45], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
  const saut2 = pres === Infinity ? 0 : interpolate(s, [pres, pres + 0.45], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
  // Position du point : du jour même au loin (grand arc), puis retour au plus près (petit arc)
  let x: number;
  let hauteur: number;
  if (s < pres) {
    x = jour(joursLoin * saut1);
    hauteur = Math.sin(Math.PI * saut1) * 170;
  } else {
    x = jour(joursLoin - (joursLoin - joursPres) * saut2);
    hauteur = Math.sin(Math.PI * saut2) * 90;
  }
  const libelle = s >= pres + 0.3 ? dans(joursPres, langue) : s >= libelleLoin && !(efface && s >= pres) ? dans(joursLoin, langue) : "";
  const ombre = "0 2px 12px rgba(0,0,0,0.7), 0 1px 3px rgba(0,0,0,0.6)";
  return (
    <div style={{ position: "absolute", inset: 0, opacity: e }}>
      <div style={{ position: "absolute", left: x0, top: y - 3, width: x1 - x0, height: 6, borderRadius: 3, background: "#ffffff", boxShadow: "0 2px 10px rgba(0,0,0,0.45)" }} />
      {[0, etendue / 2, etendue].map((j) => (
        <div key={j}>
          <div style={{ position: "absolute", left: jour(j) - 3, top: y - 18, width: 6, height: 36, borderRadius: 3, background: "#ffffff", boxShadow: "0 2px 8px rgba(0,0,0,0.4)" }} />
          <div style={{ position: "absolute", left: jour(j) - 120, width: 240, top: y + 32, textAlign: "center", fontFamily: polices.titre, fontWeight: 700, fontSize: 32, textTransform: "uppercase", color: "#ffffff", textShadow: ombre }}>
            {j === 0 ? (langue === "en" ? "today" : "aujourd'hui") : `${j} ${langue === "en" ? "d" : "j"}`}
          </div>
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          left: x - 30,
          top: y - 30 - hauteur,
          width: 60,
          height: 60,
          borderRadius: 30,
          background: couleurs.accentSurVideo,
          border: "6px solid #ffffff",
          boxShadow: "0 6px 18px rgba(0,0,0,0.45)",
        }}
      />
      {libelle && (
        <div
          style={{
            position: "absolute",
            left: Math.min(Math.max(x - 220, 60), 1080 - 60 - 440), // reste hors du contour flou
            width: 440,
            top: y - 140,
            textAlign: "center",
            fontFamily: polices.titre,
            fontWeight: 800,
            fontSize: 44,
            textTransform: "uppercase",
            color: "#ffffff",
            textShadow: ombre,
          }}
        >
          {libelle}
        </div>
      )}
    </div>
  );
};

/** Un délai comme l'app le dit : « demain », « dans 7 jours », « dans un mois ». */
function dans(jours: number, langue: "fr" | "en"): string {
  const mois = Math.round(jours / 30);
  if (langue === "en") return jours === 1 ? "tomorrow" : jours < 30 ? `in ${jours} days` : mois === 1 ? "in a month" : `in ${mois} months`;
  return jours === 1 ? "demain" : jours < 30 ? `dans ${jours} jours` : mois === 1 ? "dans un mois" : `dans ${mois} mois`;
}
