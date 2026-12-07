-- REVIEW ONLY: Franklin requested more Machine Learning Engineer jobs Dec 7.
-- Reuse up to 12 of the existing 48 coverage slots/day; no new calls or job.
-- Role priority expires at the end of the approved SEO week (Dec 13, 7 PM ET).
-- The worker's request caps, per-cell cooldown, shortage predicate, IT-first
-- preference and DC-last ordering are preserved. No worker deployment required.
begin;
do $$
declare
  j record;
  needle text := '(c.state = ''DC''), r.last_attempt_at nulls first';
  priority text := $priority$/* fja_ml_priority_20261207_start */
             case when now() < timestamptz '2026-12-14 00:00:00+00'
                    and extract(minute from now() at time zone 'UTC') = 20
                    and mod(extract(hour from now() at time zone 'UTC')::integer, 2) = 0
                  then not (c.role_id = 'machine-learning-engineer'
                    and c.state in ('CA','NY','VA','IL','MA','TX','WA','GA','PA','NJ','NC','CO'))
                  else false end
             /* fja_ml_priority_20261207_end */, $priority$;
begin
  select jobid,schedule,active,command into strict j from cron.job
    where jobname='fortune-us-coverage-50-all-roles';
  if j.schedule <> '20,40 * * * *' then raise exception 'Unexpected coverage schedule'; end if;
  if j.active is distinct from true then raise exception 'Coverage job is paused'; end if;
  if position('/* fja_ml_priority_20261207_start */' in j.command) > 0 then return; end if;
  if now() >= timestamptz '2026-12-14 00:00:00+00' then raise exception 'ML priority window expired'; end if;
  if (length(j.command)-length(replace(j.command,needle,'')))/length(needle) <> 1 then
    raise exception 'Unexpected scheduler order: review before changing';
  end if;
  perform cron.alter_job(job_id:=j.jobid, command:=replace(j.command,needle,
    '(c.state = ''DC''), ' || priority || 'r.last_attempt_at nulls first'));
end $$;
commit;

-- Check names/schedules/marker only. Never print full cron commands or secrets.
select jobname,schedule,active,
       position('/* fja_ml_priority_20261207_start */' in command)>0 as ml_priority_installed
from cron.job where jobname='fortune-us-coverage-50-all-roles';
