import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { couleurs, FPS, polices } from "../../da";

/**
 * Chronomètre géant (ligne 8, derrière la tête) : cadran bleu nuit, graduations blanches, un arc bleu qui se remplit
 * jusqu'à 5 min pendant que l'aiguille tourne vite. Seul élément animé : aiguille + arc, ensemble. Centre (cx, cy),
 * rayon r en px 1080 × 1920. `duree` = temps (s) pour atteindre la durée dite, `minutes` (5 par défaut ; 0.5 = 30 s).
 * Le cadran est gradué sur 1, 15, 30 ou 60 minutes, le plus petit qui la contienne.
 */
export const Chrono: React.FC<{ cx?: number; cy?: number; r?: number; duree?: number; minutes?: number }> = ({ cx = 540, cy = 400, r = 310, duree = 2.4, minutes: visees = 5 }) => {
  const cadran = [1, 15, 30, 60].find((c) => visees <= c) ?? 60;
  const unites = cadran === 1 ? 60 : cadran; // sur une minute, on compte en secondes
  const s = useCurrentFrame() / FPS;
  const p = interpolate(s, [0.1, duree], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (x) => 1 - Math.pow(1 - x, 2) });
  const minutes = visees * p;
  const angleArc = Math.min(359.9, (minutes / cadran) * 360); // sur 15 min, 5 min = un tiers de tour
  const angleAiguille = p * 360 * 5; // l'aiguille des secondes fait 5 tours
  const pt = (a: number, rr: number) => [cx + rr * Math.sin((a * Math.PI) / 180), cy - rr * Math.cos((a * Math.PI) / 180)];
  const [ax, ay] = pt(angleArc, r * 0.78);
  const grand = angleArc > 180 ? 1 : 0;
  const secteur = p > 0.001 ? `M ${cx} ${cy} L ${cx} ${cy - r * 0.78} A ${r * 0.78} ${r * 0.78} 0 ${grand} 1 ${ax} ${ay} Z` : "";
  return (
    <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <radialGradient id="cadran" cx="35%" cy="25%" r="80%">
          <stop offset="0%" stopColor="#173a6b" />
          <stop offset="60%" stopColor={couleurs.nuit} />
          <stop offset="100%" stopColor={couleurs.nuitProfonde} />
        </radialGradient>
      </defs>
      {/* Couronne et poussoirs */}
      <rect x={cx - 46} y={cy - r - 78} width={92} height={60} rx={14} fill={couleurs.nuit} stroke="rgba(255,255,255,0.5)" strokeWidth={4} />
      <rect x={cx - 26} y={cy - r - 26} width={52} height={34} fill={couleurs.nuit} stroke="rgba(255,255,255,0.5)" strokeWidth={4} />
      <g transform={`rotate(45 ${cx} ${cy})`}>
        <rect x={cx - 22} y={cy - r - 44} width={44} height={40} rx={8} fill={couleurs.nuit} stroke="rgba(255,255,255,0.5)" strokeWidth={4} />
      </g>
      <circle cx={cx} cy={cy} r={r} fill="url(#cadran)" stroke="rgba(255,255,255,0.85)" strokeWidth={10} />
      <circle cx={cx} cy={cy} r={r - 22} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={2} />
      {secteur && <path d={secteur} fill={couleurs.accent} opacity={0.55} />}
      {secteur && <path d={`M ${cx} ${cy - r * 0.78} A ${r * 0.78} ${r * 0.78} 0 ${grand} 1 ${ax} ${ay}`} fill="none" stroke={couleurs.accentSurVideo} strokeWidth={10} strokeLinecap="round" />}
      {Array.from({ length: 60 }, (_, k) => {
        const a = k * 6;
        const long = k % 5 === 0;
        const [x1, y1] = pt(a, r - 34);
        const [x2, y2] = pt(a, r - (long ? 84 : 56));
        return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke={long ? "#ffffff" : "rgba(255,255,255,0.45)"} strokeWidth={long ? 8 : 4} strokeLinecap="round" />;
      })}
      {[0, unites / 3, (2 * unites) / 3].map((m) => {
        const [x, y] = pt((m / unites) * 360, r - 128);
        return (
          <text key={m} x={x} y={y + 22} textAnchor="middle" fontFamily={polices.marque} fontWeight={800} fontSize={56} fill="#ffffff">
            {m}
          </text>
        );
      })}
      <text x={cx} y={cy - r * 0.32} textAnchor="middle" fontFamily={polices.mono} fontWeight={500} fontSize={40} letterSpacing={4} fill="rgba(255,255,255,0.7)">
        {`${Math.floor(minutes)}:${String(Math.floor((minutes % 1) * 60)).padStart(2, "0")}`}
      </text>
      <line x1={cx} y1={cy} x2={pt(angleAiguille, r - 60)[0]} y2={pt(angleAiguille, r - 60)[1]} stroke="#ffffff" strokeWidth={9} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={22} fill="#ffffff" />
    </svg>
  );
};
