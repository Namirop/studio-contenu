# lapiedetective — production de la chaîne La Pie Détective

Chaîne TikTok « images IA + voix off » : script → images (Seedream) → vérification → voix (ElevenLabs) →
montage. Ce fichier suffit à reprendre la production sans l'historique des conversations.

> Emplacement : `studio-contenu/lapiedetective` (ex `kairn/contenu/veille/projets/images-ia/production`,
> rangé le 07/10/2026). Dépôt git unique à la racine `studio-contenu`. L'**analyse** des 12 comptes du
> format (fiche, grille, rapport) vit dans le moteur : `../moteur/projets/lapiedetective/`.
> Toutes les commandes se lancent **depuis ce dossier**. Clés dans `../commun/.env` (un `.env` local prime).

## Contenu

- `video-NN-<sujet>/` : une vidéo = `script.md` (scènes + prompts), `images/`, `generation.json` (essais,
  vérifs), `validation.json` (verdicts de Romain), `planche.html`, `voix.mp3`, `sortie/coupe.mp4`.
  Médias ignorés par git (gardés sur le disque).
- `generer-images.mjs`, `verifier-images.mjs`, `retenir-essai.mjs`, `monter.mjs`, `casting.mjs` : les étapes.
- `lib/` : génération, vérification (`verification.mjs`, grille v2), scènes, OCR, ElevenLabs, montage.
- `blocs-communs.md` : blocs de prompt par défaut et leçons de validation. `fiche-montage.md` : la spec du montage.
- `config-pie.json` : voix, vidéo, sous-titres, musique par défaut.
- `atelier-pie/` : redéfinition du design de la pie (V2) ; `tests-modeles/` : comparatif des modèles,
  **références de la pie** (`tests-modeles/refs/ref-34`, `ref-34-gauche`, `ref-profil`) et données OCR.
- `calibration/` : rapports d'accord vérif / Romain et attendus de non-régression.

## Règles

- **Un seul modèle d'image par vidéo**, jamais de mélange (4.5, 4.0 ou Flash).
- Design **V2** : bras dans les manches, gants seuls, aucune aile, trench fermé, plastron blanc dans le V du col.
  Ailes pendantes = refus. Pas de gestes fins. Cadrage large.
- Vérif à deux niveaux : bloquant = escalade (`--refaire`, marches 1-5) ; mineur = noté. **Test des 1,5 s** : un
  défaut qu'on ne remarque pas en 1,5 s est mineur, y compris sur les images strictes (1-3 et dernière).
- Vérif = Claude headless (`claude -p`, abonnement : `ANTHROPIC_API_KEY` retirée de l'env de l'enfant).

## État (07/10/2026)

- Vidéos 1 à 5 montées ; **4 et 5 validées par Romain** (musique ajoutée par lui dans TikTok à la publication).
- Vidéo 5 (seedream-4.0) : premier passage en `--verif auto` (20/25 OK du premier coup). Vérif recalibrée le
  07/10 : rejeu **34/34** d'accord avec Romain (`calibration/attendus-video-05-retard-avion.json`).
- Quotas gratuits (décompte local) : 4.0 → 124/200 restants (07/10) ; 4.5 → « 87/200 » relevé au 06/10.
- Montage : les clips (`.cache/clips/`) et `sortie/coupe.mp4` sont écrits via un `*.part.mp4` renommé en fin de
  rendu (`ecrireAtomique`, `lib/montage.mjs`), depuis qu'un plantage ffmpeg (manque de RAM, 07/10) avait laissé
  des clips tronqués repris par le cache. Un `*.part.mp4` restant après un arrêt brutal est sans effet, supprimable.

## Commandes

```bash
npm test                                                     # tests unitaires
node generer-images.mjs --video <dossier> [--modele seedream-4.5|seedream-4.0|seedream-flash] [--verif ombre|auto|non] [--dry-run]
node verifier-images.mjs --video <dossier>                   # vérif des images courantes, planche reconstruite
node verifier-images.mjs --rejouer <dossier>                 # non-régression de la vérif (rien d'écrit)
node retenir-essai.mjs --video <dossier> --essais 03:2,17:1  # choix de Romain sur la planche
node monter.mjs --video <dossier> [--voix <id>] [--transition fondu|coupe] [--sfx] [--yes]   # --yes = payant (voix)
node casting.mjs [--yes]                                     # casting de la voix
```
