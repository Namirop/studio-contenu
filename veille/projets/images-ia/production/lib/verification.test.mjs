import assert from "node:assert/strict";
import { test } from "node:test";
import { AJOUT_PIE_SERRE, CADRAGE_SERRE, CADRAGE_SERRE_N, bloquants, classerEssais, noterDefaut, causeRefus, niveauDe, codesDepuisRaison, marcheSuivante, sceneMarche2, synchroniserEssais } from "./verification.mjs";

test("cause du refus : raison libre ou codes de la vérif", () => {
  assert.equal(causeRefus({ raison: "ailes qui sortent sur les côtés" }), "pie");
  assert.equal(causeRefus({ raison: "trois mains" }), "pie");
  assert.equal(causeRefus({ raison: "le domino ne tombe pas sur le sac" }), "action");
  assert.equal(causeRefus({ raison: "lettres sur l'enseigne" }), "autre");
  assert.equal(causeRefus({ raison: "cadenas en double tenu à la main, image d'accroche" }), "action");
  assert.equal(causeRefus({ raison: "clé et cadenas mal raccordés, cadenas qui flotte" }), "action");
  assert.equal(causeRefus({ raison: "siège incomplet sous la pie" }), "action");
  assert.equal(causeRefus({ raison: "pie coupée à la taille, plan trop serré" }), "autre");
  assert.equal(causeRefus({ codes: ["personnage_en_trop"] }), "action");
  assert.equal(causeRefus({ codes: ["cadre_bordure", "main_hanche"] }), "pie");
  assert.equal(causeRefus({ codes: ["symboles_objet"] }), "action");
  assert.equal(causeRefus({ codes: ["texte_lisible"] }), "autre");
});

test("échelle : la pie passe directement à la marche 2, l'action à la 3 après un échec en 1", () => {
  assert.equal(marcheSuivante([0], "pie"), 2);
  assert.equal(marcheSuivante([0, 2], "pie"), 3);
  assert.equal(marcheSuivante([0, 2, 3], "pie"), 3);
  assert.equal(marcheSuivante([0, 2, 3, 3], "pie"), 4);
  assert.equal(marcheSuivante([0, 2, 3, 3, 4], "pie"), 5);
  assert.equal(marcheSuivante([0], "action"), 1);
  assert.equal(marcheSuivante([0, 1], "action"), 3);
  assert.equal(marcheSuivante([0], "autre"), 1);
  assert.equal(marcheSuivante([0, 1], "autre"), 1);
  assert.equal(marcheSuivante([0, 1, 1], "autre"), 2);
  assert.equal(marcheSuivante([0, 1, 1, 2], "autre"), 3);
  // jamais de retour en arrière : après une marche 3, un refus « autre » ne revient pas en 1 ou 2
  assert.equal(marcheSuivante([0, 1, 3], "autre"), 3);
  assert.equal(marcheSuivante([], "pie"), 2);
});

test("plafond d'essais (mode auto) : le dernier essai change de marche, puis le repli", () => {
  // 3 essais max : initial + 2 régénérations
  assert.equal(marcheSuivante([0], "pie", 2), 2);
  assert.equal(marcheSuivante([0, 2], "pie", 1), 3);
  assert.equal(marcheSuivante([0, 2, 3], "pie", 0), 5);
  assert.equal(marcheSuivante([0], "action", 2), 1);
  assert.equal(marcheSuivante([0, 1], "action", 1), 3);
  assert.equal(marcheSuivante([0], "autre", 2), 1);
  assert.equal(marcheSuivante([0, 1], "autre", 1), 2);
  assert.equal(marcheSuivante([0, 1, 2], "autre", 0), 5);
});

test("taille ou queue rognée (mineurs, bloquants en image stricte) : pas une cause « pie »", () => {
  assert.equal(causeRefus({ codes: ["taille_pie"] }), "autre");
  assert.equal(causeRefus({ codes: ["queue_pattes", "ailes_plumes"] }), "pie");
});

test("marche 2 : cadrage resserré, ailes cachées et mains occupées si la pie est en cause", () => {
  const p = sceneMarche2({ type: "P", scene: "The magpie pointing.", cadrage: undefined }, "pie");
  assert.equal(p.cadrage, CADRAGE_SERRE);
  assert.equal(p.scene, `The magpie pointing. ${AJOUT_PIE_SERRE}`);
  assert.equal(sceneMarche2({ type: "P", scene: "X.", cadrage: undefined }, "autre").scene, "X.");
  assert.deepEqual(sceneMarche2({ type: "N", scene: "A calendar." }, "autre"), { scene: "A calendar.", cadrage: CADRAGE_SERRE_N });
});

test("codes déduits des raisons de Romain (calibration)", () => {
  assert.deepEqual(codesDepuisRaison("tache blanche sur une seule épaule + ailes qui sortent sur les côtés + main sur la hanche").sort(), ["ailes_plumes", "main_hanche"]);
  assert.deepEqual(codesDepuisRaison("ailes irisées arc-en-ciel au lieu de bleu canard mat + pie coupée par le bord droit").sort(), ["ailes_plumes", "sujet_coupe"]);
  assert.deepEqual(codesDepuisRaison("cadre/bordure fine autour de l'image"), ["cadre_bordure"]);
  assert.deepEqual(codesDepuisRaison(""), []);
});

test("les verdicts de Romain sont reportés sur les essais consignés, par numéro et version", () => {
  const v = { images: [{ numero: 3, version: 2, statut: "refus", raison: "texte" }], historique: [{ numero: 3, version: 1, statut: "refus", raison: "cadre" }], essais: [{ numero: 3, version: 1 }, { numero: 3, version: 2 }, { numero: 4, version: 1 }] };
  assert.equal(synchroniserEssais(v), 2);
  assert.equal(v.essais[0].raison, "cadre");
  assert.equal(v.essais[1].verdict, "refus");
  assert.equal(v.essais[2].verdict, undefined);
});

test("deux niveaux : niveau imposé par le code, sinon celui du vérificateur ; refus = au moins un bloquant", () => {
  assert.equal(niveauDe({ code: "ailes_plumes", niveau: "mineur" }), "bloquant");
  assert.equal(niveauDe({ code: "taille_pie", niveau: "bloquant" }), "mineur");
  assert.equal(niveauDe({ code: "texte_lisible", niveau: "mineur" }), "mineur");
  assert.equal(niveauDe({ code: "texte_lisible", niveau: "bloquant" }), "bloquant");
  assert.equal(niveauDe({ code: "main_hanche" }), "bloquant");
  assert.deepEqual(bloquants([{ code: "queue_pattes", niveau: "mineur" }, { code: "decor_flottant", niveau: "bloquant" }]), []);
  // règle stricte (images 1 à 3 et dernière) : niveau effectif enregistré par la vérif
  assert.equal(bloquants([{ code: "decor_flottant", niveau: "bloquant", effectif: "bloquant" }]).length, 1);
  assert.deepEqual(codesDepuisRaison("clé et cadenas mal raccordés, cadenas qui flotte"), ["objet_incoherent"]);
  assert.deepEqual(codesDepuisRaison("pie coupée à la taille, plan trop serré"), ["sujet_coupe"]);
});

test("recalibrage du 07/10 : test des 1,5 s, garde-fou des justifications, « autre » jamais bloquant", () => {
  assert.equal(noterDefaut({ code: "ailes_plumes", niveau: "bloquant", detail: "aile sortant du dos", remarquable: true }).effectif, "bloquant");
  assert.equal(noterDefaut({ code: "ailes_plumes", niveau: "bloquant", detail: "aile sortant du dos", remarquable: false }).effectif, "mineur");
  const d = noterDefaut({ code: "objet_incoherent", niveau: "bloquant", detail: "un léger doublon qui reste tolérable", remarquable: true });
  assert.equal(d.effectif, "mineur");
  assert.match(d.retrograde, /justification/);
  assert.equal(noterDefaut({ code: "autre", niveau: "bloquant", detail: "panneau", remarquable: true }).effectif, "mineur");
  assert.equal(noterDefaut({ code: "autre", niveau: "bloquant", detail: "panneau", remarquable: true }, true).effectif, "mineur");
  // image stricte : un mineur remarquable bloque, un défaut non remarqué en 1,5 s non
  assert.equal(noterDefaut({ code: "decor_flottant", niveau: "mineur", detail: "lampe qui flotte au centre", remarquable: true }, true).effectif, "bloquant");
  assert.equal(noterDefaut({ code: "decor_flottant", niveau: "mineur", detail: "lampe qui flotte au centre", remarquable: false }, true).effectif, "mineur");
  assert.equal(noterDefaut({ code: "personnage_en_trop", niveau: "mineur", detail: "figurant au fond", remarquable: true }).effectif, "mineur");
  assert.equal(noterDefaut({ code: "fond_vide", niveau: "mineur", detail: "ciel étoilé à découvert dans le hall", remarquable: true }).effectif, "bloquant");
});

test("repli : essais classés du moins grave au plus grave, sans design de la pie ni texte lisible", () => {
  const e = (version, ...codes) => ({ version, verif: { verdict: "refus", defauts: codes.map((code) => ({ code, effectif: "bloquant" })) } });
  const { eligibles, tous } = classerEssais([e(1, "texte_lisible"), e(2, "personnage_en_trop", "action_absente"), e(3, "ailes_plumes"), e(4, "personnage_en_trop")]);
  assert.deepEqual(eligibles.map((x) => x.version), [4, 2]);
  assert.deepEqual(tous.map((x) => x.version), [4, 3, 1, 2]);
});
