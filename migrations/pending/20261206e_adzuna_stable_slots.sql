-- Temporary containment of recurrent upstream HTML/nginx 503 responses.
-- Keep the two observed reliable slots; remove minute00 rather than adding a
-- speculative replacement. 48 coverage calls/day + 4 IT-feed calls/day maximum.
-- Caps, budget1, command, secrets, source flags and existing rows are unchanged.
begin;
do $$
declare j record;
begin
  select jobid,schedule,active into strict j from cron.job
    where jobname='fortune-us-coverage-50-all-roles';
  if j.schedule='20,40 * * * *' then return; end if;
  if j.schedule not in ('*/20 * * * *','0,20,40 * * * *') then
    raise exception 'Unexpected coverage schedule';
  end if;
  if j.active is distinct from true then raise exception 'Coverage job is paused'; end if;
  perform cron.alter_job(job_id:=j.jobid,schedule:='20,40 * * * *');
end $$;
commit;

-- Restore a third slot only after provider review and a separately reviewed
-- recovery plan; do not automatically resume known failures to create traffic.
-- Original schedule: */20 * * * *. This mitigation does not repair Adzuna.
