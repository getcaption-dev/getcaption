// No network unless explicitly run with --live and an API key on stdin.
// Only public product fixtures are submitted. No database credentials needed.
import { handle } from "../lib/gate.mjs";
import { labels, limits } from "../lib/options.mjs";
import { examples, draft } from "../lib/studio.mjs";
import { readFileSync } from "node:fs";

const live = process.argv[2] === "--live";
if (process.argv.length !== (live ? 3 : 2)) throw Error("Unexpected arguments");
if (live && process.stdin.isTTY)
  throw Error("Use the masked PowerShell prompt.");
const key = live ? readFileSync(0, "utf8").trim() : "mock";
if (live && !/^sk-[A-Za-z0-9_-]{20,}$/.test(key))
  throw Error("Invalid key format");
const env = {
  AI_ENABLED: "true",
  OPENAI_API_KEY: key,
  NEXTAUTH_URL: "https://fixture.invalid",
  ACCOUNT_SECRET: "x".repeat(32),
  SUPABASE_URL: "https://fixture.supabase.co",
  SUPABASE_SECRET_KEY: "fixture",
};
const product = examples[1];
const endpoint = "https://api.openai.com/v1/chat/completions";
const runs = [
  ["free", "gpt-6-luna", 0.1, 0.5],
  ["pro", "gpt-5.4-mini", 0.75, 4.5],
];
let total = 0;
for (const [plan, model, input, output] of runs) {
  let sent = false,
    status = 0,
    usage,
    reason;
  const res = {
    setHeader() {},
    status(code) {
      this.code = code;
      return this;
    },
    json(value) {
      return value;
    },
  };
  const result = await handle(
    "kit",
    {
      method: "POST",
      headers: { origin: env.NEXTAUTH_URL, "content-type": "application/json" },
      body: product,
    },
    res,
    async () => ({ user: { id: "fixture" } }),
    env,
    async (url, options) => {
      if (url === env.SUPABASE_URL + "/rest/v1/rpc/gc_restore_ai")
        return Response.json(true);
      if (url === env.SUPABASE_URL + "/rest/v1/rpc/gc_membership_v3")
        return Response.json({ plan, status: "ok", credits: 0, remaining: 1 });
      const body = JSON.parse(options.body);
      if (
        sent ||
        url !== endpoint ||
        body.model !== model ||
        body.store !== false ||
        body.max_completion_tokens !== 1200 ||
        body.n != null ||
        Buffer.byteLength(options.body) > 6000 ||
        options.redirect !== "error" ||
        body.messages[1].content !== JSON.stringify(product)
      )
        throw Error("Unexpected request");
      sent = true;
      if (!live) {
        const fields = draft(product);
        return Response.json({
          choices: [
            {
              finish_reason: "stop",
              message: {
                content: JSON.stringify(
                  Object.fromEntries(labels.map((k, i) => [k, fields[i]])),
                ),
              },
            },
          ],
        });
      }
      const r = await fetch(endpoint, options);
      status = r.status;
      const data = await r.json();
      usage = data.usage;
      if (
        Number.isFinite(usage?.prompt_tokens) &&
        Number.isFinite(usage?.completion_tokens)
      ) {
        const usd =
          (usage.prompt_tokens * input + usage.completion_tokens * output) /
          1e6;
        total += usd;
        console.log(
          model,
          usage.prompt_tokens,
          usage.completion_tokens,
          "Estimated USD",
          usd.toFixed(8),
        );
      }
      if (status === 200) {
        const choice = data.choices?.[0];
        try {
          const fields = JSON.parse(choice.message.content);
          const issues = labels.filter((label, i) => {
            const v = fields[label]?.trim();
            return (
              !v ||
              v.length > limits[i] ||
              (i === 7 && !/#[\p{L}\p{N}_]+/u.test(v))
            );
          });
          reason = issues.length
            ? "Invalid fields " + issues.join(", ")
            : "Check duplicates or schema";
        } catch {
          reason =
            choice?.finish_reason === "length"
              ? "Token limit"
              : "Incomplete JSON";
        }
      }
      if (/^[a-z_]{1,50}$/.test(data.error?.code ?? ""))
        reason = data.error.code;
      return Response.json(data, { status });
    },
  );
  if (
    !sent ||
    !result.captions ||
    (live &&
      (!usage ||
        !Number.isFinite(usage.prompt_tokens) ||
        !Number.isFinite(usage.completion_tokens)))
  ) {
    console.error(
      model,
      "Stopped without retry",
      status,
      reason ?? "Check network, access or output format",
    );
    process.exitCode = 1;
    if (status === 200 && usage && !result.captions) continue;
    break;
  }
  if (live) {
    result.captions.forEach((v, i) =>
      console.log(labels[i], JSON.stringify(v)),
    );
  } else
    console.log(
      model,
      "offline fixture only",
      result.captions.length,
      "fields",
    );
}
if (live)
  console.log(
    "Estimated USD for measured requests",
    total ? total.toFixed(8) : "unknown",
  );
