export const tiers = {
  free: {
    name: "Free",
    monthly: 0,
    annual: 0,
    limit: 3,
    rows: 3,
    voices: 0,
    multi: false,
  },
  pro: {
    name: "Pro",
    monthly: 2999,
    annual: 28790,
    limit: 500,
    rows: 200,
    voices: 5,
    multi: true,
  },
  business: {
    name: "Business",
    monthly: 6999,
    annual: 67190,
    limit: 2000,
    rows: 1000,
    voices: 20,
    multi: true,
  },
};
export const packs = {
  credits_50: { units: 50, price: 699 },
  credits_150: { units: 150, price: 1499 },
  credits_500: { units: 500, price: 3999 },
};
export const isPack = (sku) => Object.hasOwn(packs, sku);
export const products = {
  pro_month: tiers.pro.monthly,
  pro_year: tiers.pro.annual,
  business_month: tiers.business.monthly,
  business_year: tiers.business.annual,
  ...Object.fromEntries(
    Object.entries(packs).map(([sku, p]) => [sku, p.price]),
  ),
};
export const costs = { basic: 1, translate: 2, bundle: 5 };
export const freeMarkets = ["KR", "US"];
export const freeChannels = ["Listing", "Instagram"];
export const money = (cents) => "$" + (cents / 100).toFixed(2);
export const languages = [
  "English",
  "한국어",
  "Español",
  "Français",
  "Deutsch",
  "日本語",
];
export const environment = (e) => (e.STORE_MODE === "test" ? "test" : "live");
export const canonical = (e) => {
  const origin = new URL(e.NEXTAUTH_URL).origin;
  return origin === "https://getcaption.ai"
    ? "https://www.getcaption.ai"
    : origin;
};

export const checkoutAvailable = (mode, ai, enabled) =>
  mode === "test" || (mode === "live" && ai === true && enabled === true);
