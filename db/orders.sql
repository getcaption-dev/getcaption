begin;
create schema if not exists gc_private;
revoke all on schema gc_private from public,anon,authenticated;
create table if not exists gc_private.purchases(
 env text, order_id text, actor text not null, sku text not null, refunded boolean not null,
 primary key(env,order_id)
);
create table if not exists gc_private.memberships(
 env text, sub_id text, order_id text not null, sku text not null, state text not null, until_at timestamptz,
 changed timestamptz not null, primary key(env,sub_id)
);
create table if not exists gc_private.reversals(env text,sub_id text,at_time timestamptz not null,primary key(env,sub_id));
create table if not exists gc_private.meters(
 env text,actor text,day date,month date, free_used int not null default 0,paid_used int not null default 0,
 spent int not null default 0, recent timestamptz, primary key(env,actor)
);
do $$ declare t text;begin
 foreach t in array array['purchases','memberships','reversals','meters'] loop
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
 if p->>'kind'='refund_invoice' then
  insert into gc_private.reversals as r values(e,sub,(p->>'changed')::timestamptz)
  on conflict(env,sub_id) do update set at_time=greatest(excluded.at_time,r.at_time);
  return true;
 end if;
 if s not in ('pro_month','pro_year','business_month','business_year','credits') or s is null then raise exception 'sku'; end if;
 if p->>'kind'='order' then
   if a is null or a !~ '^[a-f0-9]{64}$' then raise exception 'actor'; end if;
   insert into gc_private.purchases as old values(e,o,a,s,(p->>'refund')::boolean)
    on conflict(env,order_id) do update set refunded=old.refunded or excluded.refunded where old.actor=excluded.actor and old.sku=excluded.sku;
   if not found then raise exception 'ownership';end if;
 elsif p->>'kind'='subscription' and s<>'credits' then
   insert into gc_private.memberships as prior values(e,sub,o,s,p->>'state',(p->>'until')::timestamptz,(p->>'changed')::timestamptz)
   on conflict(env,sub_id) do update set sku=excluded.sku,state=excluded.state,until_at=excluded.until_at,changed=excluded.changed
   where prior.order_id=excluded.order_id and prior.changed<excluded.changed;
 else raise exception 'event'; end if;
 return true;
end $$;

create or replace function public.gc_membership(p_actor text,p_env text,p_reserve boolean,p_premium boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 today date:=(statement_timestamp() at time zone 'Asia/Seoul')::date;
 m date:=date_trunc('month',today)::date;
 u gc_private.meters%rowtype;
 tier text:='free'; subscription text; total int; allowance int; available int;
 extra int; status text:='ok'; valid_until timestamptz; state text;
begin
 if p_actor is null or p_actor !~ '^[a-f0-9]{64}$' or p_env is null or p_env not in ('live','test') or p_reserve is null then raise exception 'bad input'; end if;
 if p_reserve then
   insert into gc_private.usage_day values(today,'global:'||p_env,0,null) on conflict do nothing;
   select calls into total from gc_private.usage_day where day=today and actor='global:'||p_env for update;
   insert into gc_private.meters(env,actor) values(p_env,p_actor) on conflict do nothing;
 end if;
 select * into u from gc_private.meters where env=p_env and actor=p_actor;
 if u.day is distinct from today then u.free_used:=0;end if;
 if u.month is distinct from m then u.paid_used:=0;end if;
 select split_part(s.sku,'_',1),s.sub_id,s.until_at,s.state into tier,subscription,valid_until,state
 from gc_private.memberships s join gc_private.purchases p using(env,order_id)
 left join gc_private.reversals r using(env,sub_id)
 where s.env=p_env and p.actor=p_actor and not p.refunded and p.sku<>'credits'
 and s.state in ('active','cancelled') and s.until_at>now()
 and (r.at_time is null or r.at_time < s.until_at - (case when s.sku like '%year' then interval '1 year' else interval '1 month' end))
 order by (s.sku like 'business%') desc,s.until_at desc limit 1;
 tier:=coalesce(tier,'free');
 if subscription is null then
   select s.sub_id,s.state into subscription,state from gc_private.memberships s join gc_private.purchases p using(env,order_id)
   where s.env=p_env and p.actor=p_actor and s.state not in ('expired','cancelled') order by s.changed desc limit 1;
 end if;
 select greatest(0,count(*)*100-coalesce(u.spent,0)) into extra from gc_private.purchases
 where env=p_env and actor=p_actor and sku='credits' and not refunded;
 allowance:=case tier when 'business' then 1500 when 'pro' then 300 else 3 end;
 available:=greatest(0,allowance-(case when tier='free' then u.free_used else u.paid_used end));
 if p_reserve then
   if p_premium and tier='free' then status:='upgrade';
   elsif total>=100 then status:='global';
   elsif available+extra=0 then status:=case when tier='free' then 'daily' else 'monthly' end;
   elsif u.recent>clock_timestamp()-interval '5 seconds' then status:='wait';
   else
    if available=0 then extra:=extra-1;u.spent:=u.spent+1;
    else
      available:=available-1;
      if tier='free' then u.free_used:=u.free_used+1;else u.paid_used:=u.paid_used+1;end if;
    end if;
    update gc_private.usage_day set calls=calls+1 where day=today and actor='global:'||p_env;
    update gc_private.meters set day=today,month=m,free_used=u.free_used,paid_used=u.paid_used,spent=u.spent,recent=clock_timestamp()
     where env=p_env and actor=p_actor;
    delete from gc_private.usage_day where day<today-7;
   end if;
 end if;
 return jsonb_build_object('plan',tier,'status',status,'remaining',available,'credits',extra,'subscription',subscription,'until',valid_until,'state',state);
end $$;
revoke all on function public.gc_event(jsonb),public.gc_membership(text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.gc_event(jsonb),public.gc_membership(text,text,boolean,boolean) to service_role;
commit;
