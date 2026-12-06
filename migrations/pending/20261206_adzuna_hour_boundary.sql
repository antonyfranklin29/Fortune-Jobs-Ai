-- Move only the failing hour-boundary slot; keep 3 calls/hour and budget 1.
-- Run during UTC minutes 06-59 so minute 05 cannot duplicate this hour's
-- already-spent minute 00 request. Never run a provider probe after applying.
begin;
do $$
declare j record; applied_at timestamptz := clock_timestamp();
begin
  select jobid, schedule, active into strict j from cron.job
    where jobname = 'fortune-us-coverage-50-all-roles' for update;
  if j.schedule = '5,20,40 * * * *' then return; end if;
  if j.schedule not in ('*/20 * * * *', '0,20,40 * * * *') then
    raise exception 'Unexpected coverage schedule; inspect before changing';
  end if;
  if not j.active then
    raise exception 'Coverage job is paused; do not activate it implicitly';
  end if;
  if extract(minute from applied_at at time zone 'UTC') < 6 then
    raise exception 'Apply during UTC minutes 06-59 to avoid an additional call';
  end if;
  perform cron.alter_job(job_id := j.jobid, schedule := '5,20,40 * * * *');
end $$;
commit;

-- Verify jobname, schedule and active only; never print the command/headers.
-- Rollback, during UTC minutes 06-59:
-- select cron.alter_job(job_id := (select jobid from cron.job
--   where jobname = 'fortune-us-coverage-50-all-roles'), schedule := '*/20 * * * *');
-- Restoring the old schedule does not restore provider availability.
