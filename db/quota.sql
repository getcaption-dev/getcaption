begin;
create schema if not exists gc_private;
revoke all on schema gc_private from public, anon, authenticated;
create table if not exists gc_private.usage_day (
  day date not null,
  actor text not null,
  calls int not null check(calls >= 0),
  last_call timestamptz,
  primary key(day,actor)
);
alter table gc_private.usage_day enable row level security;
revoke all on gc_private.usage_day from public,anon,authenticated;

-- Serialize on the global day row first, then the individual row.
create or replace function public.gc_quota(p_actor text, p_reserve boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (statement_timestamp() at time zone 'Asia/Seoul')::date;
  total int := 0;
  used int := 0;
  recent timestamptz;
  status text := 'ok';
begin
  if p_actor is null or p_actor !~ '^[a-f0-9]{64}$' or p_reserve is null then
    raise exception 'invalid quota arguments';
  end if;
  if p_reserve then
    insert into gc_private.usage_day values(today,'global',0,null) on conflict do nothing;
    select calls into total from gc_private.usage_day where day=today and actor='global' for update;
  else
    select calls into total from gc_private.usage_day where day=today and actor='global';
  end if;
  select calls,last_call into used,recent from gc_private.usage_day where day=today and actor=p_actor;
  used := coalesce(used,0);
  if used >= 5 then status := 'daily';
  elsif total >= 100 then status := 'global';
  elsif p_reserve and recent > clock_timestamp() - interval '5 seconds' then status := 'wait';
  elsif p_reserve then
    update gc_private.usage_day set calls=calls+1 where day=today and actor='global';
    used := used+1;
    insert into gc_private.usage_day values(today,p_actor,used,clock_timestamp())
    on conflict(day,actor) do update set calls=excluded.calls,last_call=excluded.last_call;
    delete from gc_private.usage_day where day < today - 7;
  end if;
  return jsonb_build_object('status',status,'remaining',5-used);
end;
$$;
revoke all on function public.gc_quota(text,boolean) from public,anon,authenticated;
grant execute on function public.gc_quota(text,boolean) to service_role;

-- Retire public access to the former unauthenticated tracking tables, retaining rows.
do $$
declare t text;
begin
  foreach t in array array['caption_usage','anonymous_usage'] loop
    if to_regclass('public.'||t) is not null then
      execute format('alter table public.%I enable row level security',t);
      execute format('revoke all on public.%I from public,anon,authenticated',t);
    end if;
  end loop;
end $$;
commit;
