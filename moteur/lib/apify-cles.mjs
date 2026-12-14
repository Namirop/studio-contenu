// lib/apify-cles.mjs
// Gestion de plusieurs clés Apify (comptes séparés) : liste ordonnée par priorité, crédit restant
// via l'API, et bascule automatique sur la clé suivante quand un compte répond « quota épuisé »
// (HTTP 402 / usage limit) — avant de lancer un run comme en cours de passe. La reprise ne perd rien
// (le cache du moteur rend chaque étape idempotente). Le coût est attribué à la clé qui a servi le run.

const API = "https://api.apify.com/v2";

/**
 * Crédit restant d'une clé : { compte, utilise, limite, renouvele, reste, fin }. `fin` : fin du cycle, à laquelle le crédit non
 * dépensé se perd et l'usage repart à zéro. `limite` : plafond d'usage mensuel du compte, qui peut dépasser
 * les 5 $ du plan gratuit (bonus d'un compte). `renouvele` : crédit que le plan redonne à chaque cycle ; rien ne dit
 * qu'un bonus revient. Null ou `reste` null si illisible.
 */
export async function creditApify(token) {
  try {
    const H = { Authorization: `Bearer ${token}` };
    const [limites, me] = await Promise.all([
      fetch(`${API}/users/me/limits`, { headers: H }).then((r) => r.json()),
      fetch(`${API}/users/me`, { headers: H }).then((r) => r.json()),
    ]);
    return lireCredit(me?.data, limites?.data);
  } catch {
    return null;
  }
}

/** Crédit d'un compte d'après les réponses de l'API : `users/me` et `users/me/limits`. Pur. */
export function lireCredit(moi, limites) {
  const compte = moi?.username ?? null;
  const utilise = limites?.current?.monthlyUsageUsd;
  const limite = limites?.limits?.maxMonthlyUsageUsd ?? moi?.plan?.maxMonthlyUsageUsd;
  const fin = limites?.monthlyUsageCycle?.endAt ?? null;
  if (typeof utilise !== "number" || typeof limite !== "number") return { compte, reste: null, fin };
  return { compte, utilise, limite, renouvele: Math.min(limite, moi?.plan?.monthlyUsageCreditsUsd ?? limite), reste: Math.max(0, limite - utilise), fin };
}

/**
 * Ordre d'usage des clés quand le crédit doit être dépensé avant de se perdre : la plus proche de son renouvellement
 * d'abord ; celles à qui il reste moins de `seuil` passent à la fin. `cles` : [{ nom, reste, fin }]. Pur.
 */
export const parRenouvellement = (cles, seuil) => [...cles].sort((a, b) => ((a.reste ?? 0) < seuil) - ((b.reste ?? 0) < seuil) || Date.parse(a.fin ?? 8.64e15) - Date.parse(b.fin ?? 8.64e15) || (b.reste ?? 0) - (a.reste ?? 0));

/** Liste ordonnée de clés depuis l'environnement selon `ordre` (noms de variables). Fallback APIFY_TOKEN. */
export function clesApify(env, ordre) {
  const noms = ordre?.length ? ordre : ["APIFY_TOKEN"];
  const cles = noms.map((nom) => ({ nom, token: env[nom]?.trim() || null })).filter((c) => c.token);
  if (!cles.length && env.APIFY_TOKEN?.trim()) cles.push({ nom: "APIFY_TOKEN", token: env.APIFY_TOKEN.trim() });
  return cles;
}

/** Un run Apify a-t-il été refusé pour quota épuisé ? (402, ou type d'erreur d'usage / plan gratuit). */
export function estQuotaEpuise(status, corps) {
  if (status === 402) return true;
  const t = corps?.error?.type ?? "";
  // Plan gratuit à sec : au-delà du quota mensuel Apify désactive les runs d'actor et renvoie
  // 403 « platform-feature-disabled » (et non 402) — même signal de bascule qu'un 402.
  return /not-enough-usage|usage-limit|monthly-usage|limit-exceeded|platform-feature-disabled/i.test(t);
}

/**
 * Gestionnaire de clés : clé courante, bascule vers la suivante, et cumul du coût par clé (pour
 * journaliser ce que chaque compte a consommé). `cles` : [{ nom, token }] par ordre de priorité.
 */
export function creerGestionnaireCles(cles) {
  let i = 0;
  const depense = new Map(cles.map((c) => [c.nom, 0]));
  return {
    cles,
    courante: () => cles[i] ?? null,
    epuise: () => i >= cles.length,
    /** Passe à la clé suivante ; rend la nouvelle clé, ou null s'il n'y en a plus. */
    basculer() {
      i += 1;
      return cles[i] ?? null;
    },
    ajouterDepense(nom, montant) {
      depense.set(nom, (depense.get(nom) ?? 0) + montant);
    },
    depenseParCle: () => Object.fromEntries([...depense].filter(([, v]) => v > 0)),
  };
}
