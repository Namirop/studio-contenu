// Texte parlé dérivé du texte affiché, quand le JSON ne fournit pas de `tts` :
// casse normale (les MAJUSCULES font épeler certains modèles) et heures en toutes lettres.

const UNITS = [
  "zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf",
  "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize",
];
const TENS = { 2: "vingt", 3: "trente", 4: "quarante", 5: "cinquante" };

// 0 à 59 ; `fem` : « une » au lieu de « un » (heures, minutes)
export const numberToWords = (n, fem = false) => {
  const un = fem ? "une" : "un";
  if (n === 1) return un;
  if (n < 17) return UNITS[n];
  if (n < 20) return `dix-${UNITS[n - 10]}`;
  const t = Math.floor(n / 10);
  const u = n % 10;
  if (u === 0) return TENS[t];
  if (u === 1) return `${TENS[t]}-et-${un}`;
  return `${TENS[t]}-${UNITS[u]}`;
};

// « 21H51 » → « vingt-et-une heures cinquante-et-une », « 22H » → « vingt-deux heures »
const spellHours = (text) =>
  text.replace(/\b(\d{1,2})\s?[hH](\d{2})?\b/g, (_, h, m) => {
    const hh = Number(h);
    const hours = `${numberToWords(hh, true)} heure${hh > 1 ? "s" : ""}`;
    const mm = m ? Number(m) : 0;
    return mm ? `${hours} ${numberToWords(mm, true)}` : hours;
  });

const isAllCaps = (text) => {
  const letters = text.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "");
  return letters.length >= 2 && letters === letters.toLocaleUpperCase("fr-FR");
};

// Noms propres à garder en majuscule après passage en casse normale
const PROPER = ["Lucien", "Bastien", "Bast", "Didier", "Lille", "Lemaire"];

const sentenceCase = (text) => {
  let s = text.toLocaleLowerCase("fr-FR");
  s = s.replace(/(^|[.!?…]\s+)(\p{L})/gu, (_, sep, c) => sep + c.toLocaleUpperCase("fr-FR"));
  for (const name of PROPER) {
    s = s.replace(new RegExp(`\\b${name.toLowerCase()}\\b`, "g"), name);
  }
  return s;
};

export const spokenText = (display, explicit) => {
  if (explicit) return explicit;
  const caps = isAllCaps(display);
  let s = spellHours(display);
  if (caps) s = sentenceCase(s);
  return s.charAt(0).toLocaleUpperCase("fr-FR") + s.slice(1);
};
