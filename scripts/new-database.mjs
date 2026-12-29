import { readFileSync } from "node:fs";
const source = (name) =>
  readFileSync(new URL("../db/" + name + ".sql", import.meta.url), "utf8");
const [tables, legacy] = source("quota").split("drop function");
if (!legacy || !tables.includes("usage_day"))
  throw Error("Check migration layout");
const orders = source("orders").trim();
if (!orders.startsWith("begin;") || !orders.endsWith("commit;"))
  throw Error("Check transaction");
console.log(
  tables +
    orders.slice(6, -7) +
    `
do $check$
declare r text;
begin
 foreach r in array array['anon','authenticated'] loop
  if has_function_privilege(r,'public.gc_event(jsonb)','EXECUTE') or
     has_function_privilege(r,'public.gc_refund_period(text,text,text,text)','EXECUTE') or
     has_function_privilege(r,'public.gc_membership_v3(text,text,boolean,boolean,text,uuid)','EXECUTE') or
     has_function_privilege(r,'public.gc_restore_ai(text,text,uuid)','EXECUTE') or
     has_function_privilege(r,'public.gc_membership_v2(text,text,boolean,boolean,text)','EXECUTE') or
     has_schema_privilege(r,'gc_private','USAGE') then raise exception 'unexpected public permissions'; end if;
 end loop;
 if not has_function_privilege('service_role','public.gc_event(jsonb)','EXECUTE') or
    not has_function_privilege('service_role','public.gc_refund_period(text,text,text,text)','EXECUTE') or
    not has_function_privilege('service_role','public.gc_membership_v3(text,text,boolean,boolean,text,uuid)','EXECUTE') or
    not has_function_privilege('service_role','public.gc_restore_ai(text,text,uuid)','EXECUTE') or
    not has_function_privilege('service_role','public.gc_membership_v2(text,text,boolean,boolean,text)','EXECUTE') then raise exception 'missing server access'; end if;
end $check$;
commit;
select public.gc_membership_v2(repeat('0',64),'test',false,false) as getcaption_read_only_check;`,
);
