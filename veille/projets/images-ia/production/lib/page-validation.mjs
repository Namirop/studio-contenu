// Planche de validation des images d'une vidéo (planche.html, page locale sans dépendance) : une carte par
// image avec numéro, type P/N, phrase du script, alerte OCR, choix OK / à refaire et raison du refus.
// Le bouton « Exporter » enregistre validation.json (numéro, ok/refus, raison). Ces choix servent à calibrer
// la future vérification automatique : l'export garde aussi l'historique des versions déjà jugées (une image
// régénérée garde son ancien verdict dans `historique`, son fichier est archivé dans images/refusees/ et
// affiché à côté de la nouvelle version).
// À côté de chaque image : le verdict de la vérification automatique (mode ombre : affiché, sans effet) et, pour
// une image refaite par l'échelle d'escalade, la marche et la scène réécrite (marches 2 à 4) ou l'image réutilisée.
// L'export garde aussi les essais consignés par le générateur (essais : marche, prompt, verdict, raison).
// Mode auto : en tête, le bilan de l'escalade (OK du premier coup, régénérations, replis, quota consommé) ; sur chaque
// carte, l'historique complet des essais (marche, raison du refus, scène réécrite) et le jugement de Romain sur les
// décisions de la vérif (juste / trop sévère / a raté un défaut, + précision), exporté dans validation.json
// (images[].decisionVerif, images[].noteVerif).

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { quota } from "./generation.mjs";
import { DEFAUTS, MARCHES, niveauDe } from "./verification.mjs";

export const DECISIONS_VERIF = { juste: "juste", trop_severe: "trop sévère", defaut_rate: "a raté un défaut" };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function ecrirePlanche(dossier, scenes, journal) {
  const video = basename(dossier);
  const fValidation = join(dossier, "validation.json");
  const precedente = existsSync(fValidation) ? JSON.parse(readFileSync(fValidation, "utf8")) : null;
  const n2 = (n) => String(n).padStart(2, "0");
  const archives = existsSync(join(dossier, "images", "refusees")) ? readdirSync(join(dossier, "images", "refusees")) : [];
  const verdicts = [...(precedente?.historique ?? []), ...(precedente?.images ?? [])];
  const anciennes = (n) =>
    archives
      .map((f) => f.match(/^(\d+)-v(\d+)\.png$/))
      .filter((m) => m && Number(m[1]) === n)
      .map((m) => {
        const essai = (precedente?.essais ?? []).find((e) => e.numero === n && e.version === Number(m[2]));
        return { fichier: `images/refusees/${m[0]}`, version: Number(m[2]), verdict: verdicts.find((v) => v.numero === n && v.version === Number(m[2])) ?? null, verif: essai?.verif ?? null, marche: essai?.marche ?? null };
      })
      .sort((a, b) => a.version - b.version);
  // Historique des essais consignés d'une scène (validation.json), du premier au courant
  const historique = (s, im) =>
    (precedente?.essais ?? [])
      .filter((e) => e.numero === s.numero)
      .sort((a, b) => a.version - b.version)
      .map((e) => {
        const archive = `${n2(s.numero)}-v${e.version}.png`;
        const courant = e.version === im?.version;
        return {
          version: e.version, marche: e.marche, courant, fichier: courant ? im.fichier : archives.includes(archive) ? `images/refusees/${archive}` : null,
          scene: e.scene && e.scene !== s.scene ? e.scene : null, idee: e.idee ?? null, reutilisee: e.reutilisee ?? null,
          verdict: e.verdict ?? null, source: e.source ?? null, verif: e.verif ?? null, repriseDe: e.repriseDe ?? null,
        };
      });
  const donnees = scenes.map((s) => {
    const im = journal.images[n2(s.numero)];
    const verif = im?.verification?.version === im?.version ? im.verification : null;
    return {
      essais: historique(s, im), numero: s.numero, type: im?.type ?? s.type, typeScript: s.type, phrase: s.phrase, scene: s.scene, sceneCourante: im?.scene ?? null, cadrage: im?.scene ? im.cadrage : null, marche: im?.marche ?? null, idee: im?.idee ?? null, reutilisee: im?.reutilisee ?? null, repriseDe: im?.repriseDe ?? null, retenue: im?.retenue ?? null, motif: im?.motif ?? null, verif, fichier: im?.fichier ?? null, version: im?.version ?? null, taille: im?.taille ?? null, ocr: im?.ocr?.suspects ?? [], anciennes: anciennes(s.numero) };
  });
  const etat = { video, modele: journal.modele, images: donnees, precedente };
  const auto = precedente?.modeVerif === "auto";
  const bilan = () => {
    const gen = donnees.filter((d) => d.fichier);
    const generes = (d) => d.essais.filter((e) => e.marche !== 5);
    const premierCoup = gen.filter((d) => generes(d).length === 1 && d.essais[0]?.marche === 0 && d.essais[0]?.verif?.verdict === "ok" && !d.reutilisee);
    const regen = donnees.flatMap((d) => generes(d).filter((e) => e.marche >= 1 && e.marche <= 4));
    const parMarche = [1, 2, 3, 4].map((m) => [m, regen.filter((e) => e.marche === m).length]).filter(([, k]) => k);
    const replis = gen.filter((d) => d.reutilisee || (d.repriseDe && d.retenue === "verif"));
    const sansRepli = gen.filter((d) => !d.reutilisee && d.verif?.verdict === "refus");
    const consomme = (journal.essais ?? []).filter((e) => e.ok && !e.reutilisee && e.reprise === undefined && e.modele === journal.modele).length;
    const q = journal.modele ? quota(journal.modele) : null;
    const tuile = (val, lib, note = "") => `<div class="tuile"><b>${val}</b><span>${lib}</span>${note ? `<small>${note}</small>` : ""}</div>`;
    return `<section class="bilan">
    ${tuile(`${premierCoup.length} / ${gen.length}`, "OK du premier coup")}
    ${tuile(regen.length, "régénérations", parMarche.map(([m, k]) => `marche ${m} : ${k}`).join(" · "))}
    ${tuile(replis.length, "images en repli", replis.map((d) => (d.reutilisee ? `${n2(d.numero)} ← image ${n2(d.reutilisee)}` : `${n2(d.numero)} ← essai v${d.repriseDe}`)).join(" · "))}
    ${tuile(consomme, `quota ${esc(journal.modele)} consommé`, q ? `${q.restants} / ${q.utilises + q.restants} restants` : "")}
    ${sansRepli.length ? tuile(sansRepli.length, "refusées sans repli", sansRepli.map((d) => n2(d.numero)).join(", ")) : ""}
  </section>
  <p class="intro">Plafond : ${precedente.essaisMax ?? "—"} essais par image avant le repli. Images ${donnees.filter((d) => d.numero <= 3 || d.numero === donnees.length).map((d) => n2(d.numero)).join(", ")} : zéro défaut visible.</p>`;
  };
  // Historique des essais d'une image (marche, verdict de la vérif, raison, scène réécrite)
  const libelles = (defauts) => defauts.map((x) => `<li class="${x.effectif ?? niveauDe(x)}"><b>${(x.effectif ?? niveauDe(x)) === "mineur" ? "mineur · " : ""}${esc(DEFAUTS[x.code]?.libelle ?? x.code)}</b> : ${esc(x.detail)}</li>`).join("");
  const blocHistorique = (d) =>
    d.essais.length < 2 ? ""
    : `<details class="histo" open><summary>Historique : ${d.essais.length} essais</summary><ol>${d.essais
        .map(
          (e) => `<li class="${e.verdict === "refus" ? "refus" : e.verdict === "ok" ? "ok" : ""}"><strong>v${e.version} · ${e.repriseDe ? `reprise de l'essai v${e.repriseDe}` : `marche ${e.marche} (${esc(MARCHES[e.marche])})`}</strong> — ${e.repriseDe ? esc(e.raison ?? "") : e.reutilisee ? `image ${n2(e.reutilisee)} réutilisée` : e.verif?.erreur ? "vérif en erreur" : e.verif ? `vérif ${e.verif.verdict === "ok" ? "OK" : "refus"}` : "pas de vérif"}${e.courant ? " · <em>retenue</em>" : ""}
          ${e.idee && e.marche >= 3 && !e.reutilisee ? `<p>Idée : ${esc(e.idee)}</p>` : e.idee && e.reutilisee ? `<p>${esc(e.idee)}</p>` : ""}
          ${e.scene && !e.reutilisee && !e.repriseDe ? `<p>Scène réécrite : ${esc(e.scene)}</p>` : ""}
          ${e.verif?.defauts?.length && !e.repriseDe ? `<ul>${libelles(e.verif.defauts)}</ul>` : ""}</li>`,
        )
        .join("")}</ol></details>`;
  const blocDecision = (d) =>
    !d.verif || d.verif.erreur ? ""
    : `<div class="decision"><span>Décision de la vérif :</span><div class="choix" role="radiogroup" aria-label="Décision de la vérif, image ${d.numero}">${Object.entries(DECISIONS_VERIF)
        .map(([k, l]) => `<label><input type="radio" name="d${d.numero}" value="${k}"> ${l}</label>`)
        .join("")}</div><input type="text" data-note="${d.numero}" placeholder="Précision (refus injustifié, défaut raté, réécriture hors sujet…)"></div>`;
  const figAncienne = (d, a) =>
    `<figure class="ancienne"><a href="${esc(a.fichier)}" target="_blank"><img src="${esc(a.fichier)}" alt="Image ${d.numero} v${a.version}" loading="lazy"></a><figcaption>v${a.version}${a.verdict ? ` · ${a.verdict.statut === "refus" ? "refusée" : "OK"}` : ""}${a.verdict?.raison ? `<br><span>${esc(a.verdict.raison)}</span>` : ""}${a.marche ? `<br>marche ${a.marche}` : ""}${a.verif?.verdict ? `<br>vérif : ${a.verif.verdict === "ok" ? "OK" : esc(a.verif.defauts.filter((x) => niveauDe(x) === "bloquant").map((x) => DEFAUTS[x.code]?.libelle ?? x.code).join(", "))}` : ""}</figcaption></figure>`;
  const blocVerif = (d) =>
    !d.verif ? (d.fichier ? `<p class="verif attente">Vérif : pas encore faite</p>` : "")
    : d.verif.erreur ? `<p class="verif attente">Vérif : erreur (${esc(d.verif.erreur.slice(0, 80))})</p>`
    : `<div class="verif ${d.verif.verdict}"><strong>Vérif : ${d.verif.verdict === "ok" ? "OK" : "refus"}</strong>${d.verif.comprehensible ? ` <span class="compr ${d.verif.comprehensible}">compréhensible seule : ${d.verif.comprehensible}</span>` : ""}${d.verif.defauts.length ? `<ul>${d.verif.defauts.map((x) => `<li class="${x.effectif ?? niveauDe(x)}"><b>${(x.effectif ?? niveauDe(x)) === "mineur" ? "mineur · " : ""}${esc(DEFAUTS[x.code]?.libelle ?? x.code)}</b> : ${esc(x.detail)}</li>`).join("")}</ul>` : ""}<details><summary>Commentaire</summary><p>${esc(d.verif.commentaire)}</p></details></div>`;
  // Reprise d'un essai de la même scène : repli automatique, nouvelle idée écartée ou choix de Romain (en orange)
  const titreReprise = (d) => (d.retenue === "romain" ? "Retenue par Romain" : /^nouvelle idée/.test(d.motif ?? "") ? "Nouvelle idée écartée : meilleur essai d'origine gardé" : "Repli : meilleur essai refusé");
  const blocMarche = (d) =>
    d.repriseDe ? `<div class="repli"><strong>${titreReprise(d)}</strong> — essai v${d.repriseDe}${d.motif ? `<p>${esc(d.motif)}</p>` : ""}${d.sceneCourante ? `<p>Scène de cet essai : ${esc(d.sceneCourante)}</p>` : ""}</div>`
    : !d.marche ? ""
    : d.reutilisee ? `<p class="marche">Marche 5 · ${esc(MARCHES[5])} : image ${n2(d.reutilisee)}${d.idee ? ` (${esc(d.idee)})` : ""}</p>`
    : `<div class="marche"><strong>Marche ${d.marche} · ${esc(MARCHES[d.marche])}</strong>${d.idee ? ` — ${esc(d.idee)}` : ""}${d.sceneCourante ? `<p>Scène réécrite${d.type !== d.typeScript ? ` (type ${d.type})` : ""} : ${esc(d.sceneCourante)}</p>${d.cadrage ? `<p>${esc(d.cadrage)}</p>` : ""}` : ""}</div>`;
  const figCourante = (d) =>
    d.fichier
      ? `<figure><a href="${esc(d.fichier)}?v=${d.version}" target="_blank"><img src="${esc(d.fichier)}?v=${d.version}" alt="Image ${d.numero}" loading="lazy"></a>${d.anciennes.length ? `<figcaption class="nouvelle">v${d.version} · nouvelle</figcaption>` : ""}</figure>`
      : `<div class="manque">pas d'image</div>`;
  // Seules les scènes déjà générées (ou avec des versions archivées) ont une carte
  const cartes = donnees
    .filter((d) => d.fichier || d.anciennes.length)
    .map(
      (d) => `
    <article class="carte${d.anciennes.length ? " versions" : ""}${d.repriseDe ? " repris" : ""}" data-n="${d.numero}">
      <div class="visuel">${d.anciennes.map((a) => figAncienne(d, a)).join("")}${figCourante(d)}</div>
      <div class="infos">
        <header><span class="num">${n2(d.numero)}</span><span class="type ${d.type}">${d.type === "P" ? "P · avec la pie" : "N · sans la pie"}</span>${d.version > 1 ? `<span class="ver">v${d.version}</span>` : ""}</header>
        <p class="phrase">« ${esc(d.phrase)} »</p>
        ${blocMarche(d)}
        ${blocVerif(d)}
        ${blocHistorique(d)}
        <details><summary>Scène du script</summary><p>${esc(d.scene)}</p></details>
        ${d.ocr.length ? `<p class="ocr">⚠ Texte détecté : ${esc(d.ocr.join(" "))}</p>` : d.fichier ? `<p class="ocr-ok">OCR : aucun texte net</p>` : ""}
        <div class="choix" role="radiogroup" aria-label="Verdict image ${d.numero}">
          <label><input type="radio" name="v${d.numero}" value="ok"> OK</label>
          <label><input type="radio" name="v${d.numero}" value="refus"> À refaire</label>
        </div>
        <textarea placeholder="Raison du refus (ex. bec jaune, texte lisible, deux pies…)" rows="2" data-raison="${d.numero}"></textarea>
        ${blocDecision(d)}
      </div>
    </article>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Validation ${esc(video)}</title>
<style>
  :root { --fond: #0f1424; --carte: #182037; --encre: #e9e4d8; --doux: #9aa0b4; --trait: #2a3352; --or: #e8b84a; --ok: #5fc48a; --non: #e07a5f; --orange: #f0973a; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--fond); color: var(--encre); font: 15px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 1400px; margin: 0 auto; padding: 24px 16px 120px; }
  h1 { margin: 0 0 4px; font-size: 24px; }
  .intro { color: var(--doux); margin: 0 0 20px; }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 14px; }
  .carte { display: grid; grid-template-columns: auto 1fr; gap: 12px; background: var(--carte); border: 1px solid var(--trait); border-radius: 10px; padding: 10px; }
  .carte.versions { grid-column: span 2; }
  .carte.ok { border-color: var(--ok); } .carte.refus { border-color: var(--non); }
  .visuel { display: flex; gap: 8px; align-items: flex-start; }
  figure { margin: 0; width: 150px; }
  figcaption { font-size: 12px; color: var(--doux); margin-top: 4px; }
  figcaption span { color: var(--non); }
  figcaption.nouvelle { color: var(--or); font-weight: 600; }
  .ancienne img { opacity: .75; }
  .visuel img { width: 150px; aspect-ratio: 9 / 16; object-fit: cover; border-radius: 6px; display: block; }
  .manque { width: 150px; aspect-ratio: 9 / 16; display: grid; place-items: center; color: var(--doux); border: 1px dashed var(--trait); border-radius: 6px; }
  .infos { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  header { display: flex; gap: 8px; align-items: baseline; }
  .num { font-weight: 700; font-size: 18px; color: var(--or); font-variant-numeric: tabular-nums; }
  .type { font-size: 12px; padding: 1px 8px; border-radius: 99px; border: 1px solid var(--trait); color: var(--doux); }
  .ver { font-size: 12px; color: var(--doux); }
  .phrase { margin: 0; }
  details { color: var(--doux); font-size: 13px; } details p { margin: 4px 0 0; }
  .ocr { margin: 0; color: var(--non); font-weight: 600; font-size: 13px; }
  .ocr-ok { margin: 0; color: var(--doux); font-size: 12px; }
  .verif { font-size: 13px; border-left: 3px solid var(--trait); padding: 2px 0 2px 8px; }
  .verif.ok { border-color: var(--ok); } .verif.ok strong { color: var(--ok); }
  .verif.refus { border-color: var(--non); } .verif.refus strong { color: var(--non); }
  .verif.attente { margin: 0; color: var(--doux); }
  .compr { font-size: 12px; color: var(--doux); } .compr.non { color: var(--non); } .compr.moyen { color: var(--or); }
  .verif ul { margin: 2px 0 0; padding-left: 18px; } .verif li { margin: 1px 0; } .verif li.mineur, .verif li.mineur b { color: var(--doux); }
  .repli { font-size: 13px; color: var(--orange); border-left: 3px solid var(--orange); padding: 2px 0 2px 8px; } .repli p { margin: 2px 0 0; color: var(--encre); }
  .carte.repris { border-color: var(--orange); }
  .marche { margin: 0; font-size: 13px; color: var(--or); } .marche p { margin: 2px 0 0; color: var(--encre); }
  .choix { display: flex; gap: 14px; flex-wrap: wrap; }
  .bilan { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin: 0 0 8px; }
  .tuile { background: var(--carte); border: 1px solid var(--trait); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; }
  .tuile b { font-size: 26px; color: var(--or); font-variant-numeric: tabular-nums; } .tuile span { color: var(--encre); } .tuile small { color: var(--doux); font-size: 12px; }
  .histo ol { margin: 4px 0 0; padding-left: 18px; } .histo li { margin: 4px 0; color: var(--encre); } .histo li p { margin: 2px 0; color: var(--doux); }
  .histo li.refus > strong { color: var(--non); } .histo li.ok > strong { color: var(--ok); } .histo ul { margin: 2px 0; padding-left: 16px; }
  .decision { border-top: 1px dashed var(--trait); padding-top: 6px; font-size: 13px; display: flex; flex-direction: column; gap: 4px; }
  .decision > span { color: var(--doux); }
  .decision input[type=text] { width: 100%; background: var(--fond); color: var(--encre); border: 1px solid var(--trait); border-radius: 6px; padding: 4px 8px; font: inherit; }
  .choix label { cursor: pointer; }
  textarea { width: 100%; resize: vertical; background: var(--fond); color: var(--encre); border: 1px solid var(--trait); border-radius: 6px; padding: 6px 8px; font: inherit; font-size: 13px; }
  #barre { position: fixed; left: 0; right: 0; bottom: 0; background: #0b0f1b; border-top: 1px solid var(--trait); padding: 10px 16px; }
  #barre .inner { max-width: 1400px; margin: 0 auto; display: flex; gap: 14px; align-items: center; flex-wrap: wrap; }
  #compte { color: var(--doux); }
  #cmd { flex: 1 1 360px; font: 13px ui-monospace, Consolas, monospace; color: var(--or); word-break: break-all; }
  button { font: inherit; border: 1px solid var(--or); background: var(--or); color: #1b1608; border-radius: 6px; padding: 6px 14px; cursor: pointer; font-weight: 600; }
  button.second { background: transparent; color: var(--or); }
  @media (max-width: 900px) { .carte.versions { grid-column: auto; grid-template-columns: 1fr; } }
  @media (max-width: 520px) { .grille { grid-template-columns: 1fr; } figure, .visuel img, .manque { width: 110px; } }
</style>
</head>
<body>
<main>
  <h1>Validation des images — ${esc(video)}</h1>
  <p class="intro">Modèle : ${esc(journal.modele ?? "—")}${auto ? " · vérif en mode auto (escalade automatique)" : ""} · ${donnees.filter((d) => d.fichier).length} / ${donnees.length} images générées. Pour chaque image : OK ou à refaire, avec la raison du refus${auto ? ", puis la décision de la vérif (refus justifiés ? défaut raté ? réécritures pertinentes ?)" : ". Le verdict de la vérification automatique (Claude) est affiché à titre indicatif"}. Les images régénérées montrent leurs anciennes versions (et leur verdict) à gauche. Les choix restent en mémoire dans ce navigateur ; « Exporter » enregistre <code>validation.json</code> dans le dossier de la vidéo.</p>
  ${auto ? bilan() : ""}
  <div class="grille">${cartes}</div>
</main>
<div id="barre"><div class="inner">
  <span id="compte"></span>
  <span id="cmd"></span>
  <button type="button" class="second" id="copier">Copier la commande</button>
  <button type="button" id="exporter">Exporter validation.json</button>
</div></div>
<script>
  const ETAT = ${JSON.stringify(etat).replace(/</g, "\\u003c")};
  const CLE = "validation-" + ETAT.video;
  let choix = {};
  try { choix = JSON.parse(localStorage.getItem(CLE) || "{}"); } catch (e) {}
  // Un choix mémorisé pour une autre version de l'image ne vaut plus
  for (const im of ETAT.images) if (choix[im.numero] && choix[im.numero].version !== undefined && choix[im.numero].version !== im.version) delete choix[im.numero];
  // Verdicts déjà exportés pour la même version d'image : repris
  for (const p of ETAT.precedente?.images ?? []) {
    const im = ETAT.images.find((i) => i.numero === p.numero);
    if (im && im.version === p.version && !choix[p.numero]) choix[p.numero] = { statut: p.statut, raison: p.raison || "", decision: p.decisionVerif ?? null, note: p.noteVerif || "", version: p.version };
  }
  const versionDe = (n) => ETAT.images.find((i) => i.numero === n)?.version;
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(choix)); } catch (e) {} };
  const maj = () => {
    let ok = 0, refus = 0;
    for (const im of ETAT.images) {
      const c = choix[im.numero] || {};
      const carte = document.querySelector('.carte[data-n="' + im.numero + '"]'); if (!carte) continue;
      carte.classList.toggle("ok", c.statut === "ok");
      carte.classList.toggle("refus", c.statut === "refus");
      carte.querySelectorAll("input[name=v" + im.numero + "]").forEach((r) => (r.checked = r.value === c.statut));
      const t = carte.querySelector("textarea"); if (document.activeElement !== t) t.value = c.raison || "";
      carte.querySelectorAll("input[name=d" + im.numero + "]").forEach((r) => (r.checked = r.value === c.decision));
      const nt = carte.querySelector("input[data-note]"); if (nt && document.activeElement !== nt) nt.value = c.note || "";
      if (c.statut === "ok") ok++; if (c.statut === "refus") refus++;
    }
    const aRefaire = ETAT.images.filter((im) => choix[im.numero]?.statut === "refus").map((im) => String(im.numero).padStart(2, "0"));
    document.getElementById("compte").textContent = ok + " OK · " + refus + " à refaire · " + (ETAT.images.length - ok - refus) + " sans avis";
    document.getElementById("cmd").textContent = aRefaire.length ? "node projets/images-ia/production/generer-images.mjs --video " + ETAT.video + " --modele " + ETAT.modele + " --refaire   (exporter validation.json d'abord ; refus : " + aRefaire.join(",") + ")" : "";
  };
  document.querySelectorAll("input[type=radio]").forEach((r) => r.addEventListener("change", () => {
    const n = Number(r.name.slice(1)); const champ = r.name[0] === "d" ? "decision" : "statut";
    choix[n] = { ...(choix[n] || {}), [champ]: r.value, version: versionDe(n) }; sauver(); maj();
  }));
  document.querySelectorAll("input[data-note]").forEach((t) => t.addEventListener("input", () => {
    const n = Number(t.dataset.note); choix[n] = { ...(choix[n] || {}), note: t.value, version: versionDe(n) }; sauver(); maj();
  }));
  document.querySelectorAll("textarea").forEach((t) => t.addEventListener("input", () => {
    const n = Number(t.dataset.raison); choix[n] = { ...(choix[n] || {}), raison: t.value, version: versionDe(n) };
    if (t.value.trim() && !choix[n].statut) choix[n].statut = "refus";
    sauver(); maj();
  }));
  document.getElementById("copier").addEventListener("click", (e) => {
    const t = document.getElementById("cmd").textContent; if (!t) return;
    navigator.clipboard.writeText(t).then(() => { e.target.textContent = "Copié"; setTimeout(() => (e.target.textContent = "Copier la commande"), 1200); });
  });
  document.getElementById("exporter").addEventListener("click", async () => {
    const images = ETAT.images.map((im) => ({ numero: im.numero, type: im.type, version: im.version, statut: choix[im.numero]?.statut ?? null, raison: (choix[im.numero]?.raison || "").trim(), decisionVerif: choix[im.numero]?.decision ?? null, noteVerif: (choix[im.numero]?.note || "").trim(), ocr: im.ocr }));
    // Les verdicts des versions précédentes (images régénérées depuis) sont gardés pour la calibration
    const anciens = [...(ETAT.precedente?.historique ?? []), ...(ETAT.precedente?.images ?? []).filter((p) => {
      const im = ETAT.images.find((i) => i.numero === p.numero); return p.statut && im && im.version !== p.version;
    })];
    // Essais consignés par le générateur (escalade) : gardés, avec le verdict de Romain sur la version jugée
    const essais = (ETAT.precedente?.essais ?? []).map((e) => {
      const im = images.find((i) => i.numero === e.numero && i.version === e.version);
      return im?.statut && e.source !== "verif" ? { ...e, verdict: im.statut, raison: im.raison, source: "romain" } : e;
    });
    const p = ETAT.precedente ?? {};
    const sortie = { video: ETAT.video, modele: ETAT.modele, ...(p.modeVerif ? { modeVerif: p.modeVerif, essaisMax: p.essaisMax } : {}), exporteLe: new Date().toISOString(), images, historique: anciens, essais };
    const texte = JSON.stringify(sortie, null, 2) + "\\n";
    try {
      if (window.showSaveFilePicker) {
        const h = await window.showSaveFilePicker({ suggestedName: "validation.json", types: [{ description: "JSON", accept: { "application/json": [".json"] } }] });
        const w = await h.createWritable(); await w.write(texte); await w.close(); return;
      }
    } catch (e) { if (e.name === "AbortError") return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texte], { type: "application/json" })); a.download = "validation.json"; a.click();
  });
  maj();
</script>
</body>
</html>
`;
  writeFileSync(join(dossier, "planche.html"), html);
}
