import {
  configured,
  checkProduct,
  membership,
  productField,
} from "../lib/commerce.mjs";
import { products } from "../lib/plans.mjs";
const e = process.env;
async function check(name, fn) {
  try {
    if ((await fn()) === false) throw Error();
    console.log("OK", name);
  } catch {
    process.exitCode = 1;
    console.error("CHECK", name);
  }
}
await check("Google OAuth configuration", () =>
  Boolean(
    e.GOOGLE_CLIENT_ID &&
    e.GOOGLE_CLIENT_SECRET &&
    e.NEXTAUTH_SECRET?.length >= 32 &&
    e.NEXTAUTH_URL?.startsWith("https://"),
  ),
);
for (const sku of Object.keys(products)) {
  const field = productField(sku, e);
  await check(field + " present", () => Boolean(e[field]?.trim()));
}
if (e.STORE_MODE === "live") {
  await check("Live refund cancellation token present", () =>
    Boolean(e.POLAR_SUBSCRIPTION_TOKEN?.trim()),
  );
  await check(
    "Live domain",
    () => e.NEXTAUTH_URL === "https://www.getcaption.ai",
  );
}
if (e.IMAGE_STUDIO_ENABLED === "true") {
  await check(
    "Dedicated image API key",
    () =>
      Boolean(e.OPENAI_IMAGE_KEY?.trim()) &&
      e.OPENAI_IMAGE_KEY !== e.OPENAI_API_KEY,
  );
}
await check("Polar and database settings", () => configured(e));
if (configured(e)) {
  for (const sku of Object.keys(products))
    await check(sku, () => checkProduct(e, sku));
  await check("membership RPC", () => membership("preflight", e));
}
await check("OpenAI key present", () => Boolean(e.OPENAI_API_KEY));
console.log("No purchase, AI generation or database write attempted.");
