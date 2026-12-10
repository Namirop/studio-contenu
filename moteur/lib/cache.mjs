// moteur/lib/cache.mjs
// Cache idempotent des appels payants. Clé = contenu + modèle + mode d'entrée + version du prompt.
// Un appel réussi est écrit sur disque et n'est jamais repayé ; une reprise après arrêt retrouve
// tout ce qui a déjà abouti et repart où elle s'est arrêtée. Rangé sous projets/<nom>/donnees/cache/,
// hors dépôt.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const empreinte = (cle) =>
  createHash("sha256")
    .update(JSON.stringify([cle.contenu, cle.modele, cle.mode, cle.versionPrompt]))
    .digest("hex")
    .slice(0, 32);

export function creerCache(dataDir) {
  const dossier = join(dataDir, "cache");
  const chemin = (cle) => join(dossier, `${empreinte(cle)}.json`);
  return {
    lire(cle) {
      const f = chemin(cle);
      if (!existsSync(f)) return null;
      return JSON.parse(readFileSync(f, "utf8")).valeur;
    },
    ecrire(cle, valeur, coutUsd = 0) {
      mkdirSync(dossier, { recursive: true });
      writeFileSync(
        chemin(cle),
        JSON.stringify({ cle, valeur, coutUsd, horodatage: new Date().toISOString() }, null, 1),
      );
    },
    /**
     * Rend la valeur en cache si elle existe ; sinon exécute `produire` (l'appel payant), écrit son
     * résultat et le rend. `produire` renvoie { valeur, coutUsd } et n'est lancé qu'en cas
     * d'absence : deux appels de même clé ne paient qu'une fois.
     */
    async obtenir(cle, produire) {
      const existant = this.lire(cle);
      if (existant !== null) return { valeur: existant, cache: true, coutUsd: 0 };
      const { valeur, coutUsd = 0 } = await produire();
      this.ecrire(cle, valeur, coutUsd);
      return { valeur, cache: false, coutUsd };
    },
  };
}
