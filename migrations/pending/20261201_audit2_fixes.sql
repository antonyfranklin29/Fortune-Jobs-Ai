-- Security audit 2 fixes (2026-11-30). All four were reproduced locally with dummy data; none was
-- seen in live data at the time of writing. Rollback is at the bottom.
--
-- 1. Employer Plus lapse: once the paid period ended, live listings above the free limit stayed up,
--    and editing and resubmitting a live post (or a feed refresh) renewed it, even with a different
--    job, without counting against the limit. Now only the org's oldest live listings up to the
--    current limit may be updated and renewed; the rest are left as they are and run out at their
--    current expiry (direct posts at their closing date, feed rows within 7 days).
-- 2. Public apply-by-email page: the apply email, work mode and closing date still came from the
--    employer's unreviewed working copy. The email that was reviewed is now kept at publish time
--    (published_apply_email), and work mode and closing date come from the published listing.
-- 3. Work-email verification: a confirmed mailbox at a free relay or open-signup mail provider
--    (duck.com, mozmail.com, protonmail.ch, posteo.de, usa.com ...) verified that provider's domain at
--    once and blocked anyone else from claiming it. Those domains are now treated like free mail.
--    The list lives in employer_open_mail_domains so new providers can be added without a migration.
-- 4. log_partner_click: the Jobg8 refusal now allows only the server role, so a request without a
--    role claim is refused too.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

-- 3. Open-signup, relay and disposable mail domains (server-side only).
create table if not exists public.employer_open_mail_domains (
  domain text primary key check (domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  added_at timestamptz not null default now()
);
alter table public.employer_open_mail_domains enable row level security;
revoke all on public.employer_open_mail_domains from public, anon, authenticated;
insert into public.employer_open_mail_domains (domain) values
  ('duck.com'), ('mozmail.com'), ('relay.firefox.com'), ('simplelogin.com'), ('simplelogin.co'), ('slmail.me'),
  ('aleeas.com'), ('anonaddy.com'), ('anonaddy.me'), ('addy.io'), ('privaterelay.appleid.com'), ('passmail.net'),
  ('passmail.com'), ('protonmail.ch'), ('proton.ch'), ('tuta.io'), ('tuta.com'), ('tutanota.de'),
  ('keemail.me'), ('posteo.de'), ('posteo.net'), ('mailbox.org'), ('disroot.org'), ('riseup.net'),
  ('hushmail.com'), ('hush.com'), ('runbox.com'), ('mailfence.com'), ('startmail.com'), ('usa.com'),
  ('email.com'), ('consultant.com'), ('engineer.com'), ('techie.com'), ('myself.com'), ('post.com'),
  ('europe.com'), ('asia.com'), ('dr.com'), ('writeme.com'), ('accountant.com'), ('cheerful.com'),
  ('iname.com'), ('workmail.com'), ('programmer.net'), ('contractor.net'), ('gmx.de'), ('gmx.at'),
  ('gmx.ch'), ('aim.com'), ('inbox.com'), ('inbox.lv'), ('rambler.ru'), ('ukr.net'),
  ('lycos.com'), ('excite.com'), ('sina.com'), ('sohu.com'), ('139.com'), ('foxmail.com'),
  ('yeah.net'), ('aliyun.com'), ('hanmail.net'), ('kakao.com'), ('abv.bg'), ('mail.ee'),
  ('zoho.eu'), ('mailinator.com'), ('guerrillamail.com'), ('guerrillamail.net'), ('sharklasers.com'), ('grr.la'),
  ('yopmail.com'), ('yopmail.fr'), ('temp-mail.org'), ('tempmail.com'), ('tempmail.net'), ('maildrop.cc'),
  ('getnada.com'), ('nada.email'), ('dispostable.com'), ('trashmail.com'), ('trashmail.de'), ('33mail.com'),
  ('emailondeck.com'), ('mohmal.com'), ('fakeinbox.com'), ('mintemail.com'), ('throwawaymail.com'), ('mailnesia.com'),
  ('burnermail.io'), ('spamgourmet.com'), ('msgsafe.io'), ('inboxkitten.com'), ('10minutemail.com'), ('10minutemail.net'),
  ('mailcatch.com'), ('mailpoof.com'), ('tmpmail.org'), ('tmail.ws'), ('emailfake.com')
on conflict (domain) do nothing;

create or replace function public.employer_free_email_domain(p_domain text)
returns boolean language sql stable set search_path = public, pg_temp as $$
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
  )
  -- Open-signup, relay and disposable mail domains (maintained in employer_open_mail_domains).
  or exists (select 1 from public.employer_open_mail_domains m
             where lower(p_domain) = m.domain or lower(p_domain) like '%.' || m.domain);
$$;

-- 2. Reviewed apply email, kept when a reviewed revision is published.
alter table public.employer_posts add column if not exists published_apply_email text;
update public.employer_posts set published_apply_email = apply_email
 where apply_email is not null and status = 'published' and published_apply_email is null
   and not has_unreviewed_changes and reviewed_revision = revision;

create or replace function public.employer_publish_post_internal(p_post uuid, p_actor uuid, p_kind text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p employer_posts; o employer_orgs; lim int; act int; jid bigint; org_name text; exp timestamptz;
  conflict_name text; conflict_table text; conflict_schema text;
begin
  select * into p from employer_posts where id = p_post;
  if not found then raise exception 'post_not_found'; end if;
  if p_actor is not null then perform public.employer_lock_actor(p_actor); end if;
  perform public.employer_lock_post_parties(p_post);
  o := public.employer_lock_org(p.org_id);
  select * into p from employer_posts where id = p_post for update;
  if p_kind = 'employer' and not public.employer_is_member(p.org_id, p_actor) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if p.reviewed_revision is distinct from p.revision or p.status not in ('approved','paused','published','closed') then
    raise exception 'revision_not_approved';
  end if;
  if o.status <> 'verified' then
    update employer_posts set publish_state = 'org_not_verified' where id = p.id;
    return jsonb_build_object('id', p.id, 'published', false, 'state', 'org_not_verified');
  end if;
  exp := (p.closing_date + 1)::timestamptz;
  if exp <= now() then
    update employer_posts set publish_state = 'expired' where id = p.id;
    return jsonb_build_object('id', p.id, 'published', false, 'state', 'expired');
  end if;

  -- An already-live post being updated keeps its slot only while it is within the plan limit:
  -- the org's oldest live listings up to the limit may be updated and renewed. Above the limit
  -- (for example after Employer Plus lapsed) the live listing is left unchanged and runs out at
  -- its current expiry.
  if p.published_job_id is not null and exists (
            select 1 from pre_scraped_jobs where id = p.published_job_id and closed_at is null and (expires_at is null or expires_at > now())) then
    lim := public.employer_active_limit(o.id);
    act := (select count(*) from pre_scraped_jobs j where j.employer_org_id = o.id and j.id < p.published_job_id
             and j.closed_at is null and (j.expires_at is null or j.expires_at > now()));
    if act >= lim then
      update employer_posts set publish_state = 'upgrade_required' where id = p.id;
      perform public.employer_audit_log(p_actor, p_kind, o.id, 'post', p.id::text, 'publish_blocked_quota',
        jsonb_build_object('older_active', act, 'limit', lim, 'renewal', true));
      return jsonb_build_object('id', p.id, 'published', false, 'state', 'upgrade_required', 'active', act, 'limit', lim);
    end if;
  else
    lim := public.employer_active_limit(o.id);
    act := public.employer_active_count(o.id);
    if act >= lim then
      update employer_posts set publish_state = 'upgrade_required', status = case when status = 'published' then 'paused' else status end
       where id = p.id;
      perform public.employer_audit_log(p_actor, p_kind, o.id, 'post', p.id::text, 'publish_blocked_quota',
        jsonb_build_object('active', act, 'limit', lim));
      return jsonb_build_object('id', p.id, 'published', false, 'state', 'upgrade_required', 'active', act, 'limit', lim);
    end if;
  end if;

  -- Never take over another source's listing that shares the URL.
  if exists (select 1 from pre_scraped_jobs j where j.apply_url = p.apply_url
              and j.id is distinct from p.published_job_id) then
    update employer_posts set publish_state = 'apply_url_already_listed' where id = p.id;
    return jsonb_build_object('id', p.id, 'published', false, 'state', 'apply_url_already_listed');
  end if;

  org_name := o.name;
  begin
    if p.published_job_id is null then
      insert into pre_scraped_jobs (source, source_listing_id, category, canonical_role, job_title, company, location,
          state_code, country, apply_url, source_url, job_description, employment_type, work_mode, is_remote,
          posted_at, fetched_at, last_seen_at, scraped_at, attribution, search_text,
          employer_org_id, employer_post_id, expires_at)
      values ('employer_direct', p.id::text, (select name from ingest_roles where id = p.canonical_role), p.canonical_role,
          p.job_title, org_name, p.city || ', ' || p.state_code, p.state_code, 'us', p.apply_url, p.apply_url,
          p.description, p.employment_type, p.work_mode, p.work_mode = 'remote',
          p.posting_date::timestamptz, now(), now(), now(), null,
          lower(p.job_title || ' ' || org_name || ' ' || p.city || ', ' || p.state_code),
          o.id, p.id, exp)
      returning id into jid;
    else
      update pre_scraped_jobs set
          category = (select name from ingest_roles where id = p.canonical_role), canonical_role = p.canonical_role,
          job_title = p.job_title, company = org_name, location = p.city || ', ' || p.state_code, state_code = p.state_code,
          apply_url = p.apply_url, source_url = p.apply_url, job_description = p.description,
          employment_type = p.employment_type, work_mode = p.work_mode, is_remote = p.work_mode = 'remote',
          posted_at = p.posting_date::timestamptz, last_seen_at = now(), scraped_at = now(), closed_at = null,
          expires_at = exp,
          search_text = lower(p.job_title || ' ' || org_name || ' ' || p.city || ', ' || p.state_code)
       where id = p.published_job_id and employer_post_id = p.id and source = 'employer_direct'
       returning id into jid;
      if jid is null then raise exception 'published_row_mismatch'; end if;
    end if;
  exception when unique_violation then
      -- Recover only the apply URL unique index; unrelated integrity errors must surface.
      get stacked diagnostics conflict_name=constraint_name, conflict_table=table_name, conflict_schema=schema_name;
      if conflict_schema is distinct from 'public' or conflict_table is distinct from 'pre_scraped_jobs' or not exists(
        select 1 from pg_index i join pg_class idx on idx.oid=i.indexrelid
        join pg_attribute a on a.attrelid=i.indrelid and a.attname='apply_url'
        where i.indrelid='public.pre_scraped_jobs'::regclass and idx.relname=conflict_name
          and i.indisunique and i.indisvalid and i.indnkeyatts=1 and i.indkey[0]=a.attnum
          and i.indpred is null and i.indexprs is null) then raise; end if;
    -- Lost a concurrent URL claim (the duplicate check above ran before the other claim committed).
    update employer_posts set publish_state = 'apply_url_already_listed' where id = p.id;
    return jsonb_build_object('id', p.id, 'published', false, 'state', 'apply_url_already_listed');
  end;
  update employer_posts set status = 'published', published_job_id = jid, publish_state = null,
                            published_apply_email = p.apply_email,
                            has_unreviewed_changes = false, updated_at = now() where id = p.id;
  perform public.employer_audit_log(p_actor, p_kind, o.id, 'post', p.id::text, 'published',
    jsonb_build_object('job_id', jid, 'revision', p.revision));
  return jsonb_build_object('id', p.id, 'published', true, 'job_id', jid);
end $$;

create or replace function public.employer_publish_feed_jobs(p_source text,p_revision integer,p_provider_ids text[])
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.employer_sources; o public.employer_orgs; c record; lim integer; act integer; jid bigint;
  published integer:=0; updated integer:=0; blocked integer:=0; skipped jsonb:='[]'::jsonb;
  host text; path text; url text; exp timestamptz; posted timestamptz; was_active boolean;
  conflict_name text; conflict_table text; conflict_schema text;
begin
  if p_provider_ids is null or cardinality(p_provider_ids)>500 then raise exception 'invalid_ids'; end if;
  select * into s from public.employer_sources where id=p_source;
  if not found then raise exception 'source_not_found'; end if;
  o:=public.employer_lock_org(s.org_id);
  select * into s from public.employer_sources where id=p_source for update;
  if s.revision is distinct from p_revision or public.employer_source_for_worker(p_source) is null then
    raise exception 'source_not_publishable';
  end if;
  lim:=public.employer_active_limit(o.id);
  for c in select * from public.employer_feed_candidates
    where source_id=s.id and provider_post_id=any(p_provider_ids) order by provider_post_id for update loop
    if not c.selected then
      skipped:=skipped||jsonb_build_object('id',c.provider_post_id,'reason','not_selected');continue;
    end if;
    if c.revision is distinct from p_revision then
      skipped:=skipped||jsonb_build_object('id',c.provider_post_id,'reason','stale_candidate_revision');continue;
    end if;
    if c.staged_at <= now()-interval '7 days' or c.staged_at > now()+interval '1 minute' then
      skipped:=skipped||jsonb_build_object('id',c.provider_post_id,'reason','candidate_refresh_required');continue;
    end if;
    url:=c.payload->>'apply_url';host:=public.employer_url_host(url);
    if host is null or not host=any(s.allowed_apply_hosts) then
      skipped:=skipped||jsonb_build_object('id',c.provider_post_id,'reason','apply_host_not_allowed');continue;
    end if;
    path:=substring(url from '^https://[^/]+(/[^?#]*)');
    if (host in ('jobs.lever.co','jobs.eu.lever.co') and
         (s.adapter<>'lever' or path is null or path !~ ('^/'||s.board_token||'/'||c.provider_post_id||'(/|$)')))
      or (host in ('boards.greenhouse.io','job-boards.greenhouse.io') and
         (s.adapter<>'greenhouse' or path is null or path !~ ('^/'||s.board_token||'/jobs/'||c.provider_post_id||'(/|$)'))) then
      skipped:=skipped||jsonb_build_object('id',c.provider_post_id,'reason','apply_tenant_mismatch');continue;
    end if;
    if coalesce(c.payload->>'job_title','')='' or c.payload->>'job_title' ~ '[<>[:cntrl:]]'
       or public.ingest_classify_role(c.payload->>'job_title') is distinct from c.payload->>'canonical_role'
       or public.ingest_state_from_location(c.payload->>'location') is distinct from c.payload->>'state_code'
       or not exists(select 1 from public.ingest_roles where id=c.payload->>'canonical_role')
       or not exists(select 1 from public.ingest_regions where code=c.payload->>'state_code')
       or coalesce(c.payload->>'country','us')<>'us' then
      skipped:=skipped||jsonb_build_object('id',c.provider_post_id,'reason','invalid_listing_evidence');continue;
    end if;
    begin posted:=nullif(c.payload->>'posted_at','')::timestamptz;
    exception when invalid_datetime_format or datetime_field_overflow then
      skipped:=skipped||jsonb_build_object('id',c.provider_post_id,'reason','invalid_posting_date');continue;
    end;
    if posted > now()+interval '1 hour' then
      skipped:=skipped||jsonb_build_object('id',c.provider_post_id,'reason','invalid_posting_date');continue;
    end if;
    -- Permission expiry is not evidence that a vacancy stays open that long.
    exp:=least(s.authorization_expires_at,c.staged_at+interval '7 days');
    jid:=null;was_active:=false;
    select id,(closed_at is null and (expires_at is null or expires_at>now())) into jid,was_active
      from public.pre_scraped_jobs where source='employer_feed'
        and source_listing_id=s.id||':'||c.provider_post_id
        and employer_source_id=s.id and employer_org_id=o.id;
    if exists(select 1 from public.pre_scraped_jobs where apply_url=url and id is distinct from jid) then
      skipped:=skipped||jsonb_build_object('id',c.provider_post_id,'reason','apply_url_already_listed');continue;
    end if;
    if not coalesce(was_active,false) then
      act:=public.employer_active_count(o.id);
      if act>=lim then blocked:=blocked+1;continue;end if;
    elsif (select count(*) from public.pre_scraped_jobs j where j.employer_org_id=o.id and j.id<jid
             and j.closed_at is null and (j.expires_at is null or j.expires_at>now()))>=lim then
      -- Over the current plan limit (for example after Employer Plus lapsed): the org's oldest
      -- listings up to the limit keep renewing; this one is not renewed and runs out at its expiry.
      blocked:=blocked+1;continue;
    end if;
    begin
      if jid is null then
        insert into public.pre_scraped_jobs(source,source_listing_id,category,canonical_role,job_title,company,location,
          state_code,country,apply_url,source_url,job_description,employment_type,work_mode,is_remote,posted_at,
          fetched_at,last_seen_at,scraped_at,attribution,search_text,employer_org_id,employer_source_id,expires_at)
        values('employer_feed',s.id||':'||c.provider_post_id,
          (select name from public.ingest_roles where id=c.payload->>'canonical_role'),c.payload->>'canonical_role',
          c.payload->>'job_title',s.employer_name,c.payload->>'location',c.payload->>'state_code','us',url,url,
          case when s.allow_description then c.payload->>'job_description' end,c.payload->>'employment_type',
          c.payload->>'work_mode',coalesce((c.payload->>'is_remote')::boolean,false),posted,
          now(),now(),now(),nullif(s.attribution_text,''),
          lower(coalesce(c.payload->>'job_title','')||' '||s.employer_name||' '||coalesce(c.payload->>'location','')),o.id,s.id,exp);
      else
        update public.pre_scraped_jobs set job_title=c.payload->>'job_title',company=s.employer_name,
          location=c.payload->>'location',state_code=c.payload->>'state_code',canonical_role=c.payload->>'canonical_role',
          category=(select name from public.ingest_roles where id=c.payload->>'canonical_role'),apply_url=url,source_url=url,
          job_description=case when s.allow_description then c.payload->>'job_description' end,
          employment_type=c.payload->>'employment_type',work_mode=c.payload->>'work_mode',
          is_remote=coalesce((c.payload->>'is_remote')::boolean,false),posted_at=coalesce(posted,posted_at),
          last_seen_at=now(),fetched_at=now(),scraped_at=now(),expires_at=exp,closed_at=null,
          attribution=nullif(s.attribution_text,''),
          search_text=lower(coalesce(c.payload->>'job_title','')||' '||s.employer_name||' '||coalesce(c.payload->>'location',''))
          where id=jid and employer_source_id=s.id and employer_org_id=o.id;
      end if;
    exception when unique_violation then
      -- Recover only the apply URL unique index; unrelated integrity errors must surface.
      get stacked diagnostics conflict_name=constraint_name, conflict_table=table_name, conflict_schema=schema_name;
      if conflict_schema is distinct from 'public' or conflict_table is distinct from 'pre_scraped_jobs' or not exists(
        select 1 from pg_index i join pg_class idx on idx.oid=i.indexrelid
        join pg_attribute a on a.attrelid=i.indrelid and a.attname='apply_url'
        where i.indrelid='public.pre_scraped_jobs'::regclass and idx.relname=conflict_name
          and i.indisunique and i.indisvalid and i.indnkeyatts=1 and i.indkey[0]=a.attnum
          and i.indpred is null and i.indexprs is null) then raise; end if;
      -- Another listing already holds this URL (a concurrent claim by any company). Only this candidate is skipped.
      skipped:=skipped||jsonb_build_object('id',c.provider_post_id,'reason','apply_url_already_listed');continue;
    end;
    if coalesce(was_active,false) then updated:=updated+1;else published:=published+1;end if;
  end loop;
  perform public.employer_audit_log(null,'service',o.id,'source',s.id,'feed_published',
    jsonb_build_object('published',published,'updated',updated,'blocked_quota',blocked,'skipped',jsonb_array_length(skipped)));
  return jsonb_build_object('published',published,'updated',updated,'blocked_quota',blocked,
    'state',case when blocked>0 then 'upgrade_required' end,'limit',lim,'skipped',skipped);
end $$;

create or replace function public.employer_apply_info(p_job uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with post as (
    select p.*, o.name as org_name, o.status as org_status,
      exists (select 1 from employer_operators op where op.user_id = auth.uid())
        or exists (select 1 from employer_org_members m where m.org_id = p.org_id and m.user_id = auth.uid() and m.status = 'active') as insider
    from employer_posts p join employer_orgs o on o.id = p.org_id
    where p.id = p_job and p.apply_email is not null
  ), listing as (
    select j.* from pre_scraped_jobs j, post
    where j.employer_post_id = post.id and j.closed_at is null and (j.expires_at is null or j.expires_at > now())
    order by j.id desc limit 1
  )
  select case
    when post.insider then jsonb_build_object('job_title', post.job_title, 'company', post.org_name,
      'location', post.city || ', ' || post.state_code, 'work_mode', post.work_mode, 'employment_type', post.employment_type,
      'description', left(post.description, 6000), 'apply_email', post.apply_email, 'closing_date', post.closing_date,
      'live', exists (select 1 from listing))
    when post.org_status not in ('rejected','suspended') and exists (select 1 from listing) then
      (select jsonb_build_object('job_title', l.job_title, 'company', post.org_name, 'location', l.location,
        'work_mode', l.work_mode, 'employment_type', l.employment_type, 'description', left(l.job_description, 6000),
        'apply_email', post.published_apply_email, 'closing_date', (l.expires_at - interval '1 day')::date, 'live', true)
       from listing l where post.published_apply_email is not null)
  end
  from post
$$;
revoke all on function public.employer_apply_info(uuid) from public;
grant execute on function public.employer_apply_info(uuid) to anon, authenticated;

-- 4.
create or replace function public.log_partner_click(p_partner text,p_source text,p_method text,p_campaign text,p_job_key text,p_country_hint text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer; bucket timestamptz := date_trunc('minute', now());
  caller text := coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role', nullif(current_setting('request.jwt.claim.role',true),''));
begin
  if coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'user-agent','')
      ~* '(headless|curl|python-requests|wget|spider|crawler|googlebot|bingbot|playwright|puppeteer|node-fetch)' then return false; end if;
  -- Jobg8 clicks come only through the partner-click function (service role), after admission.
  -- Allow-list the server role: a request without a role claim is refused too.
  if p_partner = 'jobg8' and coalesce(caller, '') <> 'service_role' then return false; end if;
  if p_partner is null or p_partner not in ('whatjobs','jobg8')
    or p_source is null or p_source !~ '^[a-z0-9_-]{1,40}$'
    or p_method is null or p_method not in ('search','live','match','jobpage','alert')
    or p_campaign is null or p_campaign !~ '^[a-z0-9_-]{0,40}$'
    or p_job_key is null or p_job_key !~ '^[a-f0-9]{64}$'
    or (p_country_hint is not null and p_country_hint !~ '^[a-z]{2}$') then return false; end if;
  insert into public.partner_click_buckets values(bucket, 1)
    on conflict(minute) do update set hits=partner_click_buckets.hits+1 where partner_click_buckets.hits<300
    returning hits into n;
  if n is null then return false; end if;
  delete from public.partner_click_buckets where minute < bucket - interval '10 minutes';
  insert into public.partner_clicks(partner,source,method,campaign,job_key,country_hint)
    values(p_partner,p_source,p_method,p_campaign,p_job_key,p_country_hint);
  return true;
end $$;

commit;
notify pgrst, 'reload schema';

-- Rollback (in one transaction):
--   re-run employer_publish_post_internal and employer_publish_feed_jobs from
--   migrations/pending/20261024_employer_url_conflicts.sql, and employer_free_email_domain,
--   log_partner_click and employer_apply_info from the two 20261130 files in migrations/pending/;
--   then: alter table public.employer_posts drop column if exists published_apply_email;
--         drop table if exists public.employer_open_mail_domains;
