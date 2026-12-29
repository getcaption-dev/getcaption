// Only report filenames. Never include matched values in CI output.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8" }).split("\0").filter(Boolean);
const known =
  /\b(?:sk-(?:proj-|svcacct-)?[\w-]{30,}|sb_secret_[\w-]{20,}|polar_(?:oat|pat|sat|cst|mst)_[\w-]{20,}|whsec_[\w+/=-]{20,}|GOCSPX-[\w-]{18,}|gh[pousr]_[\w]{30,}|github_pat_[\w]{30,}|eyJ[\w-]{15,}\.[\w-]{15,}\.[\w-]{16,})|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/;
const server =
  /\b(?:OPENAI_API_KEY|OPENAI_IMAGE_KEY|POLAR_ACCESS_TOKEN|POLAR_SUBSCRIPTION_TOKEN|POLAR_WEBHOOK_SECRET|SUPABASE_SECRET_KEY|GOOGLE_CLIENT_SECRET|NEXTAUTH_SECRET|ACCOUNT_SECRET)\b/;
const tracked = git("ls-files", "-z");
const assets = readdirSync(".next/static", {
  recursive: true,
  withFileTypes: true,
})
  .filter((e) => e.isFile())
  .map((e) => join(e.parentPath, e.name));
if (!assets.some((file) => file.endsWith(".js")))
  throw Error("Build before checking public assets");
let flagged = 0;
function scan(path, publicFile) {
  const body = readFileSync(path, "utf8");
  if (
    known.test(body) ||
    (publicFile && server.test(body)) ||
    (/(^|\/)\.env($|\.)/.test(path) && path !== ".env.example") ||
    /NEXT_PUBLIC_[A-Z0-9_]*(?:SECRET|ACCESS_TOKEN|PRIVATE_KEY|OPENAI_API_KEY)\b/.test(
      body,
    )
  ) {
    console.error("Review", path);
    flagged++;
  }
}
for (const file of tracked) scan(file, file.startsWith("public/"));
for (const file of assets) scan(file, true);
if (process.argv.includes("--offline"))
  scan("../GetCaption-V2-Preview.html", true);
console.log({ tracked: tracked.length, assets: assets.length, flagged });
if (flagged) process.exitCode = 1;
