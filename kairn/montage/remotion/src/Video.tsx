import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, interpolate, Sequence, useCurrentFrame } from "remotion";
import { CaptureKairn } from "./composants/CaptureKairn";
import { ContourFlou } from "./composants/ContourFlou";
import { DerriereLaTete } from "./composants/DerriereLaTete";
import { EcranCoupe, progressionEcranCoupe } from "./composants/EcranCoupe";
import { EtapesFil } from "./composants/EtapesFil";
import { BulleIdee } from "./composants/illustrations/BulleIdee";
import { Chrono } from "./composants/illustrations/Chrono";
import { IconeEnregistrer } from "./composants/illustrations/IconeEnregistrer";
import { LigneDuTemps } from "./composants/illustrations/LigneDuTemps";
import { TexteDerriere } from "./composants/illustrations/TexteDerriere";
import { InsertVideo, type Passage } from "./composants/InsertVideo";
import { Prise } from "./composants/Prise";
import { SousTitre, type StyleSousTitre, StyleSousTitres } from "./composants/SousTitre";
import { type MotTitre, TitreOuverture, zoomTitre } from "./composants/TitreOuverture";
import { type QuestionGeneree, type QuizCapture, TransformationQuestions } from "./composants/TransformationQuestions";
import { appliquerDa, couleurs, courbe, ecranCoupe, FPS, polices, W } from "./da";
import { largeurTexte } from "./lib/mesure";
import { policesPretes } from "./polices";
import type { Mot } from "./timeline";

/**
 * Composition générique d'une vidéo face caméra : aucune ligne de code propre à une vidéo. Elle rend un montage résolu
 * (kairn/montage/lib/plan.mjs, `resoudre`), tiré du plan.json de la vidéo, du dérush, de l'exemple enregistré dans l'app
 * et de la DA du compte. Temps des visuels en secondes depuis le début de leur ligne.
 */
type Carte = { haut: number; bas: number; largeurSource: number; x: number; y: number; largeur: number };
type Capture = Carte & { src: string; video: boolean; de: number; debut: number; fin: number };
type Geste = Carte & { src: string; debut: number; fin: number; passages: Passage[] };
type Icone = { sortie: number; appui: number; cx: number; cy: number; taille: number; course: number };
type Bulle = { titre: string; sous?: string; sortie: number; vol: number; arrivee: number; cx: number; cy: number; cible: { x: number; y: number } };
type Visuel =
  | { type: "titre"; mots: MotTitre[]; fin: number; icone?: Icone }
  | { type: "icone-enregistrer"; icone: Icone }
  | { type: "bulle"; bulle: Bulle }
  | { type: "chronometre"; debut: number; duree: number; minutes: number; cx: number; cy: number; echelle: number }
  | { type: "derriere-tete"; texte: string; debut: number; basY: number }
  | { type: "depot"; depot: Geste; resultat?: Capture; bulle?: Bulle }
  | { type: "questions"; phrase: string; questions: QuestionGeneree[]; depot: number; transforme: number; repose?: number; appui?: number; capture?: string; quiz?: QuizCapture }
  | { type: "ligne-du-temps"; apparition: number; loin: number; libelleLoin: number; pres?: number; joursLoin: number; joursPres: number; rappel: string | null }
  | { type: "capture"; captures: Capture[] }
  | { type: "ecran-coupe"; captures?: Capture[]; etapes?: { texte: string; t: number }[] };
type Ligne = {
  ligne: number; image: number; images: number; zoom: number; origineX: number; motCle: string | null; mots: Mot[]; visuel: Visuel | null;
  /** Écran coupé : cadrage du visage dans la carte ; `ouvert`/`reste` quand la ligne d'avant ou d'après l'est aussi. */
  coupe: { zoomCarte: number; centreX: number; decalageCarte: number; ouvert: boolean; reste: boolean } | null;
  /** Images de la ligne où un élément passe derrière la personne détourée. */
  masque: { debut: number; images: number } | null;
};
type Da = {
  couleurs?: Partial<typeof couleurs>;
  polices?: Partial<typeof polices>;
  contourFlou: { flou: number; bord: number };
  titre: { centreX: number; largeur: number; y: number; bas: number; tailleMax: number };
  sousTitres: { style: StyleSousTitre; centreX: number; largeur: number; y: number; yCoupe: number; tailleMax: number; maxCar: number; maxMots: number };
  ecranCoupe: {
    haut: number;
    etapes: { haut: number; bas: number; ecart: number };
    questions: { haut: number; bas: number; centreX: number; largeurCarte: number };
    ligneDuTemps: { y: number; x0: number; x1: number; rappelY: number };
  };
  derriereTete: { largeur: number };
};
export type Montage = { source: string; images: number; langue: "fr" | "en"; contourFlou: boolean; da: Da; lignes: Ligne[] };

/** Décale son contenu pour que le milieu de l'image tombe sur `centreX` (zone libre à gauche des boutons). */
const Centrer: React.FC<{ centreX: number; children: React.ReactNode }> = ({ centreX, children }) => (
  <AbsoluteFill style={{ transform: `translateX(${centreX - W / 2}px)` }}>{children}</AbsoluteFill>
);

const Jusqua: React.FC<{ fin: number; children: React.ReactNode }> = ({ fin, children }) => (useCurrentFrame() / FPS < fin ? <>{children}</> : null);

const Film: React.FC<{ g: Geste }> = ({ g }) => (
  <InsertVideo src={g.src} debut={g.debut} fin={g.fin} x={g.x} y={g.y} largeur={g.largeur} largeurCss={g.largeurSource} hauteurCss={g.bas - g.haut} passages={g.passages} />
);

const Captures: React.FC<{ captures: Capture[] }> = ({ captures }) => (
  <>
    {captures.map((c, k) =>
      c.video ? (
        <Film key={k} g={{ ...c, passages: [{ debut: c.de, fin: c.de + c.fin - c.debut, hautCss: c.haut }] }} />
      ) : (
        <Jusqua key={k} fin={c.fin}>
          <CaptureKairn src={c.src} debut={c.debut} haut={c.haut} bas={c.bas} largeurSource={c.largeurSource} x={c.x} y={c.y} largeur={c.largeur} />
        </Jusqua>
      ),
    )}
  </>
);

/** Titre d'ouverture à la plus grande taille qui tienne dans la zone libre, en largeur comme en hauteur. */
const Titre: React.FC<{ mots: MotTitre[]; fin: number; da: Da["titre"] }> = ({ mots, fin, da }) => {
  const plusLarge = Math.max(...mots.map((m) => largeurTexte(m.texte.toUpperCase(), `900 100px ${polices.titre}`)));
  const taille = Math.floor(Math.min(da.tailleMax, (da.largeur / plusLarge) * 100, (da.bas - da.y) / (mots.length * 1.12)));
  return (
    <Centrer centreX={da.centreX}>
      <TitreOuverture mots={mots} fin={fin} y={da.y} taille={taille} accentClair />
    </Centrer>
  );
};

/** L'exemple de la vidéo, rappelé en carte au-dessus de la ligne du temps : c'est cette phrase qui voyage. */
const Rappel: React.FC<{ phrase: string; debut: number; y: number; centreX: number }> = ({ phrase, debut, y, centreX }) => {
  const p = interpolate(useCurrentFrame() / FPS, [debut, debut + 0.28], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: courbe });
  return (
    <div style={{ position: "absolute", left: centreX - 375, width: 750, top: y, padding: "30px 40px", boxSizing: "border-box", borderRadius: 36, background: couleurs.papier, boxShadow: "0 24px 60px rgba(0,0,0,0.45)", textAlign: "center", opacity: p, transform: `translateY(${(1 - p) * 12}px)`, fontFamily: polices.texte, fontWeight: 700, fontSize: 44, lineHeight: 1.22, letterSpacing: "-0.02em", color: couleurs.nuit, textWrap: "balance" }}>
      {phrase}
    </div>
  );
};

/** Ce qui passe derrière la personne ; chaque illustration anime elle-même son entrée, sauf le texte et le chronomètre. */
const Derriere: React.FC<{ v: Visuel; da: Da }> = ({ v, da }) => {
  if (v.type === "derriere-tete") return <TexteDerriere texte={v.texte} basY={v.basY} largeur={da.derriereTete.largeur} />;
  if (v.type === "chronometre") {
    // Le composant dessine son cadran centré en (540, 400) : on le réduit et on l'amène derrière la tête
    return (
      <AbsoluteFill style={{ transformOrigin: "540px 400px", transform: `translate(${v.cx - 540}px, ${v.cy - 400}px) scale(${v.echelle})` }}>
        <Sequence from={Math.round(v.debut * FPS)} layout="none"><Chrono duree={v.duree} minutes={v.minutes} /></Sequence>
      </AbsoluteFill>
    );
  }
  if ((v.type === "titre" || v.type === "icone-enregistrer") && v.icone) return <IconeEnregistrer {...v.icone} />;
  if ((v.type === "depot" || v.type === "bulle") && v.bulle) return <BulleIdee mode="derriere" {...v.bulle} />;
  return null;
};

const Haut: React.FC<{ v: Visuel; da: Da; langue: "fr" | "en" }> = ({ v, da, langue }) => {
  if (v.type === "questions") return <TransformationQuestions {...v} {...da.ecranCoupe.questions} etiquette={langue === "en" ? "YOU PASTE" : "TON DÉPÔT"} />;
  if (v.type === "ligne-du-temps") {
    const { y, x0, x1, rappelY } = da.ecranCoupe.ligneDuTemps;
    return (
      <>
        {v.rappel && <Rappel phrase={v.rappel} debut={v.apparition} y={rappelY} centreX={(x0 + x1) / 2} />}
        <LigneDuTemps apparition={v.apparition} loin={v.loin} libelleLoin={v.libelleLoin} pres={v.pres} joursLoin={v.joursLoin} joursPres={v.joursPres} efface langue={langue} y={y} x0={x0} x1={x1} />
      </>
    );
  }
  if (v.type !== "ecran-coupe") return null;
  const { haut, bas, ecart } = da.ecranCoupe.etapes;
  return (
    <>
      {v.captures && <Captures captures={v.captures} />}
      {v.etapes && <EtapesFil etapes={v.etapes} haut={haut} bas={bas} ecart={ecart} />}
    </>
  );
};

const Plan: React.FC<{ l: Ligne; source: string; da: Da; langue: "fr" | "en" }> = ({ l, source, da, langue }) => {
  const s = useCurrentFrame() / FPS;
  const decalage = l.image / FPS;
  const duree = l.images / FPS;
  const { visuel: v, coupe, masque } = l;
  const origine = `${l.origineX}% 35%`;
  const sous = da.sousTitres;
  // Deux lignes en écran coupé à la suite : la carte est déjà en place au début, et y reste à la fin
  const debutCoupe = coupe?.ouvert ? -1 : 0;
  const finCoupe = coupe?.reste ? duree + 1 : duree;
  const y = (t: number) => (coupe ? sous.y + (sous.yCoupe - sous.y) * progressionEcranCoupe(t, debutCoupe, finCoupe) : sous.y);
  const zoom = v?.type === "titre" ? l.zoom * zoomTitre(s, v.mots, v.fin) : l.zoom;
  return (
    <AbsoluteFill>
      {coupe && v ? (
        <EcranCoupe video={source} decalage={decalage} debut={debutCoupe} fin={finCoupe} zoom={coupe.zoomCarte} centreX={coupe.centreX} cadrage={coupe.decalageCarte}>
          {/* EcranCoupe compte depuis `debut` : on ramène son contenu au début de la ligne */}
          <Sequence from={-debutCoupe * FPS} layout="none"><Haut v={v} da={da} langue={langue} /></Sequence>
        </EcranCoupe>
      ) : masque && v ? (
        <DerriereLaTete
          video={source}
          decalage={decalage}
          masques={`masques/l${l.ligne}`}
          masqueDebut={decalage + masque.debut / FPS}
          nbMasques={masque.images}
          debut={v.type === "derriere-tete" || v.type === "chronometre" ? v.debut : masque.debut / FPS}
          fin={(masque.debut + masque.images) / FPS}
          zoom={zoom}
          origine={origine}
          fondu={v.type === "derriere-tete" || v.type === "chronometre"}
        >
          <Derriere v={v} da={da} />
        </DerriereLaTete>
      ) : (
        <AbsoluteFill style={{ transform: `scale(${zoom})`, transformOrigin: origine }}>
          <Prise video={source} decalage={decalage} />
        </AbsoluteFill>
      )}
      {v?.type === "capture" && <Captures captures={v.captures} />}
      {v?.type === "depot" && (
        <>
          <Film g={v.depot} />
          {v.resultat && <Captures captures={[v.resultat]} />}
          {v.bulle && <BulleIdee mode="devant" {...v.bulle} />}
        </>
      )}
      {v?.type === "titre" && <Titre mots={v.mots} fin={v.fin} da={da.titre} />}
      {l.mots.length > 0 && (
        <Centrer centreX={sous.centreX}>
          <SousTitre mots={l.mots} motCle={l.motCle ?? undefined} y={y} largeur={sous.largeur} tailleMax={sous.tailleMax} maxCar={sous.maxCar} maxMots={sous.maxMots} />
        </Centrer>
      )}
    </AbsoluteFill>
  );
};

export const Video: React.FC<Montage> = ({ source, langue, contourFlou, da, lignes }) => {
  appliquerDa(da);
  const [pret, setPret] = useState(false);
  const [attente] = useState(() => delayRender("polices avant mesure"));
  useEffect(() => {
    policesPretes.then(() => setPret(true), () => setPret(true));
  }, []);
  useEffect(() => {
    if (pret) continueRender(attente);
  }, [pret, attente]);
  if (!pret) return null;
  return (
    <StyleSousTitres.Provider value={da.sousTitres.style}>
      <AbsoluteFill style={{ background: "#000" }}>
        {lignes.map((l) => (
          <Sequence key={l.ligne} from={l.image} durationInFrames={l.images} name={`Ligne ${l.ligne}`}>
            <Plan l={l} source={source} da={da} langue={langue} />
          </Sequence>
        ))}
        {contourFlou && <ContourFlou flou={da.contourFlou.flou} bord={da.contourFlou.bord} />}
      </AbsoluteFill>
    </StyleSousTitres.Provider>
  );
};
