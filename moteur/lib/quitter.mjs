// moteur/lib/quitter.mjs
// Sortir (process.exit) pendant que des connexions de fetch se ferment fait planter Node sous Windows : l'assertion
// UV_HANDLE_CLOSING remplace le code de retour par 127, et un passage réussi passe pour un échec. On les ferme avant.

export async function quitter(code) {
  await globalThis[Symbol.for("undici.globalDispatcher.1")]?.destroy().catch(() => {});
  await new Promise((fini) => setTimeout(fini, 200));
  process.exit(code);
}
