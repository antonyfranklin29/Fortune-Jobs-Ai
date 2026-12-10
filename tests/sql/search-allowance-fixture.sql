-- Isolated fixture only. Refuse every database name except this disposable CI database.
do $$ begin
  if current_database() <> 'search_allowance_test' then raise exception 'Disposable test database required'; end if;
end $$;
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated,anon;
create table public.subscriptions (
  user_id uuid primary key references auth.users(id),
  status text, current_period_end timestamptz
);
-- History is independently clearable; it is not an allowance ledger.
create table public.search_history(user_id uuid,query text);
grant select,delete on public.search_history to authenticated;
alter table public.search_history enable row level security;
create policy history_own on public.search_history to authenticated using (user_id=auth.uid());
