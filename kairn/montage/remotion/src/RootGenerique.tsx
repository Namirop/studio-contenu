import React from "react";
import { Composition } from "remotion";
import { FPS, H, W } from "./da";
import { chargerPolices } from "./polices";
import { type Montage, Video } from "./Video";

chargerPolices();

const VIDE: Montage = {
  source: "",
  images: 1,
  contourFlou: false,
  lignes: [],
  da: {
    contourFlou: { flou: 12, bord: 7 },
    titre: { centreX: 540, largeur: 756, y: 940, bas: 1245, tailleMax: 92 },
    sousTitres: { style: "ligne", centreX: 540, largeur: 756, y: 1075, tailleMax: 74, maxCar: 15, maxMots: 4 },
    ecranCoupe: { etapes: { haut: 290, bas: 890 } },
    derriereTete: { largeur: 940 },
  },
};

/** Le montage résolu (lib/plan.mjs, resoudre) arrive en entrée du rendu : `--props=montage.json`. */
export const RootGenerique: React.FC = () => (
  <Composition id="Video" component={Video} defaultProps={VIDE} durationInFrames={1} fps={FPS} width={W} height={H} calculateMetadata={({ props }) => ({ durationInFrames: props.images })} />
);
