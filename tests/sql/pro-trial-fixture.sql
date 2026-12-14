-- Run AFTER the existing allowance tests, only in their disposable database.
do $$ begin if current_database()<>'search_allowance_test' then raise exception 'Disposable DB required'; end if; end $$;
create role service_role;
create schema extensions;
create extension pgcrypto with schema extensions;
alter table auth.users add column email text;
alter table auth.users add column email_confirmed_at timestamptz;
alter table public.subscriptions add column stripe_subscription_id text;
alter table public.subscriptions add column cancel_at_period_end boolean default false;
create table public.account_emails(kind text not null constraint account_emails_kind_check check (kind in ('welcome','pro_started','review_post')));
