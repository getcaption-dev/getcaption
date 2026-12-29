// Prints SQL only. Dry run rolls back by default.
import { execFileSync } from "node:child_process";
const schema = execFileSync(process.execPath, ["scripts/new-database.mjs"], {
  encoding: "utf8",
});
if (!schema.startsWith("begin;") || schema.split("commit;").length !== 2)
  throw Error("unexpected schema");
const persist =
  process.argv.length === 3 && process.argv[2] === "--print-commit";
console.log(
  `begin;
set local lock_timeout='3s';
lock table gc_private.purchases,gc_private.memberships,gc_private.meters,gc_private.usage_day in share row exclusive mode;
do $guard$
declare t text;
begin
 if to_regprocedure('public.gc_membership(text,text,boolean,boolean)') is null or
    to_regclass('gc_private.ai_reservations') is not null or
    exists(select 1 from gc_private.purchases where env<>'live') or
    exists(select 1 from gc_private.memberships where env<>'live') or
    exists(select 1 from gc_private.meters where env<>'live')
 then raise exception 'expected live-only V1 database';end if;
 foreach t in array array['purchases','memberships','meters','usage_day'] loop
   execute format('create table gc_private.%I as select * from gc_private.%I','before_v2_'||t,t);
   execute format('alter table gc_private.%I enable row level security','before_v2_'||t);
   execute format('revoke all on gc_private.%I from public,anon,authenticated,service_role','before_v2_'||t);
 end loop;
end $guard$;
` +
    schema.slice(6).split("commit;")[0] +
    `
set local role service_role;
do $verify$
declare a text:=repeat('0',64); q jsonb;
begin
 q:=public.gc_membership_v2(a,'live',false);
 if q->>'status' is distinct from 'ok' then raise exception 'membership unavailable';end if;
 perform public.gc_membership(a,'live',false);
end $verify$;
reset role;
${persist ? "commit;" : "rollback;"}
select '${persist ? "V2_COMMITTED" : "V2_DRY_RUN_ROLLED_BACK"}' as result;`,
);
