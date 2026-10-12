import React from "react";
import { Composition } from "remotion";
import { FPS, H, W } from "./da";
import { chargerPolices } from "./polices";
import { DUREE_VIDEO1, Video1 } from "./Video1";

chargerPolices();

/**
 * Compositions rendues. « Video1 » = version retenue (ligne 5 : la bulle de l'idée) ; « Video1-defilement » = variante
 * de la ligne 5 (le fil de vidéos défile derrière la tête), gardée comme option.
 */
export const Root: React.FC = () => (
  <>
    <Composition id="Video1" component={Video1} durationInFrames={DUREE_VIDEO1} fps={FPS} width={W} height={H} />
    <Composition id="Video1-defilement" component={Video1} defaultProps={{ ligne5: "defilement" as const }} durationInFrames={DUREE_VIDEO1} fps={FPS} width={W} height={H} />
  </>
);
