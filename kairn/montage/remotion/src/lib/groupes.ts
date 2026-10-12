/**
 * Découpe d'une ligne en groupes de sous-titres par groupes de sens.
 *
 * Règles : on coupe d'abord sur la ponctuation (. ? ! : ;) puis sur la virgule ; un groupe trop long (plus de `maxMots`
 * mots ou `maxCar` caractères) est recoupé au meilleur endroit, c'est-à-dire là où le mot de gauche n'est pas un mot
 * outil : un groupe ne se termine jamais sur « ce », « à », « je », « de », « la »… (« Enregistrer, ce » est interdit),
 * ni sur un adjectif placé avant son nom (« une simple | phrase »).
 */

/** Mots outils : jamais en fin de groupe. Comparés sans ponctuation, en minuscules, apostrophe finale comprise (« l' »). */
const MOTS_OUTILS = new Set([
  "le", "la", "les", "l'", "un", "une", "des", "du", "de", "d'", "au", "aux", "à", "en", "dans", "sur", "sous", "par",
  "pour", "avec", "sans", "chez", "vers", "et", "ou", "mais", "donc", "or", "ni", "car", "que", "qu'", "qui", "quoi",
  "ce", "c'", "cet", "cette", "ces", "se", "s'", "ne", "n'", "je", "j'", "tu", "t'", "il", "elle", "on", "nous", "vous",
  "ils", "elles", "me", "m'", "te", "lui", "leur", "mon", "ton", "son", "ma", "ta", "sa", "mes", "tes", "ses", "notre",
  "votre", "y", "dès", "si", "plus", "pas", "très", "c'est", "qu'un", "d'un", "d'une", "avant", "après", "pendant",
  "depuis", "comme", "juste", "n'est", "est", "simple", "dernier", "première", "premier", "petit", "petite", "seul", "seule", "jusqu'", "entre", "contre",
]);

const nu = (mot: string) => mot.toLowerCase().replace(/[.,!?;:«»"]/g, "");

export function estMotOutil(mot: string): boolean {
  return MOTS_OUTILS.has(nu(mot));
}

const debutDeGroupe = (mot: string) => estMotOutil(mot) || /^(l|d|qu|j|t|m|s|n|c)'/i.test(mot);
const finDePhrase =(mot: string) => /[.!?:;]$/.test(mot);
const virgule = (mot: string) => /,$/.test(mot);
const longueur = (mots: string[]) => mots.join(" ").length;

export type Options = { maxMots?: number; maxCar?: number };

export function grouper(mots: string[], { maxMots = 6, maxCar = 30 }: Options = {}): string[][] {
  // 1. Phrases, puis propositions (virgules)
  const blocs: string[][] = [];
  let courant: string[] = [];
  for (const m of mots) {
    courant.push(m);
    if (finDePhrase(m) || virgule(m)) {
      blocs.push(courant);
      courant = [];
    }
  }
  if (courant.length) blocs.push(courant);

  // 2. Un bloc trop long est recoupé ; un bloc d'un seul mot outil est recollé au suivant
  const sortie: string[][] = [];
  for (const b of blocs) sortie.push(...recouper(b, maxMots, maxCar));
  return recoller(sortie, maxMots, maxCar);
}

/**
 * Découpe optimale d'un bloc trop long (programmation dynamique). Coût d'un groupe : 2 (on préfère peu de groupes)
 * + écart à une longueur idéale de 16 caractères + forte pénalité au-delà des limites. Coût d'une coupure : interdite
 * après un mot outil ; pénalisée si le mot de droite n'ouvre pas un groupe (préposition, déterminant, élision :
 * « | dans Kairn », « | un dernier… », « | l'idée »).
 */
function recouper(bloc: string[], maxMots: number, maxCar: number): string[][] {
  if (bloc.length <= maxMots && longueur(bloc) <= maxCar) return [bloc];
  const n = bloc.length;
  const coutGroupe = (i: number, j: number) => {
    const g = bloc.slice(i, j);
    const c = longueur(g);
    return 2 + Math.abs(c - 16) * 0.06 + Math.max(0, c - maxCar) * 3 + (g.length > maxMots ? 20 : 0);
  };
  const coutCoupure = (k: number) => (estMotOutil(bloc[k - 1]) ? Infinity : debutDeGroupe(bloc[k]) ? 0 : 1.2);
  const meilleur: number[] = [0, ...Array(n).fill(Infinity)];
  const prec: number[] = Array(n + 1).fill(0);
  for (let j = 1; j <= n; j += 1) {
    for (let i = 0; i < j; i += 1) {
      const c = meilleur[i] + coutGroupe(i, j) + (i > 0 ? coutCoupure(i) : 0);
      if (c < meilleur[j]) { meilleur[j] = c; prec[j] = i; }
    }
  }
  const groupes: string[][] = [];
  for (let j = n; j > 0; j = prec[j]) groupes.unshift(bloc.slice(prec[j], j));
  return groupes;
}

/** Un groupe qui finit sur un mot outil (cas d'un bloc court, « Donc, ») est fusionné avec le suivant si ça tient. */
function recoller(groupes: string[][], maxMots: number, maxCar: number): string[][] {
  const r: string[][] = [];
  for (const g of groupes) {
    const prec = r[r.length - 1];
    if (prec && estMotOutil(prec[prec.length - 1]) && !finDePhrase(prec[prec.length - 1]) && prec.length + g.length <= maxMots + 1 && longueur([...prec, ...g]) <= maxCar + 6) {
      r[r.length - 1] = [...prec, ...g];
    } else r.push(g);
  }
  return r;
}
