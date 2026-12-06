-- ONE-SLOT QUERY VALIDATION, expires 2026-12-06 08:41 UTC. Never reapply later.
-- Substitute the next already-budgeted request, not an additional request.
-- The scheduled command restores itself before dispatching and retains all
-- worker authentication, role cooldown, shared allowances and budget 1.
begin;
do $setup$
declare j record; at timestamptz:=clock_timestamp(); replacement text;
begin
  if at >= timestamptz '2026-12-06 08:39:00+00' then
    raise exception 'Diagnostic preparation window has closed';
  end if;
  select jobid,schedule,active,command into strict j from cron.job
    where jobname='fortune-us-coverage-50-all-roles';
  if j.schedule is distinct from '*/20 * * * *' or j.active is distinct from true
    or substring(j.command from 'budget[^0-9]*([0-9]+)') is distinct from '1'
    or position('ingest_adzuna_cooling_roles()' in j.command)=0
    or position('$slot$' in j.command)>0 then
    raise exception 'Unexpected scheduler; do not replace it';
  end if;
  replacement:=format($template$
    do $slot$
    begin
      perform cron.alter_job(job_id:=%s,command:=%L);
      if clock_timestamp() >= timestamptz '2026-12-06 08:39:00+00'
        and clock_timestamp() < timestamptz '2026-12-06 08:41:00+00' then
        perform net.http_post(
          url:='https://hqgakkcxcyspqhnlnscv.supabase.co/functions/v1/job-ingest',
          headers:=jsonb_build_object('content-type','application/json','x-ingest-secret',
            (select decrypted_secret from vault.decrypted_secrets where name='ingest_secret' order by updated_at desc limit 1)),
          body:=jsonb_build_object('mode','cells','roles',jsonb_build_array('technical-program-manager'),
            'regions',jsonb_build_array('NY'),'force',true,'budget',1),timeout_milliseconds:=300000);
      else
        execute %L;
      end if;
    end $slot$;
  $template$,j.jobid,j.command,j.command);
  perform cron.alter_job(job_id:=j.jobid,command:=replacement);
end $setup$;
commit;
