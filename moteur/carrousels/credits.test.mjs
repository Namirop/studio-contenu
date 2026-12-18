import assert from "node:assert/strict";
import { test } from "node:test";
import { lignesCredits, poserCredits } from "./credits.mjs";
import { lireLangue } from "./langue.mjs";

const fr = lireLangue(null, "fr");
const en = lireLangue(null, "en");
const photo = (id, source, auteur, licence) => ({ image: { choisie: id, candidates: [{ id, source, auteur, licence }] } });
const carrousel = { slides: [
  photo("u1", "unsplash", "Annie Spratt"),
  photo("u2", "unsplash", "Carl Beech"),
  { image: { construite: { type: "liste" }, choisie: "u3", candidates: [{ id: "u3", source: "unsplash", auteur: "Caché" }] } },
  photo("c1", "commons", "Jean Dupont", "CC BY 4.0"),
  photo("u4", "unsplash", "Annie Spratt"),
] };

test("crédits : photographes Unsplash nommés une fois, images construites ignorées, CC BY à part", () => {
  assert.deepEqual(lignesCredits(carrousel, fr), ["Illustrations : Jean Dupont (CC BY 4.0), via Wikimedia Commons.", "Photos : Annie Spratt et Carl Beech sur Unsplash."]);
  assert.equal(lignesCredits({ slides: [carrousel.slides[0]] }, en)[0], "Photo by Annie Spratt on Unsplash.");
});

test("crédits : posés avant les hashtags, remplacés au rendu suivant au lieu de s'ajouter", () => {
  const d1 = poserCredits("Question ?\n\nMoi, une réponse.\n\n#lecture #livres", lignesCredits(carrousel, fr), fr);
  assert.match(d1, /Moi, une réponse\.\n\nIllustrations : .*\n\nPhotos : Annie Spratt et Carl Beech sur Unsplash\.\n\n#lecture #livres$/);
  const d2 = poserCredits(d1, ["Photo : Carl Beech sur Unsplash."], fr);
  assert.doesNotMatch(d2, /Annie|Illustrations/);
  assert.equal((d2.match(/Unsplash/g) || []).length, 1);
});
