---
role: Inventaire du code de montage extrait de voix-off-bd et de La Pie Détective avant leur archivage, en attente d'unification (lot 4, tâche 4.4).
---

# Code de montage à intégrer

Extrait le 10/12/2026. Rien ici n'est branché au moteur : les fichiers sont copiés ou déplacés **tels
quels**, leurs imports supposent encore leur projet d'origine. L'unification en une seule
synchronisation voix-texte se fait au lot 4 (`moteur/montage/synchro.mjs`).

## `voix/` — depuis `Desktop/voix-off-bd` (hors git, copie simple), 8 fichiers

| Fichier | Origine | Rôle |
|---|---|---|
| `audio.mjs` | `tools/voices/audio.mjs` | post-traitement local des voix : pauses raccourcies, niveau homogène |
| `generate.mjs` | `tools/voices/generate.mjs` | génération des voix d'un épisode avec timings (ElevenLabs, payant) |
| `lib.mjs` | `tools/voices/lib.mjs` | outils communs au casting des voix |
| `spoken.mjs` | `tools/voices/spoken.mjs` | texte parlé dérivé du texte affiché ; importé par `generate.mjs` |
| `timing.ts` | `src/lib/timing.ts` | calage des répliques sur leurs voix (Remotion) |
| `schema.ts` | `src/lib/schema.ts` | schéma Zod d'un épisode ; importé par `timing.ts` |
| `theme.ts` | `src/theme.ts` | réglages du rendu (police, couleurs, vitesses) ; importé par `timing.ts` |
| `Typewriter.tsx` | `src/components/Typewriter.tsx` | composant Remotion d'apparition progressive du texte |

Propre à l'ancien projet : le thème et le schéma de la BD, les chemins de `voix-off-bd`.

## `images-voix/` — depuis `lapiedetective/` (déplacés par `git mv`, historique conservé), 16 fichiers

| Fichier | Origine |
|---|---|
| `monter.mjs`, `controler-script.mjs`, `fiche-montage.md` | `lapiedetective/` |
| `montage.mjs`, `calage.mjs`, `mouvements.mjs`, `audio.mjs`, `elevenlabs.mjs`, `hook.mjs`, `scenes.mjs`, `titre.py`, `verification.mjs` | `lapiedetective/lib/` |
| `montage.test.mjs`, `calage.test.mjs`, `mouvements.test.mjs`, `hook.test.mjs` | `lapiedetective/lib/` |

`scenes.mjs` est importé par `calage.mjs` et `hook.mjs`. `verification.mjs` porte l'appel à `claude -p`
sur l'abonnement (`appelClaude`, `appelVision`), utile aux lots 1 à 3.

Propre à l'ancien projet : réglages de `config-pie.json`, style des titres et mouvements de caméra de
la chaîne. Les tests ne sont pas lancés par `npm test` du moteur tant que le code n'est pas intégré.
