-- REVIEW ONLY. Requires the existing partner click + search-limit migrations.
-- Deploy the updated partner-click function AFTER this transaction is approved
-- and applied. Until then an old edge logger will fail closed for Jobg8 telemetry;
-- application navigation is independent and remains unchanged.
begin;

-- Keep the installed validation/bot/global-bucket implementation rather than
-- duplicating it. Its old visitor grants must not survive the rename.
alter function public.log_partner_click(text,text,text,text,text,text)
 rename to partner_click_write_internal;
revoke all on function public.partner_click_write_internal(text,text,text,text,text,text)
 from public,anon,authenticated,service_role;

create function public.log_partner_click(p_partner text,p_source text,p_method text,p_campaign text,p_job_key text,p_country_hint text default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_partner is distinct from 'whatjobs' then return false; end if;
 return public.partner_click_write_internal(p_partner,p_source,p_method,p_campaign,p_job_key,p_country_hint);
end $$;
revoke all on function public.log_partner_click(text,text,text,text,text,text)
 from public,anon,authenticated,service_role;
grant execute on function public.log_partner_click(text,text,text,text,text,text)
 to anon,authenticated,service_role;

create function public.log_jobg8_click(p_partner text,p_source text,p_method text,p_campaign text,p_job_key text,p_country_hint text default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_partner is distinct from 'jobg8' then return false; end if;
 return public.partner_click_write_internal('jobg8',p_source,p_method,p_campaign,p_job_key,p_country_hint);
end $$;
revoke all on function public.log_jobg8_click(text,text,text,text,text,text)
 from public,anon,authenticated,service_role;
grant execute on function public.log_jobg8_click(text,text,text,text,text,text)
 to service_role;
commit;
