import { TOKEN, creditApify, depense } from "./commun.mjs";
const c = await creditApify(TOKEN);
console.log(JSON.stringify({ utilise: c?.utilise, limite: c?.limite, reste: c?.reste, depenseAnalyse: depense() }));
