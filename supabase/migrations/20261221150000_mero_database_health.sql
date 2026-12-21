create function public.mero_database_health()
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$
  select pg_catalog.statement_timestamp()
$$;

revoke all on function public.mero_database_health() from public, anon, authenticated;
grant execute on function public.mero_database_health() to anon;
