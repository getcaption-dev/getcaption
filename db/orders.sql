begin;
create schema if not exists gc_private;
revoke all on schema gc_private from public,anon,authenticated;
create table if not exists gc_private.purchases(
 env text, order_id text, actor text not null, sku text not null, refunded boolean not null,
 primary key(env,order_id)
);
alter table gc_private.purchases add column if not exists binding text;
alter table gc_private.purchases add column if not exists paid_until timestamptz;
create index if not exists gc_period on gc_private.purchases(env,binding);
create table if not exists gc_private.memberships(
 env text, sub_id text, order_id text not null, sku text not null, state text not null, until_at timestamptz,
 changed timestamptz not null, primary key(env,sub_id)
);
create table if not exists gc_private.meters(
 env text,actor text,day date,month date, free_used int not null default 0,paid_used int not null default 0,
 spent int not null default 0, recent timestamptz, primary key(env,actor)
);
alter table gc_private.meters add column if not exists translations int not null default 0;
alter table gc_private.meters add column if not exists free_attempts int not null default 0;
create table if not exists gc_private.ai_reservations(
 request_id uuid primary key, env text not null, actor text not null,
 day date not null, is_free boolean not null, translation boolean not null,
 included int not null, extra int not null, restored boolean not null default false
);
revoke all on gc_private.ai_reservations from service_role;
-- A database owner must opt into extra capacity. Never infer a spending
-- increase from webhook traffic, browser parameters or subscription counts.
create table if not exists gc_private.capacity(
 env text primary key check(env in ('test','live')),
 daily_calls integer not null check(daily_calls between 0 and 130)
);
revoke all on gc_private.capacity from service_role;
do $$ declare t text;begin
 foreach t in array array['purchases','memberships','meters','capacity','ai_reservations'] loop
  execute format('alter table gc_private.%I enable row level security',t);
  execute format('revoke all on gc_private.%I from public,anon,authenticated',t);
 end loop;
end $$;
create index if not exists gc_purchases_actor on gc_private.purchases(env,actor);
create index if not exists gc_sub_order on gc_private.memberships(env,order_id);
create or replace function public.gc_event(p jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 e text:=p->>'env'; o text:=p->>'order'; a text:=p->>'actor'; s text:=p->>'sku'; sub text:=p->>'sub';
begin
 if e not in ('test','live') or e is null then raise exception 'env'; end if;
 if s not in ('pro_month','pro_year','business_month','business_year','credits','credits_50','credits_150','credits_500') or s is null then raise exception 'sku'; end if;
 if p->>'kind'='order' then
   if a is null or a !~ '^[a-f0-9]{64}$' then raise exception 'actor'; end if;
   insert into gc_private.purchases as old(env,order_id,actor,sku,refunded,binding,paid_until)
   values(e,o,a,s,(p->>'refund')::boolean,p->>'binding',(p->>'until')::timestamptz)
    on conflict(env,order_id) do update set refunded=old.refunded or excluded.refunded,
      paid_until=coalesce(old.paid_until,excluded.paid_until)
      where old.actor=excluded.actor and old.sku=excluded.sku and old.binding is not distinct from excluded.binding;
   if not found then raise exception 'ownership';end if;
 elsif p->>'kind'='subscription' and s not like 'credits%' then
   insert into gc_private.memberships as prior values(e,sub,o,s,p->>'state',(p->>'until')::timestamptz,(p->>'changed')::timestamptz)
   on conflict(env,sub_id) do update set order_id=excluded.order_id,sku=excluded.sku,state=excluded.state,until_at=excluded.until_at,changed=excluded.changed
   where prior.changed<excluded.changed;
 else raise exception 'event'; end if;
 return true;
end $$;

create or replace function public.gc_refund_period(p_env text,p_order text,p_actor text,p_binding text)
returns timestamptz language sql security definer set search_path='' as $$
 select paid_until from gc_private.purchases
 where env=p_env and order_id=p_order and actor=p_actor and binding=p_binding and refunded
$$;
revoke all on function public.gc_refund_period(text,text,text,text) from public,anon,authenticated;
grant execute on function public.gc_refund_period(text,text,text,text) to service_role;

create or replace function public.gc_membership_v3(p_actor text,p_env text,p_reserve boolean,p_premium boolean,p_action text,p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 today date:=(statement_timestamp() at time zone 'Asia/Seoul')::date;
 m date:=date_trunc('month',today)::date;
 u gc_private.meters%rowtype;
 tier text:='free'; subscription text; total int; allowance int; available int;
 extra int; status text:='ok'; valid_until timestamptz; state text;
 cost int; included int; free_pool int; uses_free boolean;
begin
 if p_actor is null or p_actor !~ '^[a-f0-9]{64}$' or p_env is null or p_env not in ('live','test') or p_reserve is null then raise exception 'bad input'; end if;
 cost:=case p_action when 'basic' then 1 when 'translate' then 2 when 'bundle' then 5 end;
 if cost is null or p_premium is null then raise exception 'action';end if;
 if p_reserve then
   insert into gc_private.usage_day values(today,'global:'||p_env,0,null) on conflict do nothing;
   select calls into total from gc_private.usage_day where day=today and actor='global:'||p_env for update;
   insert into gc_private.meters(env,actor) values(p_env,p_actor) on conflict do nothing;
   perform 1 from gc_private.meters where env=p_env and actor=p_actor for update;
 end if;
 select * into u from gc_private.meters where env=p_env and actor=p_actor;
 if u.day is distinct from today then u.free_used:=0;u.translations:=0;u.free_attempts:=0;end if;
 if u.month is distinct from m then u.paid_used:=0;end if;
 select split_part(s.sku,'_',1),s.sub_id,s.until_at,s.state into tier,subscription,valid_until,state
 from gc_private.memberships s join gc_private.purchases p on p.env=s.env and p.binding=s.order_id and p.sku=s.sku

 where s.env=p_env and p.actor=p_actor and not p.refunded and p.sku not like 'credits%'
 and s.state in ('active','cancelled') and s.until_at>now()
 and p.paid_until>=s.until_at
 order by (s.sku like 'business%') desc,s.until_at desc limit 1;
 tier:=coalesce(tier,'free');
 if subscription is null then
   -- A refunded period can still block a new subscription at Polar.
   -- Preserve portal access until revocation or the scheduled end, without granting paid usage.
   select s.sub_id,s.state,s.until_at into subscription,state,valid_until
   from gc_private.memberships s join gc_private.purchases p on p.env=s.env and p.binding=s.order_id and p.sku=s.sku
   where s.env=p_env and p.actor=p_actor and s.state <> 'expired'
   and (s.state <> 'cancelled' or s.until_at>now()) order by s.changed desc limit 1;
 end if;
 select greatest(0,coalesce(sum(case sku when 'credits' then 100 when 'credits_50' then 50 when 'credits_150' then 150 when 'credits_500' then 500 else 0 end),0)-coalesce(u.spent,0)) into extra from gc_private.purchases
 where env=p_env and actor=p_actor and sku like 'credits%' and not refunded;
 allowance:=case tier when 'business' then 2000 when 'pro' then 500 else 3 end;
 available:=greatest(0,allowance-(case when tier='free' then u.free_used else u.paid_used end));
 if p_reserve then
   -- Under the existing per-day global lock. Never spend add-ons in
   -- place of an unused daily allowance without the buyer's consent.
   uses_free:=tier='free' and available>0;
   if uses_free then
     select calls into free_pool from gc_private.usage_day where day=today and actor='free:'||p_env;
   end if;
   if (p_premium or p_action='bundle') and tier='free' then status:='upgrade';
   elsif p_action='translate' and tier='free' and u.translations>=1 then status:='translation_limit';
   elsif total>=coalesce((select daily_calls from gc_private.capacity where env=p_env),100) then status:='global';
   elsif uses_free and coalesce(free_pool,0)>=40 then status:='global';
   elsif available+extra<cost then status:=case when tier='free' then 'daily' else 'monthly' end;
   elsif uses_free and u.free_attempts>=6 then status:='attempt_limit';
   elsif u.recent>clock_timestamp()-interval '5 seconds' then status:='wait';
   else
    if uses_free then
      u.free_attempts:=u.free_attempts+1;
      insert into gc_private.usage_day as pool(day,actor,calls)
      values(today,'free:'||p_env,1)
      on conflict(day,actor) do update set calls=pool.calls+1;
    end if;
    included:=least(cost,available);
    if p_request is not null then
      insert into gc_private.ai_reservations(request_id,env,actor,day,is_free,translation,included,extra)
      values(p_request,p_env,p_actor,today,tier='free',p_action='translate',included,cost-included);
      delete from gc_private.ai_reservations where day<today-7;
    end if;
    available:=available-included;
    extra:=extra-(cost-included);
    u.spent:=u.spent+(cost-included);
    if tier='free' then
      u.free_used:=u.free_used+included;
      if p_action='translate' then u.translations:=u.translations+1;end if;
    else u.paid_used:=u.paid_used+included;end if;
    update gc_private.usage_day set calls=calls+1 where day=today and actor='global:'||p_env;
    update gc_private.meters set day=today,month=m,translations=u.translations,free_attempts=u.free_attempts,free_used=u.free_used,paid_used=u.paid_used,spent=u.spent,recent=clock_timestamp()
     where env=p_env and actor=p_actor;
    delete from gc_private.usage_day where day<today-7;
   end if;
 end if;
 return jsonb_build_object('plan',tier,'status',status,'remaining',available,'credits',extra,'subscription',subscription,'until',valid_until,'state',state);
end $$;
-- Existing read clients and the previous server release keep their signature.
create or replace function public.gc_membership_v2(p_actor text,p_env text,p_reserve boolean,p_premium boolean default false,p_action text default 'basic')
returns jsonb language sql security definer set search_path='' as $$
 select public.gc_membership_v3(p_actor,p_env,p_reserve,p_premium,p_action,null)
$$;

create or replace function public.gc_restore_ai(p_actor text,p_env text,p_request uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare r gc_private.ai_reservations%rowtype;
begin
 -- Lock the meter before the receipt, in the same order as a reservation.
 perform 1 from gc_private.meters where env=p_env and actor=p_actor for update;
 if not found then return false;end if;
 select * into r from gc_private.ai_reservations
 where request_id=p_request and actor=p_actor and env=p_env for update;
 if not found then return false;end if;
 if r.restored then return true;end if;
 -- Never credit a new allowance period or refund shared provider capacity.
 update gc_private.meters set
   free_used=free_used-case when r.is_free and day=r.day then r.included else 0 end,
   translations=translations-case when r.is_free and r.translation and day=r.day then 1 else 0 end,
   paid_used=paid_used-case when not r.is_free and month=date_trunc('month',r.day)::date then r.included else 0 end,
   spent=spent-r.extra
 where actor=p_actor and env=p_env;
 update gc_private.ai_reservations set restored=true where request_id=p_request;
 return true;
end $$;
revoke all on function public.gc_membership_v3(text,text,boolean,boolean,text,uuid),public.gc_restore_ai(text,text,uuid) from public,anon,authenticated;
grant execute on function public.gc_membership_v3(text,text,boolean,boolean,text,uuid),public.gc_restore_ai(text,text,uuid) to service_role;
revoke all on function public.gc_event(jsonb),public.gc_membership_v2(text,text,boolean,boolean,text) from public,anon,authenticated;
grant execute on function public.gc_event(jsonb),public.gc_membership_v2(text,text,boolean,boolean,text) to service_role;
commit;
