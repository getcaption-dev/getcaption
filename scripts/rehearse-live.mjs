// Uses the local release commit and an ephemeral database. No remote connections.
import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: "utf8" });
const db = await PGlite.create();
try {
  await db.exec(
    "create role anon;create role authenticated;create role service_role;",
  );
  for (const name of ["quota", "orders"])
    await db.exec(run("git", "show", "0fbf40e:db/" + name + ".sql"));
  const a = "a".repeat(64);
  await db.exec(`insert into gc_private.purchases values('live','old','${a}','credits',false,null,null),('live','refund','${a}','credits',true,null,null),('live','plan','${a}','business_month',false,'binding',now()+interval '2 days');
insert into gc_private.memberships values('live','sub','binding','business_month','active',now()+interval '2 days',now());
insert into gc_private.meters(env,actor,spent) values('live','${a}',27);`);
  const read = async (sql) =>
    (await db.query("select " + sql + " as val")).rows[0].val;
  const balance = () =>
    read("public.gc_membership_v2('" + a + "','live',false)");
  const upgrade = (...flags) =>
    db.exec(run(process.execPath, "scripts/live-upgrade.mjs", ...flags));
  await upgrade();
  assert.equal(await read("to_regclass('gc_private.ai_reservations')"), null);
  await upgrade("--print-commit");
  assert.equal(
    await read("(select count(*)::int from gc_private.before_v2_purchases)"),
    3,
  );
  assert.equal(
    await read(
      "has_table_privilege('authenticated','gc_private.before_v2_purchases','SELECT')",
    ),
    false,
  );
  assert.equal((await balance()).credits, 73);
  assert.equal((await balance()).plan, "business");
  const event = async (sku, refund) =>
    db.query("select public.gc_event($1::jsonb)", [
      JSON.stringify({
        actor: a,
        env: "live",
        kind: "order",
        order: sku === "credits" ? "old" : "new",
        sku,
        refund,
      }),
    ]);
  await event("credits_50", false);
  await event("credits_50", false);
  assert.equal((await balance()).credits, 123);
  await event("credits", true);
  await event("credits", false);
  assert.equal((await balance()).credits, 23);
  await assert.rejects(upgrade("--print-commit"), /expected live-only/);
  await db.exec("rollback;");
  assert.equal((await balance()).credits, 23);
  console.log(
    "PASS V1 rollback, upgrade, backup permissions, active plan, spend, refunds, duplicate events and repeat migration guard",
  );
} finally {
  await db.close();
}
