// Offline scenario planner. No keys, network requests or changes to limits.
// Standard USD per million tokens as checked 2026-12-29.
// https://developers.openai.com/api/docs/models/gpt-6-luna
// https://developers.openai.com/api/docs/models/gpt-5.4-mini
import { tiers } from "../lib/plans.mjs";

const args = process.argv.slice(2).map(Number);
const [
  input = 1000,
  output = 600,
  pro = 1,
  business = 1,
  days = 30,
  dailyTotal = 100,
] = args;
if (
  args.length > 6 ||
  dailyTotal > 130 ||
  args.some((x) => !Number.isSafeInteger(x) || x < 0) ||
  !input ||
  !output ||
  output > 1200 ||
  days < 28 ||
  days > 31
) {
  throw Error(
    "Expected input tokens, kit output tokens (1–1200), Pro users, Business users, days (28–31), daily cap (0–130)",
  );
}
const kitCost = (i, o) => (input * i + output * o) / 1e6;
const free = kitCost(0.1, 0.5);
const paid = kitCost(0.75, 4.5);
const demand = pro * tiers.pro.limit + business * tiers.business.limit;
const dailyFree = Math.min(40, dailyTotal);
const capacity = days * (dailyTotal - dailyFree);
const usd = (value) => "$" + value.toFixed(6);
console.log("Scenario only. One kit per credit. Uncached standard pricing.");
console.log({ input, output, pro, business, days, dailyTotal });
for (const plan of [tiers.pro, tiers.business]) {
  console.log(plan.name, {
    monthlyPrice: usd(plan.monthly / 100),
    annualMonthlyEquivalent: usd(plan.annual / 1200),
    monthlyModelCostAtFullUse: usd(plan.limit * paid),
  });
}
console.log({
  freeKit: usd(free),
  paidKit: usd(paid),
  paidCallsNeeded: demand,
  paidCapacityIfFreePoolFull: capacity,
  paidShortfall: Math.max(0, demand - capacity),
  minimumTotalDailyCallsIfEvenlySpread: 40 + Math.ceil(demand / days),
  modelCostIfAllSlotsPaidKits: usd(days * dailyTotal * paid),
  modelCostAtDemandIncludingFree: usd(demand * paid + dailyFree * days * free),
});
