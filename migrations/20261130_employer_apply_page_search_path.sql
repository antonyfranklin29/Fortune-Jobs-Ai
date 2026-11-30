-- Health check 2026-11-30: Supabase advisor flagged employer_apply_page with a mutable
-- search_path. Pin it like the other functions. APPLIED TO PRODUCTION 2026-11-30.
alter function public.employer_apply_page(uuid) set search_path = public, pg_temp;
