# photos-perso/

Tes propres photos, prioritaires sur les banques quand une photo taguée colle au texte d'une slide.

## Comment ça marche

1. Dépose tes images ici (`.jpg` / `.png`).
2. Décris-les dans `index.json` (voir `index.exemple.json` pour le format) :

   ```json
   [
     { "fichier": "salon-soir.jpg", "tags": ["salon", "soir", "canapé", "tv", "series"], "credit": "photo perso" }
   ]
   ```

3. À la génération, pour chaque slide, si un des mots des requêtes de recherche recoupe un `tag`,
   la photo entre dans les candidates (marquée « perso ») et est **préférée** quand elle est
   pertinente pour le texte de la slide.

Les images et ton `index.json` restent **hors dépôt** (git). Seuls ce README et l'exemple d'index
sont versionnés.
