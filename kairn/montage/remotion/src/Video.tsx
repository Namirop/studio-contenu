import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, Sequence, useCurrentFrame } from "remotion";
import { CaptureKairn } from "./composants/CaptureKairn";
import { ContourFlou } from "./composants/ContourFlou";
import { DerriereLaTete } from "./composants/DerriereLaTete";
import { EcranCoupe, progressionEcranCoupe } from "./composants/EcranCoupe";
import { EtapesFil } from "./composants/EtapesFil";
import { TexteDerriere } from "./composants/illustrations/TexteDerriere";
import { InsertVideo } from "./composants/InsertVideo";
import { Prise } from "./composants/Prise";
import { SousTitre, type StyleSousTitre, StyleSousTitres } from "./composants/SousTitre";
import { type MotTitre, TitreOuverture, zoomTitre } from "./composants/TitreOuverture";
import { appliquerDa, couleurs, ecranCoupe, FPS, polices, W } from "./da";
import { largeurTexte } from "./lib/mesure";
import { policesPretes } from "./polices";
import type { Mot } from "./timeline";

/**
 * Composition générique d'une vidéo face caméra : aucune ligne de code propre à une vidéo. Elle rend un montage résolu
 * (kairn/montage/lib/plan.mjs, `resoudre`), tiré du plan.json de la vidéo, du dérush et de la DA du compte. Temps des
 * visuels en secondes depuis le début de leur ligne.
 */
type Capture = { src: string; video: boolean; de: number; debut: number; fin: number; haut: number; bas: number; largeurSource: number; x: number; y: number; largeur: number };
type Carte = { zoomCarte: number; centreX: number; decalageCarte: number };
type Visuel =
  | { type: "titre"; mots: MotTitre[]; fin: number }
  | { type: "capture"; captures: Capture[] }
  | ({ type: "ecran-coupe"; captures?: Capture[]; etapes?: { texte: string; t: number }[] } & Carte)
  | { type: "derriere-tete"; texte: string; debut: number; basY: number; masqueDebut: number; masqueImages: number };
type Ligne = { ligne: number; image: number; images: number; zoom: number; origineX: number; motCle: string | null; mots: Mot[]; visuel: Visuel | null };
type Da = {
  couleurs?: Partial<typeof couleurs>;
  polices?: Partial<typeof polices>;
  contourFlou: { flou: number; bord: number };
  titre: { centreX: number; largeur: number; y: number; bas: number; tailleMax: number };
  sousTitres: { style: StyleSousTitre; centreX: number; largeur: number; y: number; tailleMax: number; maxCar: number; maxMots: number };
  ecranCoupe: { etapes: { haut: number; bas: number } };
  derriereTete: { largeur: number };
};
export type Montage = { source: string; images: number; contourFlou: boolean; da: Da; lignes: Ligne[] };

/** Décale son contenu pour que le milieu de l'image tombe sur `centreX` (zone libre à gauche des boutons). */
const Centrer: React.FC<{ centreX: number; children: React.ReactNode }> = ({ centreX, children }) => (
  <AbsoluteFill style={{ transform: `translateX(${centreX - W / 2}px)` }}>{children}</AbsoluteFill>
);

const Captures: React.FC<{ captures: Capture[] }> = ({ captures }) => (
  <>
    {captures.map((c, k) =>
      c.video ? (
        <InsertVideo
          key={k}
          src={c.src}
          debut={c.debut}
          fin={c.fin}
          x={c.x}
          y={c.y}
          largeur={c.largeur}
          largeurCss={c.largeurSource}
          hauteurCss={c.bas - c.haut}
          passages={[{ debut: c.de, fin: c.de + c.fin - c.debut, hautCss: c.haut }]}
        />
      ) : (
        <Jusqua key={k} fin={c.fin}>
          <CaptureKairn src={c.src} debut={c.debut} haut={c.haut} bas={c.bas} largeurSource={c.largeurSource} x={c.x} y={c.y} largeur={c.largeur} />
        </Jusqua>
      ),
    )}
  </>
);

const Jusqua: React.FC<{ fin: number; children: React.ReactNode }> = ({ fin, children }) => (useCurrentFrame() / FPS < fin ? <>{children}</> : null);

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

const Plan: React.FC<{ l: Ligne; source: string; da: Da }> = ({ l, source, da }) => {
  const s = useCurrentFrame() / FPS;
  const decalage = l.image / FPS;
  const duree = l.images / FPS;
  const v = l.visuel;
  const origine = `${l.origineX}% 35%`;
  const sous = da.sousTitres;
  const coupe = v?.type === "ecran-coupe";
  // Écran coupé : les sous-titres suivent le haut de la carte
  const y = (t: number) => (coupe ? sous.y + (ecranCoupe.haut - sous.y) * progressionEcranCoupe(t, 0, duree) : sous.y);
  const zoom = v?.type === "titre" ? l.zoom * zoomTitre(s, v.mots, v.fin) : l.zoom;
  return (
    <AbsoluteFill>
      {v?.type === "derriere-tete" ? (
        <DerriereLaTete video={source} decalage={decalage} masques={`masques/l${l.ligne}`} masqueDebut={decalage + v.masqueDebut / FPS} nbMasques={v.masqueImages} debut={v.debut} fin={duree + 1} zoom={zoom} origine={origine}>
          <TexteDerriere texte={v.texte} basY={v.basY} largeur={da.derriereTete.largeur} />
        </DerriereLaTete>
      ) : coupe ? (
        <EcranCoupe video={source} decalage={decalage} debut={0} fin={duree} zoom={v.zoomCarte} centreX={v.centreX} cadrage={v.decalageCarte}>
          {v.captures && <Captures captures={v.captures} />}
          {v.etapes && <EtapesFil etapes={v.etapes} haut={da.ecranCoupe.etapes.haut} bas={da.ecranCoupe.etapes.bas} />}
        </EcranCoupe>
      ) : (
        <AbsoluteFill style={{ transform: `scale(${zoom})`, transformOrigin: origine }}>
          <Prise video={source} decalage={decalage} />
        </AbsoluteFill>
      )}
      {v?.type === "capture" && <Captures captures={v.captures} />}
      {v?.type === "titre" && <Titre mots={v.mots} fin={v.fin} da={da.titre} />}
      {l.mots.length > 0 && (
        <Centrer centreX={sous.centreX}>
          <SousTitre mots={l.mots} motCle={l.motCle ?? undefined} y={y} largeur={sous.largeur} tailleMax={sous.tailleMax} maxCar={sous.maxCar} maxMots={sous.maxMots} />
        </Centrer>
      )}
    </AbsoluteFill>
  );
};

export const Video: React.FC<Montage> = ({ source, contourFlou, da, lignes }) => {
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
            <Plan l={l} source={source} da={da} />
          </Sequence>
        ))}
        {contourFlou && <ContourFlou flou={da.contourFlou.flou} bord={da.contourFlou.bord} />}
      </AbsoluteFill>
    </StyleSousTitres.Provider>
  );
};
