// moteur/lib/budget-adaptatif.mjs
// Budget du jour de la découverte d'après le crédit Apify réel, à la place de son plafond fixe. Le crédit d'un compte
// gratuit se perd à son renouvellement : il faut le dépenser avant, sans jamais tomber à sec.
//   1. chaque clé garde une marge ;
//   2. les postes fixes (nos posts, comptes suivis, pubs Meta) sont réservés jour par jour. Toutes les clés en paient
//      leur part, selon ce que chacune peut donner par jour ; une clé ne réserve que jusqu'à son renouvellement, après
//      quoi son nouveau crédit prend le relais ;
//   3. ce qui reste à une clé se répartit sur ses jours jusqu'à son renouvellement, aujourd'hui compris ;
//   4. la somme de ces parts est le rythme du jour, le budget de la découverte ;
//   5. ce budget va d'abord aux bases des créateurs en attente, puis aux sondes et aux recherches de photos ;
//   6. les créateurs des cibles prioritaires sont jugés le jour même : leurs bases peuvent dépasser le rythme, jusqu'au
//      plafond de sécurité du jour et jamais sous la marge ni sur les postes fixes réservés. Le rythme des jours suivants,
//      calculé sur le crédit restant, baisse d'autant.
// `clesAAjouter` rejoue un rythme de dépense sur les jours à venir : à quelle date le crédit passe sous la marge, et
// combien de clés l'éviteraient.
// Une clé illisible ou sans date de renouvellement rend le calcul impossible : l'appelant garde son réglage fixe et
// alerte. Tout est pur ici ; la lecture des soldes est dans lib/apify-cles.mjs, l'assemblage dans sources/budget-jour.mjs.

const JOUR = 86_400_000;
const EPS = 1e-9;
/** Durée d'un cycle d'Apify. */
const CYCLE_JOURS = 30;
const jourUtc = (t) => Math.floor(new Date(t).getTime() / JOUR);

/** Jours couverts par le crédit d'une clé, aujourd'hui compris (le cycle d'Apify se termine à minuit UTC). Pur. */
export const joursRestants = (fin, maintenant) => Math.max(1, jourUtc(fin) - jourUtc(maintenant) + 1);

/** Clés qui empêchent le calcul : solde ou date de renouvellement illisible, ou date passée. Pur. */
export const clesIllisibles = (cles, maintenant) => cles.filter((c) => c.reste == null || !c.fin || Number.isNaN(Date.parse(c.fin)) || Date.parse(c.fin) < new Date(maintenant).getTime()).map((c) => c.nom);

/**
 * Budget du jour. `cles` : [{ nom, reste, renouvele, fin }], `renouvele` = crédit du plan au cycle suivant, sans bonus ; `charges` : coût des
 * postes fixes par jour, aujourd'hui d'abord ([{ nos_posts, comptes_suivis, pubs_meta }]). Rend { cles: [{ nom, reste,
 * fin, jours, marge, reserves, libre, part }], credit, marge, reserves, libre, nonCouvert, brut, budget }. Pur.
 */
export function budgetDuJour({ cles, charges, margeParCle, plafondJour, maintenant }) {
  const lignes = cles.map((c) => {
    const marge = Math.min(c.reste, margeParCle);
    const jours = joursRestants(c.fin, maintenant);
    const libre = c.reste - marge;
    return { nom: c.nom, reste: c.reste, fin: c.fin, jours, marge, reserves: {}, libre, debit: libre / jours, debitApres: Math.max(0, (c.renouvele ?? c.limite ?? c.reste) - margeParCle) / CYCLE_JOURS };
  }).sort((a, b) => a.jours - b.jours || b.reste - a.reste);
  let nonCouvert = 0;
  const reserver = (l, poste, montant) => { l.reserves[poste] = (l.reserves[poste] ?? 0) + montant; l.libre -= montant; };
  for (const [j, postes] of charges.slice(0, Math.max(0, ...lignes.map((l) => l.jours))).entries()) {
    const actuelles = lignes.filter((l) => l.jours > j);
    const total = lignes.reduce((s, l) => s + (l.jours > j ? l.debit : l.debitApres), 0);
    for (const [poste, cout] of Object.entries(postes)) {
      if (!(cout > 0)) continue;
      let manque = 0;
      for (const l of actuelles) {
        const du = total > 0 ? (cout * l.debit) / total : 0;
        const paye = Math.min(du, l.libre);
        if (paye > 0) reserver(l, poste, paye);
        manque += du - paye;
      }
      if (!total) manque = cout;
      // Une clé vidée par ses réserves laisse sa part aux autres.
      for (const l of actuelles) {
        const paye = Math.min(manque, l.libre);
        if (paye > 0) { reserver(l, poste, paye); manque -= paye; }
      }
      nonCouvert += manque;
    }
  }
  for (const l of lignes) l.part = l.libre / l.jours;
  const somme = (f) => lignes.reduce((s, l) => s + f(l), 0);
  const reserves = {};
  for (const l of lignes) for (const [p, m] of Object.entries(l.reserves)) reserves[p] = (reserves[p] ?? 0) + m;
  const brut = somme((l) => l.part);
  return {
    cles: lignes, credit: somme((l) => l.reste), marge: somme((l) => l.marge), reserves, libre: somme((l) => l.libre), nonCouvert, brut,
    budget: Math.floor(Math.min(brut, plafondJour) * 100 + EPS) / 100,
  };
}

/**
 * Crédit rejoué jour après jour à `parJour` dollars, les clés les plus proches de leur renouvellement d'abord. Rend
 * { sousMargeLe, renouvellement } : premier jour (AAAA-MM-JJ) que le crédit au-dessus de la marge ne paie plus en entier,
 * ou null sur `jours` jours ; `renouvellement` : jour où une clé retrouve son crédit pour la première fois. `cles` : [{ reste,
 * renouvele, fin }]. Pur.
 */
export function rejouerCredit({ cles, parJour, margeParCle, maintenant, jours = CYCLE_JOURS }) {
  const depart = jourUtc(maintenant);
  const iso = (j) => new Date(j * JOUR).toISOString().slice(0, 10);
  const etat = cles.map((c) => ({ libre: Math.max(0, c.reste - margeParCle), plein: Math.max(0, (c.renouvele ?? c.limite ?? c.reste) - margeParCle), fin: jourUtc(c.fin) }));
  const renouvellement = etat.length ? iso(Math.min(...etat.map((c) => c.fin)) + 1) : null;
  // Le passage du jour est fait : on rejoue à partir de demain.
  for (let j = depart + 1; j <= depart + jours; j++) {
    for (const c of etat) while (c.fin < j) { c.libre = c.plein; c.fin += CYCLE_JOURS; }
    let du = parJour;
    for (const c of etat.sort((a, b) => a.fin - b.fin)) { const p = Math.min(du, c.libre); c.libre -= p; du -= p; }
    if (du > EPS) return { sousMargeLe: iso(j), renouvellement };
  }
  return { sousMargeLe: null, renouvellement };
}

/**
 * Clés neuves (crédit `creditCle`, cycle entier) à ajouter pour tenir `jours` jours à `parJour` dollars sans passer sous la
 * marge : { sousMargeLe, renouvellement, cles }. `cles` vaut null au-delà de `max`. Pur.
 */
export function clesAAjouter({ cles, parJour, margeParCle, maintenant, jours = CYCLE_JOURS, creditCle = 5, max = 60 }) {
  const neuve = { reste: creditCle, renouvele: creditCle, fin: new Date((jourUtc(maintenant) + CYCLE_JOURS) * JOUR).toISOString() };
  const rejouer = (n) => rejouerCredit({ cles: [...cles, ...Array.from({ length: n }, () => neuve)], parJour, margeParCle, maintenant, jours });
  const actuel = rejouer(0);
  let n = 0;
  while (n <= max && rejouer(n).sousMargeLe) n++;
  return { ...actuel, cles: n > max ? null : n };
}

/**
 * Alerte quand, au rythme `parJour`, le crédit passe sous la marge avant qu'une clé ne se renouvelle ; null sinon. Donne la
 * date et les clés à 5 $ à ajouter pour tenir 30 jours. Pur.
 */
export function alerteCredit({ cles, parJour, margeParCle, maintenant }) {
  if (!cles.length || !(parJour > 0)) return null;
  const r = clesAAjouter({ cles, parJour, margeParCle, maintenant });
  if (!r.sousMargeLe || r.sousMargeLe >= r.renouvellement) return null;
  return `Crédit Apify : au rythme des 7 derniers jours (${parJour.toFixed(2)} $ par jour), il passera sous la marge le ${r.sousMargeLe}, avant le prochain renouvellement d'une clé (${r.renouvellement}). Clés à 5 $ à ajouter pour tenir 30 jours : ${r.cles ?? "plus de 60"}.`;
}

/**
 * Répartition du budget du jour. Un socle de sondes et de photos entretient les mots-clés, sauf si le budget ne paie pas
 * en plus une base et que des créateurs attendent ; puis une base par créateur en attente ou que les sondes du jour
 * devraient trouver (`createursParSonde`) ; une fois ce besoin couvert, d'autres sondes, une photo pour trois sondes
 * (ou l'une quand l'autre n'a plus de mot-clé dû).
 * Le coût d'une base comprend la matière des fiches qu'elle donne (`ficheParBase`). `plafondPrioritaire` : ce que le
 * jour peut dépenser en tout pour que les créateurs des cibles prioritaires (`prioritairesEnAttente`) soient tous jugés.
 * Rend les parts attendues par veille.yaml (quotidien.decouverte), leurs nombres, et `basesPrioritaires`, ce que le plafond
 * permet. Pur.
 */
export function repartir({ budget, plafondPrioritaire = budget, prioritairesEnAttente = 0, coutSonde, coutPhoto, coutBase, ficheParBase, rereleves, fichesEnAttente = 0, createursEnAttente, createursParSonde, socle, sondesDues, photosDues, basesMax = Infinity }) {
  const n = { sondes: 0, photos: 0, bases: 0 };
  const coutRereleves = Math.min(budget, rereleves);
  const coutFiches = Math.min(budget - coutRereleves, fichesEnAttente);
  let reste = budget - coutRereleves - coutFiches;
  const base = coutBase + ficheParBase;
  const prendre = (quoi, cout, max) => { if (n[quoi] >= max || cout > reste + EPS) return false; n[quoi]++; reste -= cout; return true; };
  const besoin = () => Math.min(basesMax, createursEnAttente + n.sondes * createursParSonde);
  const coutSocle = socle.sondes * coutSonde + socle.photos * coutPhoto;
  if (!createursEnAttente || reste + EPS >= coutSocle + base) {
    while (n.sondes < socle.sondes && prendre("sondes", coutSonde, sondesDues));
    while (n.photos < socle.photos && prendre("photos", coutPhoto, photosDues));
  }
  for (;;) {
    if (n.bases < besoin()) { if (prendre("bases", base, Infinity)) continue; break; }
    if (n.bases >= basesMax) break;
    const photoDue = n.photos < socle.photos + Math.floor(Math.max(0, n.sondes - socle.sondes) / 3);
    if (photoDue && prendre("photos", coutPhoto, photosDues)) continue;
    if (!prendre("sondes", coutSonde, sondesDues) && !prendre("photos", coutPhoto, photosDues)) break;
  }
  const parts = {
    sondes_usd: n.sondes * coutSonde, photos_usd: n.photos * coutPhoto, bases_usd: n.bases * coutBase,
    rereleves_usd: coutRereleves, fiches_usd: coutFiches + n.bases * ficheParBase,
  };
  const horsBases = parts.sondes_usd + parts.photos_usd + parts.rereleves_usd + coutFiches;
  const basesPrioritaires = Math.max(n.bases, Math.floor((plafondPrioritaire - horsBases + EPS) / base));
  return { ...n, basesPrioritaires, basesPrevues: Math.max(n.bases, Math.min(basesPrioritaires, prioritairesEnAttente)), parts: { plafond_usd: budget, plafond_prioritaire_usd: Math.max(budget, plafondPrioritaire), fiche_par_base_usd: ficheParBase, ...parts }, inutilise: budget - Object.values(parts).reduce((s, x) => s + x, 0) };
}
