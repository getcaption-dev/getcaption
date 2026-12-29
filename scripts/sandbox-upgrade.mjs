// Run only against the existing GetCaption V2 sandbox, never a production DB.
import {execFileSync} from "node:child_process";
const schema=execFileSync(process.execPath,["scripts/new-database.mjs"],{encoding:"utf8"});
if(!schema.startsWith("begin;")) throw Error("migration layout");
console.log(`begin;
do $backup$
declare t text;
begin
 if exists(select 1 from gc_private.purchases where env<>'test') or
    exists(select 1 from gc_private.memberships where env<>'test') or
    exists(select 1 from gc_private.meters where env<>'test') or
    not exists(select 1 from gc_private.purchases where env='test')
 then raise exception 'expected an isolated populated sandbox';end if;
 foreach t in array array['purchases','memberships','meters','usage_day'] loop
   execute format('create table gc_private.%I as select * from gc_private.%I','backup_1229_'||t,t);
   execute format('alter table gc_private.%I enable row level security','backup_1229_'||t);
   execute format('revoke all on gc_private.%I from public,anon,authenticated,service_role','backup_1229_'||t);
 end loop;
end $backup$;
`+schema.slice(6).split("commit;")[0]+`
set local role service_role;
do $verify$
declare a text:=repeat('f',64); rid uuid:=gen_random_uuid(); q jsonb;
begin
 begin
   q:=public.gc_membership_v3(a,'test',true,false,'translate',rid);
   if (q->>'remaining')::int is distinct from 1 then raise exception 'reservation failure';end if;
   if not public.gc_restore_ai(a,'test',rid) then raise exception 'restore failed';end if;
   if not public.gc_restore_ai(a,'test',rid) then raise exception 'duplicate failed';end if;
   q:=public.gc_membership_v2(a,'test',false);
   if (q->>'remaining')::int is distinct from 3 then raise exception 'balance failure';end if;
   raise exception using errcode='GC123',message='roll back synthetic data';
 exception when sqlstate 'GC123' then null;
 end;
end $verify$;
reset role;
commit;
select 'GC_V3_READY' as result,
 (select count(*) from gc_private.purchases) as orders,
 (select count(*) from gc_private.backup_1229_purchases) as saved_orders,
 (select count(*) from gc_private.ai_reservations) as reservations;`);
