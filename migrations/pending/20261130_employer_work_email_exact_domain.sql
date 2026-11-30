-- Work-email verification: exact company domain only (security audit, 2026-11-30).
--
-- 20261108 meant "jane@acme.com registers acme.com and is verified at once". In practice it also
-- verified a mailbox at any SUBDOMAIN of the requested domain, so:
--   * grad@alumni.example.edu could claim example.edu and lock the real university out;
--   * me@my-small-co.co.uk could claim the whole public suffix co.uk and auto-publish jobs whose
--     Apply link points at any *.co.uk site;
--   * regional free-mail and ISP domains missing from the 27-entry list (yahoo.co.uk, comcast.net,
--     ...) could be claimed by any subscriber.
-- Now:
--   * instant verification needs a mailbox at exactly the requested domain;
--   * a subdomain mailbox may still register the parent domain, but it stays "pending" until DNS
--     proof, as before 20261108 (no claim, no auto-approval);
--   * the domain must look like a registrable domain (has a dot; not a bare public suffix such as
--     co.uk, com.au or ac.uk);
--   * the free-mail list also covers common regional variants and ISP mailboxes.
-- Existing organisations are not changed (live check 2026-11-30: only fortunejobsai.com and
-- synergyassure.com, both exact-domain). Rollback is at the bottom.

create or replace function public.employer_free_email_domain(p_domain text)
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select lower(p_domain) ~ '^(.+\.)?(gmail|googlemail|yahoo|ymail|rocketmail|outlook|hotmail|live|msn|aol|gmx|yandex)\.(com?\.)?[a-z]{2,3}$'
  or exists (
    select 1
    from unnest(array[
      'gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'rocketmail.com',
      'outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'aol.com',
      'icloud.com', 'me.com', 'mac.com', 'protonmail.com', 'proton.me', 'pm.me',
      'gmx.com', 'gmx.net', 'mail.com', 'yandex.com', 'zoho.com', 'tutanota.com',
      'hey.com', 'fastmail.com', 'qq.com', '163.com', '126.com',
      -- ISP and regional mailboxes
      'comcast.net', 'att.net', 'sbcglobal.net', 'bellsouth.net', 'verizon.net', 'cox.net',
      'charter.net', 'spectrum.net', 'earthlink.net', 'optonline.net', 'frontier.com', 'windstream.net',
      'centurylink.net', 'juno.com', 'netzero.net', 'btinternet.com', 'sky.com', 'virginmedia.com',
      'talktalk.net', 'web.de', 't-online.de', 'freenet.de', 'mail.ru', 'bk.ru', 'inbox.ru', 'list.ru',
      'rediffmail.com', 'naver.com', 'daum.net', 'libero.it', 'orange.fr', 'free.fr', 'laposte.net',
      'wanadoo.fr', 'sfr.fr', 'shaw.ca', 'rogers.com', 'sympatico.ca', 'bigpond.com', 'optusnet.com.au',
      'seznam.cz', 'wp.pl', 'o2.pl', 'interia.pl', 'tutamail.com', 'gmx.us', 'zohomail.com'
    ]) as free(domain)
    where lower(p_domain) = free.domain or lower(p_domain) like '%.' || free.domain
  );
$$;

-- Bare public suffixes are not company domains. Two-label names whose first label is a generic
-- second level (co.uk, com.au, ac.uk, org.in, ...) and single labels are refused.
create or replace function public.employer_registrable_domain(p_domain text)
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select p_domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
    and not (p_domain ~ '^(co|com|net|org|gov|edu|ac|gob|go|ne|or|nic|ltd|plc|sch|nhs|mil|biz|info|nom|gen|firm|ind)\.[a-z]{2}$')
$$;
revoke all on function public.employer_registrable_domain(text) from public, anon, authenticated;

create or replace function public.employer_register_org(p_name text, p_domain text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := public.employer_caller(); d text := lower(btrim(p_domain)); o employer_orgs; email_domain text;
begin
  if (select count(*) from employer_org_members where user_id = u and status = 'active') >= 3 then
    raise exception 'too_many_organizations';
  end if;
  select lower(split_part(email, '@', 2)) into email_domain from auth.users where id = u;
  if email_domain is null or email_domain = '' or public.employer_free_email_domain(email_domain) then
    raise exception 'company_email_required';
  end if;
  if public.employer_free_email_domain(d) then raise exception 'free_email_domain_not_allowed'; end if;
  if not public.employer_registrable_domain(d) then raise exception 'domain_not_registrable'; end if;
  if not (email_domain = d or email_domain like '%.' || d) then raise exception 'email_domain_mismatch'; end if;
  if exists (select 1 from employer_orgs where primary_domain = d and status in ('verified','suspended')) then
    raise exception 'domain_already_registered';
  end if;

  if email_domain = d then
    -- Mailbox at exactly the company's domain: verified at once (20261108 rules apply afterwards).
    insert into employer_orgs (name, primary_domain, created_by, status, domain_verified_at, domain_verify_method, verified_at)
    values (btrim(p_name), d, u, 'verified', now(), 'work_email', now()) returning * into o;
  else
    -- Mailbox at a subdomain: pending until DNS proof, as before 20261108.
    insert into employer_orgs (name, primary_domain, created_by) values (btrim(p_name), d, u) returning * into o;
  end if;
  insert into employer_org_members (org_id, user_id, role) values (o.id, u, 'owner');
  insert into employer_domain_challenges (org_id) values (o.id);
  perform public.employer_audit_log(u, 'employer', o.id, 'org', o.id::text, 'registered',
    jsonb_build_object('domain', d, 'email_domain_matches', true,
      'verified_by', case when o.status = 'verified' then 'work_email' end));
  if o.status = 'verified' then
    return jsonb_build_object('org_id', o.id, 'status', o.status, 'verified_by', 'work_email',
      'first_week_limit', public.employer_active_limit(o.id));
  end if;
  return jsonb_build_object('org_id', o.id, 'status', o.status,
    'dns_record', '_fortunejobsai.' || d,
    'dns_value', 'fortunejobsai-verify=' || (select token from employer_domain_challenges where org_id = o.id));
exception when unique_violation then
  raise exception 'domain_already_registered';
end $$;

-- Rollback: re-run the employer_register_org and employer_free_email_domain definitions from
-- migrations/pending/20261108_employer_work_email_verify.sql and 20261026_employer_email_domain_rule.sql,
-- then: drop function if exists public.employer_registrable_domain(text);
