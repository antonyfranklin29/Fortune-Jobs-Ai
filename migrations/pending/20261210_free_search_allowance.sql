-- Pending release: 10 lifetime Free searches/account; Pro has no account search cap.
-- No cron, provider-budget, catalogue visibility, billing or Stripe changes.
-- Existing accounts start with 10; do not backfill from incomplete/editable search_history.
begin;
create table public.search_allowance_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  used integer not null default 0 check (used between 0 and 10)
);
create table public.search_allowance_receipts (
  user_id uuid not null references public.search_allowance_accounts(user_id) on delete cascade,
  request_id uuid not null,
  query_hash text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);
alter table public.search_allowance_accounts enable row level security;
alter table public.search_allowance_receipts enable row level security;
revoke all on public.search_allowance_accounts, public.search_allowance_receipts from public, anon, authenticated;
-- No client write policy. Deleting search history or clearing storage cannot reset the balance.

create function public.search_allowance(p_request_id uuid default null, p_query_key text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  used_count integer := 0;
  old_hash text;
begin
  if actor is null then raise exception 'Sign in to check your search allowance.' using errcode = '42501'; end if;
  if (p_request_id is null) <> (p_query_key is null) or
     (p_query_key is not null and (length(p_query_key) < 1 or length(p_query_key) > 8192)) then
    raise exception 'Invalid search receipt.' using errcode = '22023';
  end if;
  -- Stripe's stored status is authoritative; no client-supplied plan/user ID/limit.
  -- Same active-period rule as billing.js and the existing billing Edge Function.
  if exists (select 1 from public.subscriptions s where s.user_id = actor
      and s.status in ('active','trialing')
      and (s.current_period_end is null or s.current_period_end > now())) then
    return jsonb_build_object('allowed',true,'plan','pro','remaining',null,'result_limit',100);
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text, 61210));
  select a.used into used_count from public.search_allowance_accounts a where a.user_id = actor;
  used_count := coalesce(used_count,0);
  if p_request_id is not null then
    select r.query_hash into old_hash from public.search_allowance_receipts r
      where r.user_id = actor and r.request_id = p_request_id;
    if old_hash is not null then
      if old_hash <> pg_catalog.md5(p_query_key) then
        raise exception 'Search receipt belongs to a different search.' using errcode = '22023';
      end if;
      return jsonb_build_object('allowed',true,'plan','free','used',used_count,'remaining',10-used_count,'result_limit',10);
    end if;
    if used_count >= 10 then
      return jsonb_build_object('allowed',false,'plan','free','used',10,'remaining',0,'result_limit',10);
    end if;
    insert into public.search_allowance_accounts(user_id,used) values(actor,1)
      on conflict(user_id) do update set used = public.search_allowance_accounts.used + 1
      returning used into used_count;
    insert into public.search_allowance_receipts(user_id,request_id,query_hash)
      values(actor,p_request_id,pg_catalog.md5(p_query_key));
  end if;
  return jsonb_build_object('allowed',used_count < 10 or p_request_id is not null,
    'plan','free','used',used_count,'remaining',10-used_count,'result_limit',10);
end $$;
revoke all on function public.search_allowance(uuid,text) from public, anon;
grant execute on function public.search_allowance(uuid,text) to authenticated;
commit;

-- Read-only verification: RLS true, anon execute false, authenticated execute true.
select relname, relrowsecurity from pg_catalog.pg_class
  where oid in ('public.search_allowance_accounts'::regclass,'public.search_allowance_receipts'::regclass);
select has_function_privilege('anon','public.search_allowance(uuid,text)','execute') as anon_execute,
  has_function_privilege('authenticated','public.search_allowance(uuid,text)','execute') as authenticated_execute;
-- Rollback (website first): drop function public.search_allowance(uuid,text);
-- drop table public.search_allowance_receipts, public.search_allowance_accounts;
-- Dropping the ledger erases usage; retain it when rolling back only the UI.
