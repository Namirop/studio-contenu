// moteur/lib/nombres.mjs
// Nombres d'un texte, en chiffres ou en lettres (français et anglais), pour comparer deux textes sur leurs chiffres :
// une transcription écrit « quatre-vingt-vingt » ce qu'une fiche écrit « 80-20 ». Tout est pur.

const FR = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12,
  treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60,
  septante: 70, huitante: 80, octante: 80, nonante: 90, cent: 100, cents: 100, mille: 1000,
};
const EN = {
  one: 1, two: 2, three: 3, four: 4, five: 5, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000,
};
const ORDINAUX = {
  premier: 1, premiere: 1, second: 2, seconde: 2, cinquieme: 5, neuvieme: 9,
  first: 1, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
};
const MOTS = new Map(Object.entries({ ...FR, ...EN }));

const sansAccent = (m) => m.normalize("NFD").replace(/\p{M}/gu, "");

/** Valeur d'un ordinal (« troisième » → 3, « first » → 1), ou null. */
function ordinal(m) {
  if (Object.hasOwn(ORDINAUX, m)) return ORDINAUX[m];
  const racine = /^(.+)ieme$/.exec(m)?.[1];
  return racine ? (MOTS.get(racine) ?? MOTS.get(`${racine}e`) ?? null) : null;
}

/** Le mot suivant prolonge-t-il le nombre en cours ? `u` : unités et dizaines déjà lues sous la centaine. */
function prolonge(u, v) {
  if (v < 10) return [20, 30, 40, 50, 60, 70, 80, 90].includes(u) || (u === 10 && v > 6); // vingt-quatre, dix-sept
  return v < 20 && (u === 60 || u === 80); // soixante-douze, quatre-vingt-dix
}

/**
 * Nombres écrits en lettres dans `texte`, dans l'ordre. Une suite qui ne forme pas un seul nombre en donne plusieurs :
 * « quatre-vingt-vingt » vaut 80 puis 20, comme « eighty-twenty ».
 */
export function nombresEnLettres(texte) {
  const out = [];
  let milliers = 0;
  let centaines = 0;
  let u = null; // unités et dizaines en cours
  let ouvert = false;
  const fermer = () => { if (ouvert) out.push(milliers + centaines + (u ?? 0)); milliers = 0; centaines = 0; u = null; ouvert = false; };
  for (const jeton of sansAccent(texte.toLowerCase()).match(/[a-z]+|[^a-z\s-]+/g) ?? []) {
    const v = MOTS.get(jeton);
    if (v === undefined) {
      const o = ordinal(jeton);
      // « et » et « and » tiennent un nombre ouvert : vingt et un, one hundred and five.
      if (o === null && ouvert && (jeton === "et" || jeton === "and")) continue;
      fermer();
      if (o !== null) out.push(o);
      continue;
    }
    if (v === 1000) { if (milliers) fermer(); milliers = (centaines + (u ?? 0) || 1) * 1000; centaines = 0; u = null; }
    else if (v === 100) { if (centaines || (u ?? 0) > 9) fermer(); centaines = (u || 1) * 100; u = null; }
    else if (v === 20 && u === 4) u = 80;
    else if (u === null) u = v;
    else if (prolonge(u, v)) u += v;
    else { fermer(); u = v; }
    ouvert = true;
  }
  fermer();
  return out;
}

const ESPACES = /[ \u00a0\u202f]/g;

/** Nombres écrits en chiffres, en texte normalisé : « 2,7 » et « 2.7 » se valent, « 1 000 » et « 1000 » aussi. */
export const nombresEnChiffres = (texte) => (texte.match(/\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)|\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(ESPACES, "").replace(",", "."));
