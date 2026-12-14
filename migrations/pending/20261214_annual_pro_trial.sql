-- REVIEW ONLY, unapplied. Card-required Stripe trial; no browser RPC can grant Pro.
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
  reservation_id uuid not null default gen_random_uuid(),
  reserved_until timestamptz not null,
  billing_interval text not null check (billing_interval in ('monthly','yearly')),
  used_at timestamptz
);
alter table billing_private.trial_key enable row level security;
alter table billing_private.trial_claims enable row level security;
revoke all on all tables in schema billing_private from public, anon, authenticated;
alter table public.subscriptions add column billing_interval text check (billing_interval in ('month','year'));
alter table public.subscriptions add column trial_end timestamptz;
-- Extend, rather than replace, the existing transactional email kind allowlist.
do $email$
declare existing text;
begin
  select pg_get_expr(conbin,conrelid) into existing from pg_constraint
    where conrelid='public.account_emails'::regclass and conname='account_emails_kind_check';
  if existing is null then raise exception 'Expected account email constraint missing; review migration'; end if;
  alter table public.account_emails drop constraint account_emails_kind_check;
  execute format('alter table public.account_emails add constraint account_emails_kind_check check ((%s) or kind = %L)',existing,'pro_trial_started');
end $email$;

create function billing_private.record_trial_use() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('active','trialing') and new.stripe_subscription_id is not null then
    update billing_private.trial_claims set used_at=coalesce(used_at,statement_timestamp()) where user_id=new.user_id;
  end if;
  return new;
end $$;
revoke all on function billing_private.record_trial_use() from public, anon, authenticated;
create trigger record_stripe_trial_use after insert or update of status on public.subscriptions
  for each row execute function billing_private.record_trial_use();

create function public.pro_access_for(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.subscriptions%rowtype;
  u auth.users%rowtype;
  fingerprint bytea;
  deadline timestamptz;
  entitled boolean;
  used boolean;
begin
  select * into u from auth.users where id=p_user;
  if not found then return jsonb_build_object('plan','free','status',null,'trial_eligible',false); end if;
  select * into s from public.subscriptions where user_id=p_user;
  select extensions.hmac(pg_catalog.convert_to(lower(btrim(u.email)), 'UTF8'), k.key, 'sha256')
    into fingerprint from billing_private.trial_key k where singleton;
  used := exists(select 1 from billing_private.trial_claims where (email_hash=fingerprint or user_id=p_user) and used_at is not null)
    or s.stripe_subscription_id is not null;
  deadline := case when s.status='trialing' then s.trial_end else s.current_period_end end;
  entitled := (s.status='active' and (deadline is null or deadline>statement_timestamp()))
    or (s.status='trialing' and deadline>statement_timestamp());
  return jsonb_build_object(
    'plan',case when entitled and s.status='trialing' then 'trial' when entitled then 'pro' else 'free' end,
    'source',case when entitled then 'stripe' else null end,'status',s.status,
    'billing_interval',s.billing_interval,'current_period_end',deadline,
    'trial_ends_at',s.trial_end,'cancel_at_period_end',coalesce(s.cancel_at_period_end,false),
    'trial_used',coalesce(used,false),
    'trial_eligible',u.email_confirmed_at is not null and u.email is not null and not coalesce(used,false) and not coalesce(entitled,false));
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

-- A reservation grants no access. Concurrent retries reuse one Stripe idempotency token.
-- The Checkout session expires before the reservation, so unused reservations can safely retry.
create function public.reserve_pro_trial(p_user uuid,p_interval text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u auth.users%rowtype;
  fingerprint bytea;
  claim billing_private.trial_claims%rowtype;
  access jsonb;
begin
  if p_interval not in ('monthly','yearly') or p_interval is null then raise exception 'Invalid billing interval'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,61214));
  access := public.pro_access_for(p_user);
  if not coalesce((access->>'trial_eligible')::boolean,false) then
    raise exception 'A trial is not available for this email or account.' using errcode='42501';
  end if;
  select * into u from auth.users where id=p_user;
  select extensions.hmac(pg_catalog.convert_to(lower(btrim(u.email)), 'UTF8'), k.key, 'sha256')
    into fingerprint from billing_private.trial_key k where singleton;
  insert into billing_private.trial_claims(email_hash,user_id,reserved_until,billing_interval)
    values(fingerprint,p_user,statement_timestamp()+interval '46 minutes',p_interval) on conflict do nothing;
  select * into claim from billing_private.trial_claims where email_hash=fingerprint for update;
  if claim.email_hash is null or claim.used_at is not null then raise exception 'Trial unavailable.' using errcode='42501'; end if;
  if claim.reserved_until <= statement_timestamp() then
    update billing_private.trial_claims set user_id=p_user,reservation_id=gen_random_uuid(),
      reserved_until=statement_timestamp()+interval '46 minutes',billing_interval=p_interval
      where email_hash=fingerprint returning * into claim;
  end if;
  if claim.user_id is distinct from p_user or claim.billing_interval<>p_interval then
    raise exception 'A trial checkout is already open. Complete it or wait until it expires before changing plans.' using errcode='42501';
  end if;
  return jsonb_build_object('reservation_id',claim.reservation_id,'expires_at',floor(extract(epoch from claim.reserved_until))-60);
end $$;
revoke all on function public.reserve_pro_trial(uuid,text) from public, anon, authenticated;
grant execute on function public.reserve_pro_trial(uuid,text) to service_role;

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
