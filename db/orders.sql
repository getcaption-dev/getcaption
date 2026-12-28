-- Run after quota.sql. No email, card information or marketing consent is stored.
begin;
create table if not exists gc_private.orders(
  order_key text primary key, actor text not null, refunded boolean not null,
  created_at timestamptz not null default now()
);
alter table gc_private.orders enable row level security;
revoke all on gc_private.orders from public,anon,authenticated;
create index if not exists gc_orders_actor on gc_private.orders(actor) where not refunded;
create or replace function public.gc_record_order(p_order text,p_actor text,p_refund boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_order is null or p_order !~ '^(test|live):[0-9]+:[0-9]+$' or p_actor is null or p_actor !~ '^[a-f0-9]{64}$' or p_refund is null then
   raise exception 'invalid order';
 end if;
 insert into gc_private.orders as current_order(order_key,actor,refunded)
 values(p_order,p_actor,p_refund)
 on conflict(order_key) do update set refunded=current_order.refunded or excluded.refunded where current_order.actor=excluded.actor;
 if not found then raise exception 'order ownership mismatch'; end if;
 return true;
end $$;
create or replace function public.gc_access(p_actor text,p_env text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from gc_private.orders where actor=p_actor and not refunded and split_part(order_key,':',1)=p_env);
$$;
revoke all on function public.gc_record_order(text,text,boolean),public.gc_access(text,text) from public,anon,authenticated;
grant execute on function public.gc_record_order(text,text,boolean),public.gc_access(text,text) to service_role;
commit;
