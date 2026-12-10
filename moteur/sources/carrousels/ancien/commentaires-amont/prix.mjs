import { TOKEN } from "./commun.mjs";
for (const a of process.argv.slice(2)) {
const r = await fetch(`https://api.apify.com/v2/acts/${a}`, { headers: { Authorization: `Bearer ${TOKEN}` } });
const j = await r.json();
const p = j.data?.pricingInfos?.at(-1);
console.log(a, JSON.stringify(p?.pricingPerEvent?.actorChargeEvents ? Object.fromEntries(Object.entries(p.pricingPerEvent.actorChargeEvents).map(([k,v])=>[k, v.eventPriceUsd ?? v.eventTieredPricingUsd])) : p).slice(0,900));
}
