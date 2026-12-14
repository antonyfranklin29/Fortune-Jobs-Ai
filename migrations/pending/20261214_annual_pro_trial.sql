-- REVIEW ONLY. Apply only after release approval. Requires the existing search allowance migration.
-- pgcrypto is installed in Supabase's extensions schema; never expose the private schema via PostgREST.
begin;
create schema billing_private;
revoke all on schema billing_private from public, anon, authenticated;
create table billing_private.trial_key (
  singleton boolean primary key default true check (singleton),
  key bytea not null default extensions.gen_random_bytes(32)
);
insert into billing_private.trial_key default values;
create table billing_private.trial_claims (
  email_hash bytea primary key,
  user_id uuid unique references auth.users(id) on delete set null,
  started_at timestamptz not null default statement_timestamp(),
  ends_at timestamptz not null,
  converted_at timestamptz,
  check (ends_at = started_at + interval '360 hours')
);
alter table billing_private.trial_key enable row level security;
alter table billing_private.trial_claims enable row level security;
revoke all on all tables in schema billing_private from public, anon, authenticated;
alter table public.subscriptions add column billing_interval text check (billing_interval in ('month','year'));

-- A failed/incomplete checkout must not take away the trial. Only confirmed Stripe access
-- converts it, permanently, so a later cancellation/refund cannot revive the original trial.
create function billing_private.end_trial_on_paid_access() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('active','trialing') and new.stripe_subscription_id is not null then
    update billing_private.trial_claims set converted_at=statement_timestamp()
      where user_id=new.user_id and converted_at is null;
  end if;
  return new;
end $$;
revoke all on function billing_private.end_trial_on_paid_access() from public, anon, authenticated;
create trigger end_local_trial_on_paid_access after insert or update of status on public.subscriptions
  for each row execute function billing_private.end_trial_on_paid_access();

-- One server decision for AI, search allowance and the caller-bound browser read.
-- Stripe entitlement wins. A local no-card trial never masquerades as a Stripe subscription.
create function public.pro_access_for(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.subscriptions%rowtype;
  t billing_private.trial_claims%rowtype;
  u auth.users%rowtype;
  fingerprint bytea;
  paid boolean;
  used boolean;
  trial_active boolean;
begin
  select * into u from auth.users where id=p_user;
  if not found then return jsonb_build_object('plan','free','status',null,'trial_eligible',false); end if;
  select * into s from public.subscriptions where user_id=p_user;
  select extensions.hmac(pg_catalog.convert_to(lower(btrim(u.email)), 'UTF8'), k.key, 'sha256')
    into fingerprint from billing_private.trial_key k where singleton;
  select * into t from billing_private.trial_claims where user_id=p_user;
  used := exists(select 1 from billing_private.trial_claims where email_hash=fingerprint or user_id=p_user)
    or s.stripe_subscription_id is not null;
  paid := s.status in ('active','trialing') and (s.current_period_end is null or s.current_period_end > statement_timestamp());
  -- Buying Pro ends local trial access permanently, including after cancellation/refund.
  trial_active := t.ends_at > statement_timestamp() and t.converted_at is null;
  return jsonb_build_object(
    'plan',case when paid then 'pro' when trial_active then 'trial' else 'free' end,
    'source',case when paid then 'stripe' when trial_active then 'trial' else null end,
    'status',case when paid then s.status when trial_active then 'local_trial' else s.status end,
    'billing_interval',s.billing_interval,
    'current_period_end',case when paid then s.current_period_end when trial_active then t.ends_at else s.current_period_end end,
    'cancel_at_period_end',coalesce(s.cancel_at_period_end,false),
    'trial_ends_at',t.ends_at,'trial_used',coalesce(used,false),
    'trial_eligible',u.email_confirmed_at is not null and u.email is not null and not coalesce(used,false) and not coalesce(paid,false));
end $$;
revoke all on function public.pro_access_for(uuid) from public, anon, authenticated;
grant execute on function public.pro_access_for(uuid) to service_role;

create or replace function public.is_pro(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.pro_access_for(p_user)->>'plan' in ('pro','trial');
$$;
revoke all on function public.is_pro(uuid) from public, anon, authenticated;
grant execute on function public.is_pro(uuid) to service_role;

create function public.my_pro_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to see your plan.' using errcode='42501'; end if;
  return public.pro_access_for(auth.uid());
end $$;
revoke all on function public.my_pro_access() from public, anon;
grant execute on function public.my_pro_access() to authenticated;

create function public.start_pro_trial() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  u auth.users%rowtype;
  fingerprint bytea;
  stamp timestamptz := statement_timestamp();
  access jsonb;
begin
  if actor is null then raise exception 'Sign in to start your trial.' using errcode='42501'; end if;
  select * into u from auth.users where id=actor;
  if u.email_confirmed_at is null or u.email is null then
    raise exception 'Confirm your email address first.' using errcode='42501';
  end if;
  -- Locks and unique constraints protect double clicks, parallel tabs and recreated accounts.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,61214));
  access := public.pro_access_for(actor);
  if access->>'plan'='trial' then return access; end if;
  if not (access->>'trial_eligible')::boolean then
    raise exception 'A trial is not available for this email or account.' using errcode='42501';
  end if;
  select extensions.hmac(pg_catalog.convert_to(lower(btrim(u.email)), 'UTF8'), k.key, 'sha256')
    into fingerprint from billing_private.trial_key k where singleton;
  insert into billing_private.trial_claims(email_hash,user_id,started_at,ends_at)
    values(fingerprint,actor,stamp,stamp + interval '360 hours') on conflict do nothing;
  access := public.pro_access_for(actor);
  if access->>'plan' <> 'trial' then
    raise exception 'A trial has already been used for this email.' using errcode='42501';
  end if;
  return access;
end $$;
revoke all on function public.start_pro_trial() from public, anon;
grant execute on function public.start_pro_trial() to authenticated;

-- Preserve the deployed atomic receipt ledger; replace only its duplicated entitlement predicate.
do $patch$
declare definition text;
begin
  select pg_get_functiondef('public.search_allowance(uuid,text)'::regprocedure) into definition;
  if position('if exists (select 1 from public.subscriptions s where s.user_id = actor' in definition)=0 then
    raise exception 'Search allowance definition changed; review migration before applying.';
  end if;
  definition := replace(definition,
    $old$if exists (select 1 from public.subscriptions s where s.user_id = actor
      and s.status in ('active','trialing')
      and (s.current_period_end is null or s.current_period_end > now())) then$old$,
    'if public.is_pro(actor) then');
  if position('if public.is_pro(actor) then' in definition)=0 then raise exception 'Allowance patch did not match'; end if;
  execute definition;
end $patch$;
commit;
-- Release verification and rollback order are documented in docs/ops/annual-trial-2026-12-14.md.
