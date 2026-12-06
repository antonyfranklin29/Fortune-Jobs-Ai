-- The shifted first request also failed with source_503. Timing alone is not
-- a sufficient explanation: end the trial, preserving the command and budget.
begin;
do $$
declare j record;
begin
  select jobid,schedule into strict j from cron.job
    where jobname='fortune-us-coverage-50-all-roles';
  if j.schedule='*/20 * * * *' then return; end if;
  if j.schedule<>'5,20,40 * * * *' then raise exception 'Unexpected schedule'; end if;
  if extract(minute from clock_timestamp() at time zone 'UTC')<6 then
    raise exception 'Restore during UTC minutes 06-59';
  end if;
  perform cron.alter_job(job_id:=j.jobid,schedule:='*/20 * * * *');
end $$;
commit;
