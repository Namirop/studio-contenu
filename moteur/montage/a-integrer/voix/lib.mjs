// Outils communs au casting des voix (Node 20+, sans dépendance).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DIR = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(DIR, "..", "..");
export const CANDIDATES = path.join(DIR, "candidates.json");
export const API = "https://api.elevenlabs.io";

// Clé lue dans .env (ELEVENLABS_API_KEY), jamais écrite ailleurs
export const loadKey = () => {
  const envFile = path.join(ROOT, ".env");
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) {
    console.error("ELEVENLABS_API_KEY manquante : la renseigner dans .env (voir .env.example).");
    process.exit(1);
  }
  return key;
};

export const api = async (key, route, { method = "GET", body, raw = false } = {}) => {
  const res = await fetch(API + route, {
    method,
    headers: {
      "xi-api-key": key,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    const err = new Error(`${method} ${route} → ${res.status} ${text.slice(0, 400)}`);
    err.status = res.status;
    err.body = text;
    throw err;
  }
  return raw ? res : res.json();
};

export const readJson = (file, fallback) =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;

export const writeJson = (file, data) =>
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");

// --role a,b --flag → { role: ["a","b"], flag: true }
export const parseArgs = (argv) => {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const name = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[name] = true;
    else {
      out[name] = next;
      i++;
    }
  }
  return out;
};

// Rôles : profil recherché (docs/bible-univers.md) et répliques test (brief phase 3)
export const ROLES = {
  narrateur: {
    label: "Narrateur",
    profile: "Homme, grave, cinématique, style bande-annonce, pauses dramatiques",
    ages: ["middle_aged", "old"],
    keywords: [
      "narrator", "deep", "trailer", "epic", "documentary", "storyteller", "cinematic",
      "narrateur", "grave", "bande-annonce", "épique", "documentaire", "conteur",
    ],
    useCases: ["narrative_story", "informative_educational", "entertainment_tv"],
    lines: [
      "Cette nuit-là, deux hommes allaient défier le destin.",
      "Évidemment que je le savais.",
    ],
    settings: { stability: 0.6, similarity_boost: 0.8, style: 0.35, speed: 0.95 },
  },
  lucien: {
    label: "Lucien",
    profile: "Homme ~30 ans, énergique, un peu aigu, rapide, expressif",
    ages: ["young", "middle_aged"],
    keywords: [
      "young", "energetic", "expressive", "conversational", "character", "dynamic",
      "jeune", "énergique", "dynamique", "expressif", "enthousiaste",
    ],
    useCases: ["characters_animation", "conversational", "social_media"],
    lines: ["Neuf minutes. Exactement.", "Tu le savais ?!"],
    settings: { stability: 0.3, similarity_boost: 0.8, style: 0.6, speed: 1.05 },
  },
  bastien: {
    label: "Bastien",
    // Casting 2 : voix nette (studio), naturelle et expressive ; le côté las et
    // pince-sans-rire vient du jeu, pas d'une voix plate ou étouffée
    profile: "Homme ~30 ans, voix nette (qualité studio), naturelle et expressive, posé, pince-sans-rire",
    ages: ["young", "middle_aged"],
    keywords: [
      "natural", "expressive", "conversational", "casual", "authentic", "clear", "calm",
      "podcast", "relaxed", "deadpan", "warm",
      "naturel", "expressif", "authentique", "clair", "posé", "décontracté",
    ],
    useCases: ["conversational", "characters_animation", "social_media"],
    // Voix enregistrées en studio (clones professionnels) favorisées
    preferCategories: { professional: 4, high_quality: 3 },
    popularityWeight: 2,
    lines: ["Il drache, Lucien. C'est à deux cents mètres.", "Lucien."],
    settings: { stability: 0.45, similarity_boost: 0.8, style: 0.3, speed: 1.0 },
  },
  didier: {
    label: "Didier",
    profile: "Homme ~55-60 ans, blasé, voix un peu usée",
    ages: ["old", "middle_aged"],
    keywords: [
      "old", "mature", "gruff", "raspy", "elderly", "weathered",
      "âgé", "vieux", "rauque", "mature", "bourru",
    ],
    useCases: ["characters_animation", "conversational"],
    lines: ["On ferme."],
    settings: { stability: 0.6, similarity_boost: 0.8, style: 0.2, speed: 0.95 },
  },
};
