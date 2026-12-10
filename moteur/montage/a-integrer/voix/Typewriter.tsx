import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";

type Props = {
  text: string;
  startFrame: number;
  typeFrames: number;
  // Avec voix : [temps depuis le début de l'audio (s), part du texte dite].
  // Le texte finit de s'écrire quand la voix finit de le dire.
  curve?: [number, number][];
};

// Le texte complet est toujours rendu (partie non écrite transparente) :
// la taille du cadre est fixée dès l'apparition, rien ne saute pendant l'écriture.
export const Typewriter: React.FC<Props> = ({ text, startFrame, typeFrames, curve }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const chars = Array.from(text);

  let progress: number;
  if (curve && curve.length >= 2) {
    progress = interpolate(
      (frame - startFrame) / fps,
      curve.map(([time]) => time),
      curve.map(([, part]) => part),
      { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
    );
  } else {
    progress = typeFrames > 0 ? (frame - startFrame) / typeFrames : 1;
  }
  const visible = Math.max(0, Math.min(chars.length, Math.round(progress * chars.length)));

  return (
    <>
      {chars.slice(0, visible).join("")}
      <span style={{ color: "transparent" }}>{chars.slice(visible).join("")}</span>
    </>
  );
};
