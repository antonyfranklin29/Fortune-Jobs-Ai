-- REVIEW ONLY: remove only the bounded ML priority expression. No request runs.
begin;
do $$
declare j record; patched text;
begin
  select jobid,command into strict j from cron.job where jobname='fortune-us-coverage-50-all-roles';
  if position('/* fja_ml_priority_20261207_start */' in j.command)=0 then return; end if;
  if (length(j.command)-length(replace(j.command,'/* fja_ml_priority_20261207_start */','')))
     /length('/* fja_ml_priority_20261207_start */') <> 1 then raise exception 'Ambiguous ML priority markers'; end if;
  patched:=regexp_replace(j.command,
    '(?s)/\* fja_ml_priority_20261207_start \*/.*?/\* fja_ml_priority_20261207_end \*/, ', '');
  if patched=j.command then raise exception 'Could not remove ML priority expression'; end if;
  perform cron.alter_job(job_id:=j.jobid,command:=patched);
end $$;
commit;
