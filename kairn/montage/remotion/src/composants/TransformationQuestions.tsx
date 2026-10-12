import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { couleurs, courbe, FPS, polices } from "../da";

export type QuestionGeneree = { format: string; texte: string };

/**
 * Ligne 6, haut de l'écran coupé : « Kairn, il la transforme en questions, et il te les repose juste avant que tu
 * l'oublies. » Trois temps, chacun calé sur la voix (secondes depuis le début de la séquence) :
 *  1. `depot` : la phrase déposée apparaît en carte (fondu + défloutage) ;
 *  2. `transforme` : la carte s'efface et les 4 vraies questions générées se distribuent en grille 2 × 2, une à la fois
 *     (60 ms d'écart, 180 ms chacune, en partant du centre) ;
 *  3. `repose` : la grille s'efface et le vrai quiz Kairn (capture HD recadrée sur la question et Vrai/Faux) monte au
 *     centre ; à `appui`, on touche « Vrai » (anneau + cadre accent).
 * Zone utile : de `haut` à `bas` (px), au-dessus de la carte de la prise.
 */
export const TransformationQuestions: React.FC<{
  phrase: string;
  questions: QuestionGeneree[];
  depot: number;
  transforme: number;
  repose: number;
  appui: number;
  capture: string;
  haut?: number;
  bas?: number;
}> = ({ phrase, questions, depot, transforme, repose, appui, capture, haut = 80, bas = 880 }) => {
  const s = useCurrentFrame() / FPS;
  const ease = (a: number, b: number) => interpolate(s, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
  const centreY = (haut + bas) / 2;

  // 1. Carte du dépôt
  const eDepot = ease(depot, depot + 0.2);
  const sDepot = ease(transforme, transforme + 0.22);
  // 2. Grille des questions
  const L = 484;
  const Hc = 340;
  const gap = 24;
  const xG = (1080 - (2 * L + gap)) / 2;
  const yG = centreY - (2 * Hc + gap) / 2;
  const sGrille = ease(repose, repose + 0.22);
  // 3. Écran de quiz (capture 1170 px de large ; bande 530 → 1600 : question + Vrai/Faux)
  const eQuiz = ease(repose + 0.08, repose + 0.32);
  // Bande gardée : la carte de la question et les réponses Vrai/Faux (sans les étiquettes ni la date au-dessus)
  const lQuiz = 720;
  const echQ = lQuiz / (1170 - 2 * 18);
  const hautQ = 515;
  const gaucheQ = 18;
  const hQuiz = (1640 - hautQ) * echQ;
  const yQuiz = centreY - hQuiz / 2;
  const vrai = { y: (1240 - hautQ) * echQ, h: 150 * echQ };
  const tap = ease(appui, appui + 0.3);

  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {s >= depot && sDepot < 1 && (
        <div
          style={{
            position: "absolute",
            left: 90,
            right: 90,
            top: centreY - 150,
            padding: "40px 48px",
            borderRadius: 36,
            background: couleurs.papier,
            boxShadow: "0 30px 80px rgba(0,0,0,0.45)",
            opacity: eDepot * (1 - sDepot),
            filter: `blur(${(1 - eDepot) * 12 + sDepot * 10}px)`,
            transform: `scale(${(0.96 + 0.04 * eDepot) * (1 - 0.12 * sDepot)})`,
          }}
        >
          <div style={{ fontFamily: polices.mono, fontSize: 26, letterSpacing: "0.12em", color: "#4a6a82", marginBottom: 18 }}>TON DÉPÔT</div>
          <div style={{ fontFamily: polices.texte, fontWeight: 700, fontSize: 50, lineHeight: 1.2, letterSpacing: "-0.02em", color: couleurs.nuit }}>{phrase}</div>
        </div>
      )}

      {s >= transforme &&
        sGrille < 1 &&
        questions.slice(0, 4).map((q, k) => {
          const e = ease(transforme + 0.04 + k * 0.06, transforme + 0.04 + k * 0.06 + 0.18);
          const x = xG + (k % 2) * (L + gap);
          const y = yG + Math.floor(k / 2) * (Hc + gap);
          const dx = (540 - (x + L / 2)) * (1 - e);
          const dy = (centreY - (y + Hc / 2)) * (1 - e);
          return (
            <div
              key={k}
              style={{
                position: "absolute",
                left: x,
                top: y,
                width: L,
                height: Hc,
                padding: "26px 30px",
                borderRadius: 32,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                background: couleurs.papier,
                boxShadow: "0 20px 50px rgba(0,0,0,0.4)",
                opacity: e * (1 - sGrille),
                transform: `translate(${dx}px, ${dy}px) scale(${(0.6 + 0.4 * e) * (1 - 0.1 * sGrille)})`,
              }}
            >
              <div style={{ fontFamily: polices.mono, fontSize: 24, letterSpacing: "0.12em", textTransform: "uppercase", color: couleurs.accent, marginBottom: 16 }}>{q.format}</div>
              <div style={{ fontFamily: polices.texte, fontWeight: 700, fontSize: q.texte.length > 62 ? 36 : 40, lineHeight: 1.2, letterSpacing: "-0.015em", color: couleurs.nuit }}>{q.texte}</div>
            </div>
          );
        })}

      {s >= repose + 0.08 && (
        <div
          style={{
            position: "absolute",
            left: (1080 - lQuiz) / 2,
            top: yQuiz,
            width: lQuiz,
            height: hQuiz,
            borderRadius: 36,
            overflow: "hidden",
            boxShadow: "0 0 0 1.5px rgba(255,255,255,0.4), 0 30px 80px rgba(0,0,0,0.5)",
            opacity: eQuiz,
            transform: `translateY(${(1 - eQuiz) * 60}px) scale(${0.94 + 0.06 * eQuiz})`,
          }}
        >
          <Img src={staticFile(capture)} style={{ position: "absolute", left: -gaucheQ * echQ, top: -hautQ * echQ, width: 1170 * echQ }} />
          {s >= appui && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: (50 - gaucheQ) * echQ,
                  right: (50 - gaucheQ) * echQ,
                  top: vrai.y,
                  height: vrai.h,
                  borderRadius: 10,
                  boxShadow: `inset 0 0 0 ${3 + 2 * tap}px ${couleurs.accent}`,
                  background: `rgba(27,79,196,${0.12 * tap})`,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: 220 * echQ - 40,
                  top: vrai.y + vrai.h / 2 - 40,
                  width: 80,
                  height: 80,
                  borderRadius: 40,
                  border: "3px solid rgba(20,24,32,0.5)",
                  background: "rgba(20,24,32,0.14)",
                  opacity: 1 - tap,
                  transform: `scale(${0.8 + 0.7 * tap})`,
                }}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
};
