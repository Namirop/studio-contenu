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
 *
 * `quiz` décrit la capture (px) : sa bande, et la bonne réponse à toucher. Avec `repondu`, l'appui montre l'état répondu
 * que l'app affiche vraiment, au lieu d'un cadre dessiné. Sans `repose`, la grille reste ; sans quiz, rien ne la suit.
 */
export type QuizCapture = { haut: number; bas: number; gauche?: number; largeurSource?: number; reponse: { x: number; haut: number; bas: number }; repondu?: { src: string; haut: number } };
/** L'interface de la vidéo 1 : bande 515 → 1640, marges de 18 px rognées. */
const QUIZ_VIDEO1: QuizCapture = { haut: 515, bas: 1640, gauche: 18, reponse: { x: 238, haut: 1240, bas: 1390 } };

export const TransformationQuestions: React.FC<{
  phrase: string;
  questions: QuestionGeneree[];
  depot: number;
  transforme: number;
  repose?: number;
  appui?: number;
  capture?: string;
  haut?: number;
  bas?: number;
  quiz?: QuizCapture;
  etiquette?: string;
  centreX?: number;
  largeurCarte?: number;
}> = ({ phrase, questions, depot, transforme, repose = Infinity, appui = Infinity, capture, haut = 80, bas = 880, quiz = QUIZ_VIDEO1, etiquette = "TON DÉPÔT", centreX = 540, largeurCarte = 484 }) => {
  const s = useCurrentFrame() / FPS;
  const ease = (a: number, b: number) => (a === Infinity ? 0 : interpolate(s, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe }));
  const centreY = (haut + bas) / 2;

  // 1. Carte du dépôt
  const eDepot = ease(depot, depot + 0.2);
  const sDepot = ease(transforme, transforme + 0.22);
  // 2. Grille des questions
  const L = largeurCarte;
  const gap = 24;
  const Hc = Math.min(340, (bas - haut - gap) / 2);
  const xG = centreX - (2 * L + gap) / 2;
  const yG = centreY - (2 * Hc + gap) / 2;
  const sGrille = ease(repose, repose + 0.22);
  // 3. Écran de quiz (capture 1170 px de large ; bande 530 → 1600 : question + Vrai/Faux)
  const eQuiz = ease(repose + 0.08, repose + 0.32);
  // Bande gardée : la carte de la question et les réponses Vrai/Faux (sans les étiquettes ni la date au-dessus)
  const { haut: hautQ, gauche: gaucheQ = 0, largeurSource = 1170 } = quiz;
  const largeurQ = largeurSource - 2 * gaucheQ;
  const echQ = Math.min(720, ((bas - haut) * largeurQ) / (quiz.bas - hautQ)) / largeurQ;
  const lQuiz = largeurQ * echQ;
  const hQuiz = (quiz.bas - hautQ) * echQ;
  const yQuiz = centreY - hQuiz / 2;
  const vrai = { y: (quiz.reponse.haut - hautQ) * echQ, h: (quiz.reponse.bas - quiz.reponse.haut) * echQ };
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
          <div style={{ fontFamily: polices.mono, fontSize: 26, letterSpacing: "0.12em", color: "#4a6a82", marginBottom: 18 }}>{etiquette}</div>
          <div style={{ fontFamily: polices.texte, fontWeight: 700, fontSize: 50, lineHeight: 1.2, letterSpacing: "-0.02em", color: couleurs.nuit }}>{phrase}</div>
        </div>
      )}

      {s >= transforme &&
        sGrille < 1 &&
        questions.slice(0, 4).map((q, k) => {
          const e = ease(transforme + 0.04 + k * 0.06, transforme + 0.04 + k * 0.06 + 0.18);
          const x = xG + (k % 2) * (L + gap);
          const y = yG + Math.floor(k / 2) * (Hc + gap);
          const dx = (centreX - (x + L / 2)) * (1 - e);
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

      {capture && s >= repose + 0.08 && (
        <div
          style={{
            position: "absolute",
            left: centreX - lQuiz / 2,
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
          <Img src={staticFile(capture)} style={{ position: "absolute", left: -gaucheQ * echQ, top: -hautQ * echQ, width: largeurSource * echQ }} />
          {quiz.repondu && s >= appui && <Img src={staticFile(quiz.repondu.src)} style={{ position: "absolute", left: -gaucheQ * echQ, top: -quiz.repondu.haut * echQ, width: largeurSource * echQ, opacity: tap }} />}
          {s >= appui && (
            <>
              {!quiz.repondu && <div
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
              />}
              <div
                style={{
                  position: "absolute",
                  left: (quiz.reponse.x - gaucheQ) * echQ - 40,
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
