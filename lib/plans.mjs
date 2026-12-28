export const tiers = {
  free: { name: "Free", monthly: 0, annual: 0, limit: 3, rows: 3, voices: 0 },
  pro: {
    name: "Pro",
    monthly: 999,
    annual: 9590,
    limit: 300,
    rows: 100,
    voices: 3,
  },
  business: {
    name: "Business",
    monthly: 2999,
    annual: 28790,
    limit: 1500,
    rows: 500,
    voices: 20,
  },
};
export const products = {
  pro_month: 999,
  pro_year: 9590,
  business_month: 2999,
  business_year: 28790,
  credits: 499,
};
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
