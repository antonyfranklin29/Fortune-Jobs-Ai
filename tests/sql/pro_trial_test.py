"""Disposable PostgreSQL: Stripe-only entitlements and private trial checkout reservations."""
import concurrent.futures
import json
import unittest
import uuid
from search_allowance_test import sql, as_user, search

def user(email=None, confirmed=True):
    uid = str(uuid.uuid4())
    email = email or f'{uuid.uuid4()}@example.test'
    stamp = 'now()' if confirmed else 'null'
    sql(f"insert into auth.users(id,email,email_confirmed_at) values('{uid}','{email}',{stamp})")
    return uid

def access(uid):
    return json.loads(as_user(uid, 'select public.my_pro_access()'))

def reserve(uid, interval='monthly'):
    return json.loads(sql(f"set role service_role; select public.reserve_pro_trial('{uid}','{interval}')"))

def stripe_trial(uid):
    reserve(uid)
    sql(f"insert into public.subscriptions(user_id,status,stripe_subscription_id,trial_end,current_period_end,billing_interval) values('{uid}','trialing','sub_fixture',now()+interval '15 days',now()+interval '15 days','month')")

class ProTrial(unittest.TestCase):
    def test_no_browser_can_reserve_or_grant_a_trial(self):
        uid = user()
        for fn in [f"reserve_pro_trial('{uid}','monthly')", f"pro_access_for('{uid}')", f"is_pro('{uid}')", 'start_pro_trial()']:
            for role in ['anon','authenticated']:
                sql(f'set role {role}; select public.{fn}', fails=True)
        sql('set role anon; select public.my_pro_access()', fails=True)
        unconfirmed=user(confirmed=False)
        self.assertFalse(access(unconfirmed)['trial_eligible'])
        sql(f"set role service_role; select public.reserve_pro_trial('{unconfirmed}','monthly')", fails=True)

    def test_private_tables_not_readable_or_writable(self):
        for name in ['trial_key','trial_claims']:
            for role in ['anon','authenticated']:
                sql(f'set role {role}; select * from billing_private.{name}', fails=True)
                sql(f'set role {role}; delete from billing_private.{name}', fails=True)

    def test_parallel_reservations_reuse_one_token_and_never_grant_access(self):
        uid=user()
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            results=list(pool.map(lambda _:reserve(uid),range(8)))
        self.assertEqual(len({r['reservation_id'] for r in results}),1)
        self.assertEqual(len({r['expires_at'] for r in results}),1)
        self.assertEqual(access(uid)['plan'],'free')
        self.assertEqual(search(uid)['remaining'],9)
        sql(f"set role service_role; select public.reserve_pro_trial('{uid}','yearly')", fails=True)

    def test_unused_expired_reservation_can_retry_without_consuming_trial(self):
        uid=user()
        first=reserve(uid)
        sql(f"update billing_private.trial_claims set reserved_until=now()-interval '1 minute' where user_id='{uid}'")
        second=reserve(uid,'yearly')
        self.assertNotEqual(first['reservation_id'],second['reservation_id'])
        self.assertTrue(access(uid)['trial_eligible'])
        self.assertEqual(access(uid)['plan'],'free')

    def test_trial_searches_preserve_free_balance_and_expire_server_side(self):
        uid=user()
        for _ in range(3): search(uid)
        stripe_trial(uid)
        self.assertEqual(access(uid)['plan'],'trial')
        for _ in range(12): self.assertEqual(search(uid)['plan'],'pro')
        self.assertEqual(sql(f"select used from public.search_allowance_accounts where user_id='{uid}'"),'3')
        sql(f"update public.subscriptions set trial_end=now()-interval '1 second' where user_id='{uid}'")
        self.assertEqual(access(uid)['plan'],'free')
        self.assertEqual(sql(f"select public.is_pro('{uid}')"),'f')
        self.assertEqual(search(uid)['remaining'],6)

    def test_delete_recreate_cannot_repeat_a_completed_trial(self):
        email=f'{uuid.uuid4()}@example.test'
        uid=user(email.upper())
        stripe_trial(uid)
        sql(f"delete from public.subscriptions where user_id='{uid}'; delete from auth.users where id='{uid}'")
        new=user(' '+email+' ')
        self.assertFalse(access(new)['trial_eligible'])
        sql(f"set role service_role; select public.reserve_pro_trial('{new}','monthly')", fails=True)

    def test_cancelled_trial_is_not_revived_and_paid_renewal_is_pro(self):
        uid=user()
        stripe_trial(uid)
        sql(f"update public.subscriptions set cancel_at_period_end=true where user_id='{uid}'")
        self.assertEqual(access(uid)['plan'],'trial')  # access through Stripe's trial deadline
        sql(f"update public.subscriptions set status='canceled' where user_id='{uid}'")
        self.assertEqual(access(uid)['plan'],'free')
        sql(f"update public.subscriptions set status='active',billing_interval='year',current_period_end=now()+interval '1 year' where user_id='{uid}'")
        self.assertEqual((access(uid)['plan'],access(uid)['billing_interval']),('pro','year'))
        sql(f"update public.subscriptions set status='past_due' where user_id='{uid}'")
        self.assertEqual(access(uid)['plan'],'free')

    def test_trial_deadline_is_required_and_access_is_caller_bound(self):
        a,b=user(),user()
        stripe_trial(a)
        self.assertEqual(access(b)['plan'],'free')
        sql(f"update public.subscriptions set trial_end=null where user_id='{a}'")
        self.assertEqual(access(a)['plan'],'free')
        self.assertNotIn('email_hash',access(a))

    def test_transactional_email_kind_extension_preserves_existing_constraints(self):
        sql("insert into public.account_emails(kind) values('welcome'),('review_post'),('pro_trial_started')")
        sql("insert into public.account_emails(kind) values('invalid_kind')",fails=True)

if __name__=='__main__': unittest.main()
