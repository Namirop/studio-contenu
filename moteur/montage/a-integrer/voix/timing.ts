import { theme } from "../theme";
import type { Case, Episode } from "./schema";

// Voix d'une réplique (public/audio/<épisode>/manifest.json)
export type VoiceLine = {
  file: string; // chemin dans public/
  durationSec: number;
  curve: [number, number][]; // [temps (s), part du texte dite]
};
// Par case, par index de réplique (cartouche d'abord, puis bulles)
export type VoiceMap = Record<string, (VoiceLine | null)[]>;

export type TextCue = {
  appearFrame: number; // apparition du cadre (cartouche / bulle)
  typeStartFrame: number; // début de la machine à écrire
  typeFrames: number;
  voice?: VoiceLine & { durationFrames: number }; // démarre à appearFrame
};

export type CaseTiming = {
  durationInFrames: number;
  cartouche: TextCue | null;
  bubbles: TextCue[];
};

const { fps } = theme.video;
const t = theme.timing;
const v = theme.voice;
export const sec = (s: number) => Math.round(s * fps);

export const charCount = (text: string) => Array.from(text).length;

export const typeFramesFor = (text: string) =>
  Math.ceil((charCount(text) / t.charsPerSecond) * fps);

// Réplique criée : tout en majuscules, ou terminée par « ! » / « ?! »
export const isShout = (text: string) => {
  const letters = text.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "");
  return (
    /!\s*$/.test(text) ||
    (letters.length >= 2 && letters === letters.toLocaleUpperCase("fr-FR"))
  );
};

export const computeCaseTiming = (
  c: Case,
  leadInFrames: number = sec(t.leadInSec),
  voices: (VoiceLine | null)[] = [],
): CaseTiming => {
  let cursor = leadInFrames;
  let hasText = false;
  let hasVoice = false;
  let line = 0;

  // Avec voix : le texte apparaît au début de son audio et s'écrit au rythme de la
  // voix ; la réplique suivante démarre lineGapSec après. Sans voix : timing provisoire.
  const cue = (text: string, popFrames: number): TextCue => {
    const voice = voices[line++];
    if (hasText) cursor += voice ? sec(v.lineGapSec) : sec(t.pauseSec);
    hasText = true;
    const appearFrame = cursor;
    if (voice) {
      hasVoice = true;
      const durationFrames = Math.max(1, Math.ceil(voice.durationSec * fps));
      cursor += durationFrames;
      return {
        appearFrame,
        typeStartFrame: appearFrame,
        typeFrames: durationFrames,
        voice: { ...voice, durationFrames },
      };
    }
    const typeStartFrame = appearFrame + popFrames;
    const typeFrames = typeFramesFor(text);
    cursor = typeStartFrame + typeFrames;
    return { appearFrame, typeStartFrame, typeFrames };
  };

  // Le cartouche s'écrit pendant son apparition
  const cartouche = c.cartouche ? cue(c.cartouche, 0) : null;
  const bubbles = c.bubbles.map((b) => cue(b.text, theme.bubble.popFrames));

  let durationInFrames: number;
  if (c.durationSec !== undefined) {
    durationInFrames = sec(c.durationSec);
  } else if (!hasText) {
    durationInFrames = Math.max(sec(v.silentCaseSec), leadInFrames + sec(t.readPadSec));
  } else if (hasVoice) {
    durationInFrames = cursor + sec(v.readPadSec);
  } else {
    durationInFrames = Math.max(cursor + sec(t.readPadSec), sec(t.minCaseSec));
  }

  return { durationInFrames, cartouche, bubbles };
};

// Durées de l'épisode : la 1re case enchaîne son cartouche sur l'accroche,
// la dernière est prolongée pour la sortie (tenue + fermeture en iris).
export const outroFrames = () => sec(theme.outro.holdSec) + sec(theme.outro.irisSec);

export const episodeTimings = (episode: Episode, voices: VoiceMap = {}): CaseTiming[] =>
  episode.cases.map((c, i) => {
    const timing = computeCaseTiming(
      c,
      i === 0 ? theme.intro.cartoucheAt : sec(t.leadInSec),
      voices[c.id] ?? [],
    );
    if (i === episode.cases.length - 1) {
      return { ...timing, durationInFrames: timing.durationInFrames + outroFrames() };
    }
    return timing;
  });

// Chevauchement avec la case précédente (fondu, whip) : raccourcit la vidéo
export const transitionFrames = (episode: Episode, index: number) => {
  if (index === 0) return 0;
  const effect = episode.cases[index].effect;
  if (effect === "fondu") return theme.camera.fadeFrames;
  if (effect === "whip") return theme.camera.whipFrames;
  return 0;
};

// Frame de début de chaque case dans la vidéo
export const caseStarts = (episode: Episode, timings: CaseTiming[]) => {
  const starts: number[] = [];
  let cursor = 0;
  episode.cases.forEach((_, i) => {
    cursor -= transitionFrames(episode, i);
    starts.push(cursor);
    cursor += timings[i].durationInFrames;
  });
  return { starts, total: cursor };
};

export const computeEpisodeDuration = (episode: Episode, voices: VoiceMap = {}) =>
  caseStarts(episode, episodeTimings(episode, voices)).total;

// Intervalles (frames absolues) où une voix parle : pour le ducking
export const voiceIntervals = (timings: CaseTiming[], starts: number[]) =>
  timings.flatMap((tm, i) =>
    [tm.cartouche, ...tm.bubbles]
      .filter((c): c is TextCue => !!c?.voice)
      .map((c) => [starts[i] + c.appearFrame, starts[i] + c.appearFrame + c.voice!.durationFrames] as const),
  );

// Gain des ambiances / bruitages à une frame absolue (1 = plein, baisse pendant les voix)
export const duckGain = (frame: number, intervals: readonly (readonly [number, number])[]) => {
  const low = 10 ** (v.duckDb / 20);
  const attack = Math.max(1, sec(v.duckAttackSec));
  const release = Math.max(1, sec(v.duckReleaseSec));
  let gain = 1;
  for (const [s, e] of intervals) {
    let g = 1;
    if (frame >= s && frame <= e) g = low;
    else if (frame < s && frame >= s - attack) g = 1 - (1 - low) * ((frame - (s - attack)) / attack);
    else if (frame > e && frame <= e + release) g = low + (1 - low) * ((frame - e) / release);
    gain = Math.min(gain, g);
  }
  return gain;
};
