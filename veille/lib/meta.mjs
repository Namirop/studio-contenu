// lib/meta.mjs
// Client de l'API officielle Ad Library (endpoint ads_archive). Gratuit, mais `ad_type=ALL` ne
// couvre que les pubs diffusées dans l'UE (et au Royaume-Uni) ; ailleurs, seulement le politique.
// L'API ne rend aucune URL de média : les vidéos viennent d'Apify.

const attendre = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const CHAMPS = [
  "id",
  "page_id",
  "page_name",
  "ad_delivery_start_time",
  "ad_delivery_stop_time",
  "ad_creative_bodies",
  "ad_creative_link_titles",
  "ad_creative_link_captions",
  "publisher_platforms",
  "eu_total_reach",
  "ad_snapshot_url",
].join(",");

// Codes Graph API de limitation de débit : on attend et on reprend.
const CODES_DEBIT = new Set([4, 17, 32, 613, 80000, 80004]);

export class ErreurMeta extends Error {}

/**
 * Les pubs d'une recherche, actives et terminées, page après page.
 * `recherche` : `{ motCle }` ou `{ pageIds: [...] }` (10 au plus).
 *
 * Non branché pour l'instant (pas de jeton) : prêt le jour où la collecte UE passe par l'API.
 * `ad_active_status=ALL` rend aussi les campagnes terminées ; `ad_delivery_date_min` borne la
 * période de diffusion, pour ne pas rapatrier tout l'historique d'une page.
 */
export async function chercherMeta({ token, version, pays, recherche, max, dateMin }) {
  const parametres = new URLSearchParams({
    access_token: token,
    ad_reached_countries: JSON.stringify([pays]),
    ad_type: "ALL",
    ad_active_status: "ALL",
    fields: CHAMPS,
    limit: "100",
  });
  if (dateMin) parametres.set("ad_delivery_date_min", dateMin);
  if (recherche.motCle) parametres.set("search_terms", recherche.motCle);
  else parametres.set("search_page_ids", JSON.stringify(recherche.pageIds));

  let url = `https://graph.facebook.com/${version}/ads_archive?${parametres}`;
  const pubs = [];
  while (url && pubs.length < max) {
    const corps = await requeteMeta(url);
    pubs.push(...(corps.data ?? []));
    url = corps.paging?.next ?? null;
  }
  return pubs.slice(0, max);
}

async function requeteMeta(url, essais = 6) {
  for (let i = 0; ; i++) {
    let reponse;
    try {
      reponse = await fetch(url);
    } catch (erreur) {
      if (i >= essais - 1) throw erreur;
      await attendre(5000 * 2 ** i);
      continue;
    }
    const corps = await reponse.json().catch(() => ({}));
    await ralentirSiUsageEleve(reponse.headers);
    if (reponse.ok) return corps;

    const code = corps.error?.code;
    const message = corps.error?.message ?? `HTTP ${reponse.status}`;
    const temporaire = CODES_DEBIT.has(code) || reponse.status >= 500 || corps.error?.is_transient;
    if (!temporaire || i >= essais - 1) {
      throw new ErreurMeta(`API Ad Library : ${message} (code ${code ?? "?"})`);
    }
    // Limite atteinte : Meta débloque au bout de quelques minutes, on attend large.
    const delai = CODES_DEBIT.has(code) ? 60_000 * (i + 1) : 5000 * 2 ** i;
    console.log(`  Meta : ${message}, reprise dans ${Math.round(delai / 1000)} s`);
    await attendre(delai);
  }
}

/** Les en-têtes d'usage donnent un pourcentage consommé ; au-delà de 80 %, on laisse souffler. */
async function ralentirSiUsageEleve(entetes) {
  let max = 0;
  for (const nom of ["x-app-usage", "x-business-use-case-usage", "x-ad-account-usage"]) {
    const brut = entetes.get(nom);
    if (!brut) continue;
    try {
      const valeurs = JSON.stringify(JSON.parse(brut)).match(/"(?:call_count|total_time|total_cputime|acc_id_util_pct)":(\d+)/g) ?? [];
      for (const v of valeurs) max = Math.max(max, Number(v.split(":")[1]));
    } catch {
      // En-tête illisible : on n'en tire rien.
    }
  }
  if (max >= 80) {
    console.log(`  Meta : usage à ${max} %, pause de 60 s`);
    await attendre(60_000);
  }
}
