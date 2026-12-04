-- Two public database functions tightened after the security audit (2026-11-30). Both are live; a
-- read-only check found no misuse (no apply-by-email posts, no partner_clicks rows yet).
--
-- 1. log_partner_click: anyone with the public site key could call it directly and write
--    partner='jobg8' rows, skipping the partner-click function's visitor admission. Jobg8 clicks
--    are now accepted only from the server (service role). Website visitors still log WhatJobs
--    clicks directly, as designed.
-- 2. employer_apply_info: the public apply-by-email page showed the employer's working copy of a
--    post, so an edit appeared publicly before review, and a rejected edit stayed public. Visitors
--    now see the reviewed version that was published to the catalogue, matched by post id, and
--    only while that listing is open and not expired. Members and reviewers still see the working
--    copy (preview).
-- Rollback is at the bottom.

create or replace function public.log_partner_click(p_partner text,p_source text,p_method text,p_campaign text,p_job_key text,p_country_hint text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer; bucket timestamptz := date_trunc('minute', now());
  caller text := coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role', nullif(current_setting('request.jwt.claim.role',true),''));
begin
  if coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'user-agent','')
      ~* '(headless|curl|python-requests|wget|spider|crawler|googlebot|bingbot|playwright|puppeteer|node-fetch)' then return false; end if;
  -- Jobg8 clicks come only through the partner-click function (service role), after admission.
  if p_partner = 'jobg8' and caller in ('anon','authenticated') then return false; end if;
  if p_partner is null or p_partner not in ('whatjobs','jobg8')
    or p_source is null or p_source !~ '^[a-z0-9_-]{1,40}$'
    or p_method is null or p_method not in ('search','live','match','jobpage','alert')
    or p_campaign is null or p_campaign !~ '^[a-z0-9_-]{0,40}$'
    or p_job_key is null or p_job_key !~ '^[a-f0-9]{64}$'
    or (p_country_hint is not null and p_country_hint !~ '^[a-z]{2}$') then return false; end if;
  insert into public.partner_click_buckets values(bucket, 1)
    on conflict(minute) do update set hits=partner_click_buckets.hits+1 where partner_click_buckets.hits<300
    returning hits into n;
  if n is null then return false; end if;
  delete from public.partner_click_buckets where minute < bucket - interval '10 minutes';
  insert into public.partner_clicks(partner,source,method,campaign,job_key,country_hint)
    values(p_partner,p_source,p_method,p_campaign,p_job_key,p_country_hint);
  return true;
end $$;

create or replace function public.employer_apply_info(p_job uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with post as (
    select p.*, o.name as org_name, o.status as org_status,
      exists (select 1 from employer_operators op where op.user_id = auth.uid())
        or exists (select 1 from employer_org_members m where m.org_id = p.org_id and m.user_id = auth.uid() and m.status = 'active') as insider
    from employer_posts p join employer_orgs o on o.id = p.org_id
    where p.id = p_job and p.apply_email is not null
  ), listing as (
    select j.* from pre_scraped_jobs j, post
    where j.employer_post_id = post.id and j.closed_at is null and (j.expires_at is null or j.expires_at > now())
    order by j.id desc limit 1
  )
  select case
    when post.insider then jsonb_build_object('job_title', post.job_title, 'company', post.org_name,
      'location', post.city || ', ' || post.state_code, 'work_mode', post.work_mode, 'employment_type', post.employment_type,
      'description', left(post.description, 6000), 'apply_email', post.apply_email, 'closing_date', post.closing_date,
      'live', exists (select 1 from listing))
    when post.org_status not in ('rejected','suspended') and exists (select 1 from listing) then
      (select jsonb_build_object('job_title', l.job_title, 'company', post.org_name, 'location', l.location,
        'work_mode', post.work_mode, 'employment_type', l.employment_type, 'description', left(l.job_description, 6000),
        'apply_email', post.apply_email, 'closing_date', post.closing_date, 'live', true) from listing l)
  end
  from post
$$;
revoke all on function public.employer_apply_info(uuid) from public;
grant execute on function public.employer_apply_info(uuid) to anon, authenticated;

-- Rollback: re-run log_partner_click from migrations/20261122_partner_search_limits.sql and
-- employer_apply_info from migrations/pending/20261109b_employer_apply_by_email.sql.
