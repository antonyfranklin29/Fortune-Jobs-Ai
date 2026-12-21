-- Read-only cohort report. Landing dates are in Eastern time.
with pilot as (
  select id, source, created_at, (created_at at time zone 'America/New_York')::date as landing_date_et
  from public.seo_funnel_sessions
  where landing_path = '/jobs/software-engineer/california/'
    and campaign = 'ca_software_jobs'
    and medium = 'social'
    and source in ('facebook', 'linkedin')
), searches as (
  select p.id, count(*) as search_launches
  from pilot p
  join public.seo_funnel_searches q on q.session_id = p.id
    and q.created_at >= p.created_at and q.created_at < p.created_at + interval '7 days'
  group by p.id
), signup_counts as (
  select p.id, count(*) as signups,
    count(*) filter (where u.email_confirmed_at is not null) as confirmed_signups,
    count(*) filter (where exists (
      select 1 from public.saved_jobs j
      where j.user_id = a.user_id and j.created_at >= u.created_at
        and j.created_at < p.created_at + interval '7 days'
    )) as new_signups_with_saved_job
  from pilot p
  join public.seo_signup_attribution a on a.session_id = p.id
  join auth.users u on u.id = a.user_id
    and u.created_at < p.created_at + interval '7 days'
  group by p.id
)
select p.landing_date_et, p.source, count(*) as landing_sessions,
  count(q.id) as sessions_with_search, coalesce(sum(q.search_launches), 0) as search_launches,
  coalesce(sum(a.signups), 0) as signups,
  coalesce(sum(a.confirmed_signups), 0) as confirmed_signups,
  coalesce(sum(a.new_signups_with_saved_job), 0) as new_signups_with_saved_job
from pilot p
left join searches q on q.id = p.id
left join signup_counts a on a.id = p.id
group by p.landing_date_et, p.source
order by p.landing_date_et, p.source;
