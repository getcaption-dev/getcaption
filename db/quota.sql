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

drop function if exists public.gc_quota(text,boolean);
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
