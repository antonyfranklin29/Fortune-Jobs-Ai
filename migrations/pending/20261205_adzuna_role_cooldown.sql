-- REVIEW ONLY. Deploy the matching job-ingest worker before applying.
-- No new job, provider call, secret, or budget increase. Preserve current order.
begin;
create or replace function public.ingest_adzuna_cooling_roles()
returns table(role_id text, until_at timestamptz)
language sql stable security invoker set search_path = public, pg_temp as $$
  with successes as (
    select canonical_role, max(last_success_at) as succeeded
    from public.ingest_cells where source = 'adzuna' and last_success_at <= now()
    group by canonical_role
  )
  select c.canonical_role, max(c.last_failure_at) + interval '6 hours'
  from public.ingest_cells c left join successes s using (canonical_role)
  where c.source = 'adzuna' and c.last_error ~ '^source_(5[0-9][0-9]|0)$'
    and c.last_failure_at > now() - interval '24 hours'
    and c.last_failure_at <= now()
    and c.last_failure_at > coalesce(s.succeeded, '-infinity'::timestamptz)
  group by c.canonical_role
  having count(distinct c.state_code) >= 3
    and max(c.last_failure_at) + interval '6 hours' > now();
$$;
revoke all on function public.ingest_adzuna_cooling_roles() from public, anon, authenticated;
grant execute on function public.ingest_adzuna_cooling_roles() to service_role;

-- Patch only the known due-cell predicate; fail closed on an unexpected job.
-- Cron must skip the role too, so other due roles continue while it cools.
do $$
declare j record; needle text := 'where c.fresh_distinct < 50';
begin
  select jobid, command into strict j from cron.job
    where jobname = 'fortune-us-coverage-50-all-roles';
  if position('ingest_adzuna_cooling_roles()' in j.command) > 0 then return; end if;
  if (length(j.command) - length(replace(j.command, needle, ''))) / length(needle) <> 1 then
    raise exception 'Unexpected scheduler predicate: review before changing';
  end if;
  perform cron.alter_job(job_id := j.jobid, command := replace(j.command, needle,
    needle || ' and not exists (select 1 from public.ingest_adzuna_cooling_roles() cooling where cooling.role_id = c.role_id)'));
end $$;
commit;

-- Rollback: restore the command saved privately before applying; restore the
-- prior worker. Then DROP FUNCTION public.ingest_adzuna_cooling_roles();
-- Never print cron commands: installations may contain credentials.
