import React, { createContext, useContext } from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import edlVideo1 from "../public/video1/edl.json";
import { TransformationQuestions } from "./composants/TransformationQuestions";
import questionsVideo1 from "../public/video1/questions.json";
import { ContourFlou } from "./composants/ContourFlou";
import { DerriereLaTete } from "./composants/DerriereLaTete";
import { EcranCoupe, progressionEcranCoupe } from "./composants/EcranCoupe";
import { TexteDerriere } from "./composants/illustrations/TexteDerriere";
import { LigneDuTemps } from "./composants/illustrations/LigneDuTemps";
import { BulleIdee } from "./composants/illustrations/BulleIdee";
import { Defilement, type VideoFil } from "./composants/illustrations/Defilement";
import { Chrono } from "./composants/illustrations/Chrono";
import { IconeEnregistrer } from "./composants/illustrations/IconeEnregistrer";
import { hauteurInsert, InsertVideo } from "./composants/InsertVideo";
import { EtapesFil } from "./composants/EtapesFil";
import { Prise } from "./composants/Prise";
import { SousTitre, type StyleSousTitre, StyleSousTitres } from "./composants/SousTitre";
import { TitreOuverture, zoomTitre } from "./composants/TitreOuverture";
import { ecranCoupe, FPS, H, W } from "./da";
import { bornesLigne, type Edl, motsMontes } from "./timeline";

/**
 * Vidéo 1 complète (plan : videos/1/plan.json). Une séquence par ligne ; dans chaque séquence le temps repart de 0 et
 * `decalage` = début de la ligne sur la timeline montée. Cadrage alterné normal / serré (×1,12), écrans coupés aux
 * lignes 3 et 6, insert du dépôt en ligne 5, chronomètre derrière la tête en ligne 8. Contour flou par-dessus tout.
 */
const edl = edlVideo1 as Edl;
const VIDEO = "video1/prise.mp4";
const SOUS_TITRE_Y = 0.56 * H;
const SERRE = 1.12;
// Ligne 8 plus serrée : en fin de ligne 7 Romain se penche vers la caméra, à ×1,12 la coupe donnait un effet de dézoom
const SERRE_L8 = 1.24;
export const DUREE_VIDEO1 = Math.round(edl.dureeMontee * FPS);

const ligne = (n: number) => {
  const b = bornesLigne(edl, n);
  const mots = motsMontes(edl, n);
  /** Temps (relatif à la ligne) du premier mot qui commence par `debut`. */
  const t = (debut: string) => (mots.find((m) => m.mot.toLowerCase().startsWith(debut))?.debut ?? b.debut) - b.debut;
  return { ...b, duree: b.fin - b.debut, mots, t };
};

const Facecam: React.FC<{ decalage: number; serre?: boolean; zoom?: number }> = ({ decalage, serre, zoom }) => (
  <AbsoluteFill style={{ transform: `scale(${zoom ?? (serre ? SERRE : 1)})`, transformOrigin: "50% 35%" }}>
    <Prise video={VIDEO} decalage={decalage} />
  </AbsoluteFill>
);

const Seq: React.FC<{ n: number; children: React.ReactNode }> = ({ n, children }) => {
  const l = ligne(n);
  return (
    <Sequence from={Math.round(l.debut * FPS)} durationInFrames={Math.round(l.duree * FPS)} name={`Ligne ${n}`}>
      <AbsoluteFill>{children}</AbsoluteFill>
    </Sequence>
  );
};

const L1: React.FC = () => {
  const l = ligne(1);
  const s = useCurrentFrame() / FPS;
  const titre = [
    { texte: "Arrête", t: l.t("arr") },
    { texte: "d'enregistrer", t: l.t("d'enr") },
    { texte: "tes TikToks", t: l.t("tes"), accent: true },
  ];
  return (
    <>
      {/* Sur « d'enregistrer », l'icône « enregistrer » de TikTok sort de derrière l'épaule droite, puis on appuie dessus */}
      <DerriereLaTete video={VIDEO} decalage={l.debut} masques="video1/masque-l1" masqueDebut={0} nbMasques={74} debut={0} fin={l.duree} zoom={zoomTitre(s, titre, l.duree)} fondu={false}>
        <IconeEnregistrer sortie={l.t("d'enr")} appui={l.t("d'enr") + 0.5} />
      </DerriereLaTete>
      <TitreOuverture mots={titre} fin={l.duree} accentClair />
    </>
  );
};

const L3: React.FC = () => {
  const l = ligne(3);
  const etapes = [
    { texte: "Tu vois l'info", t: 0.32 },
    { texte: "Tu la revois à temps", t: l.t("revoir") },
    { texte: "Tu la retiens", t: l.t("moment") },
  ];
  return (
    <>
      <EcranCoupe video={VIDEO} decalage={l.debut} debut={0} fin={l.duree}>
        <EtapesFil etapes={etapes} haut={110} bas={870} />
      </EcranCoupe>
      <SousTitre mots={l.mots} decalage={l.debut} motCle="revoir" y={(s) => SOUS_TITRE_Y + (ecranCoupe.haut - SOUS_TITRE_Y) * progressionEcranCoupe(s, 0, l.duree)} />
    </>
  );
};

/** Ligne 5 : « bulle » (l'idée sort de la tête et plonge dans le dépôt) ou « defilement » (le fil défile derrière la tête). */
export type VarianteL5 = "bulle" | "defilement";
const VarianteLigne5 = createContext<VarianteL5>("bulle");

/** Le fil de la variante « défilement » : des vidéos éducatives courtes, puis celle qui apprend l'expression. */
const FIL: VideoFil[] = [
  { fond: "linear-gradient(160deg, #2b3a55 0%, #121a2b 100%)", legende: "Pourquoi le ciel est bleu" },
  { fond: "linear-gradient(160deg, #24474a 0%, #0f2224 100%)", legende: "3 raccourcis clavier à connaître" },
  { fond: "linear-gradient(160deg, #46344f 0%, #1c1422 100%)", legende: "Verdun en 60 secondes" },
  { fond: "linear-gradient(160deg, #3d3f46 0%, #17181c 100%)", legende: "S'endormir en 2 minutes" },
  { fond: "linear-gradient(160deg, #2f3d4f 0%, #101823 100%)", legende: "Le mot le plus long du français" },
  { fond: "linear-gradient(160deg, #1d3557 0%, #0b1220 100%)", legende: "« I'm rooting for you »", sousLegende: "= je te soutiens" },
];

const INSERT = { y: 170, largeur: Math.round((1380 * 390) / 844), hauteurCss: 844 };

const L5: React.FC = () => {
  const l = ligne(5);
  const debutInsert = 12.19 - l.debut;
  const sousInsert = INSERT.y + hauteurInsert(INSERT.largeur, INSERT.hauteurCss) + 130;
  // L'idée apprise sort de derrière la tête sur « t'apprend », puis plonge dans le champ du dépôt (la phrase y apparaît à
  // 12,54 s monté : passage 1 du dépôt, collage à 1,5 s de l'enregistrement)
  const bulle = { sortie: l.t("t'apprend"), vol: 12.1 - l.debut, arrivee: 12.54 - l.debut, cible: { x: 530, y: 660 } };
  const variante = useContext(VarianteLigne5);
  return (
    <>
      {variante === "bulle" ? (
        <DerriereLaTete video={VIDEO} decalage={l.debut} masques="video1/masque-l5" masqueDebut={l.debut} nbMasques={51} debut={0} fin={bulle.vol} zoom={SERRE} fondu={false}>
          <BulleIdee mode="derriere" {...bulle} />
        </DerriereLaTete>
      ) : (
        // Le fil défile derrière la tête dès « Dès qu'un TikTok » et s'arrête sur « t'apprend un truc »
        <DerriereLaTete video={VIDEO} decalage={l.debut} masques="video1/masque-l5" masqueDebut={l.debut} nbMasques={51} debut={0} fin={debutInsert + 0.2} zoom={SERRE} fondu={false}>
          <Defilement videos={FIL} debut={l.t("dès")} arret={l.t("t'apprend") + 0.15} />
        </DerriereLaTete>
      )}
      <InsertVideo
        src="video1/depot.mp4"
        debut={debutInsert}
        fin={l.duree}
        x={(W - INSERT.largeur) / 2}
        y={INSERT.y}
        largeur={INSERT.largeur}
        hauteurCss={INSERT.hauteurCss}
        passages={[
          { debut: 1.15, fin: 1.85, hautCss: 0 },
          { debut: 2.45, fin: 3.05, hautCss: 0 },
          { debut: 4.0, fin: 5.63, hautCss: 0 },
        ]}
      />
      {variante === "bulle" && <BulleIdee mode="devant" {...bulle} />}
      <SousTitre mots={l.mots} decalage={l.debut} motCle="Kairn" y={(s) => (s >= debutInsert ? sousInsert : SOUS_TITRE_Y)} />
    </>
  );
};

const L6: React.FC = () => {
  const l = ligne(6);
  return (
    <>
      <EcranCoupe video={VIDEO} decalage={l.debut} debut={0} fin={l.duree}>
        <TransformationQuestions
          phrase="« I'm rooting for you » veut dire « je te soutiens »."
          questions={questionsVideo1.questions}
          depot={0.12}
          transforme={l.t("questions") - 0.1}
          repose={l.t("repose")}
          appui={l.t("avant")}
          capture="video1/question.png"
        />
      </EcranCoupe>
      <SousTitre mots={l.mots} decalage={l.debut} motCle="questions" y={(s) => SOUS_TITRE_Y + (ecranCoupe.haut - SOUS_TITRE_Y) * progressionEcranCoupe(s, 0, l.duree)} />
    </>
  );
};

const L7: React.FC = () => {
  const l = ligne(7);
  return (
    <>
      <Facecam decalage={l.debut} />
      <LigneDuTemps apparition={0.02} loin={l.t("longtemps")} libelleLoin={l.t("revenir")} pres={l.t("plantes")} />
      <SousTitre mots={l.mots} decalage={l.debut} motCle="vite." y={SOUS_TITRE_Y} />
    </>
  );
};

const L8: React.FC = () => {
  const l = ligne(8);
  return (
    <>
      <DerriereLaTete video={VIDEO} decalage={l.debut} masques="video1/masque-l8" masqueDebut={l.debut} nbMasques={92} debut={0.06} fin={l.duree} zoom={SERRE_L8}>
        <Chrono />
      </DerriereLaTete>
      <SousTitre mots={l.mots} decalage={l.debut} motCle="gardes" y={SOUS_TITRE_Y} />
    </>
  );
};

const L9: React.FC = () => {
  const l = ligne(9);
  return (
    <>
      {/* Sur « mais cette fois-ci », « kairn.me » en grand apparaît derrière la tête jusqu'à la fin */}
      <DerriereLaTete video={VIDEO} decalage={l.debut} masques="video1/masque-l9" masqueDebut={l.debut} nbMasques={156} debut={l.t("mais")} fin={l.duree + 1}>
        <TexteDerriere texte="kairn.me" />
      </DerriereLaTete>
      <SousTitre mots={l.mots} decalage={l.debut} motCle="reviens-y." y={SOUS_TITRE_Y} />
    </>
  );
};

const Simple: React.FC<{ n: number; serre?: boolean; motCle?: string }> = ({ n, serre, motCle }) => {
  const l = ligne(n);
  return (
    <>
      <Facecam decalage={l.debut} serre={serre} />
      <SousTitre mots={l.mots} decalage={l.debut} motCle={motCle} y={SOUS_TITRE_Y} />
    </>
  );
};

export const Video1: React.FC<{ sousTitres?: StyleSousTitre; ligne5?: VarianteL5 }> = ({ sousTitres = "ligne", ligne5 = "bulle" }) => (
  <VarianteLigne5.Provider value={ligne5}>
  <StyleSousTitres.Provider value={sousTitres}>
  <AbsoluteFill style={{ background: "#000" }}>
    <Seq n={1}><L1 /></Seq>
    <Seq n={2}><Simple n={2} serre motCle="reporter." /></Seq>
    <Seq n={3}><L3 /></Seq>
    <Seq n={4}><Simple n={4} /></Seq>
    <Seq n={5}><L5 /></Seq>
    <Seq n={6}><L6 /></Seq>
    <Seq n={7}><L7 /></Seq>
    <Seq n={8}><L8 /></Seq>
    <Seq n={9}><L9 /></Seq>
    <ContourFlou />
  </AbsoluteFill>
  </StyleSousTitres.Provider>
  </VarianteLigne5.Provider>
);

export const VIDEO1 = { largeur: W, hauteur: H };
