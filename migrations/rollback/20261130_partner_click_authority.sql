-- REVIEW ONLY. First restore the prior edge logger, then approve this rollback.
-- This restores the original shared RPC, including its former visitor authority.
begin;
drop function public.log_jobg8_click(text,text,text,text,text,text);
drop function public.log_partner_click(text,text,text,text,text,text);
alter function public.partner_click_write_internal(text,text,text,text,text,text)
 rename to log_partner_click;
grant execute on function public.log_partner_click(text,text,text,text,text,text)
 to anon,authenticated,service_role;
commit;
