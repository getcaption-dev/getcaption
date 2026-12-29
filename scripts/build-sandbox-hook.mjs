import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { products } from "../lib/plans.mjs";
const ids = parseEnv(
  readFileSync("../GetCaption-Polar-Sandbox-V2.txt", "utf8"),
);
const catalog = {};
for (const key of [
  "POLAR_ORGANIZATION_ID",
  ...Object.keys(products).map((k) => "POLAR_" + k.toUpperCase() + "_ID"),
]) {
  if (!/^[a-f0-9-]{36}$/.test(ids[key])) throw Error(key);
  catalog[key] = ids[key];
}
const output = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    import {sandboxHook} from "./lib/sandbox-hook.mjs";
    const url="https://xoxpunysrdcyjfzouukk.supabase.co";
    if (Deno.env.get("SUPABASE_URL") !== url) throw Error("Wrong sandbox project");
    Deno.serve(request=>sandboxHook(request,{
      ...${JSON.stringify(catalog)}, STORE_MODE:"test", SUPABASE_URL:url,
      SUPABASE_SECRET_KEY:Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
      POLAR_SUBSCRIPTION_TOKEN:Deno.env.get("GC_POLAR_SANDBOX_SUBSCRIPTIONS"),
      POLAR_WEBHOOK_SECRET:Deno.env.get("GC_POLAR_SANDBOX_SECRET")
    }));
  `,
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  external: ["@polar-sh/sdk/2026-10"],
});
process.stdout.write(
  output.outputFiles[0].text.replace(
    '"@polar-sh/sdk/2026-10"',
    '"npm:@polar-sh/sdk@1.0.2/2026-10"',
  ),
);
