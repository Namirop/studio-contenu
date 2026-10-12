import React from "react";
import { OffthreadVideo, staticFile } from "remotion";
import { FPS } from "../da";

/**
 * La prise montée : un seul fichier déjà dérushé (derush/apercu.mp4 ré-encodé, images clés toutes les 10 images), lu
 * en continu. Lire les segments du rush un par un faisait décrocher le compositeur de Remotion aux sauts de segment.
 * `decalage` = temps monté du début de la composition. Remplit son conteneur ; le cadrage se fait par le parent.
 */
export const Prise: React.FC<{ video: string; decalage?: number; style?: React.CSSProperties }> = ({ video, decalage = 0, style }) => (
  <OffthreadVideo
    src={staticFile(video)}
    startFrom={Math.round(decalage * FPS)}
    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", ...style }}
  />
);
