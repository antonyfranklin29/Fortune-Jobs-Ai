"""Disposable PostgreSQL: caller isolation, concurrency, expiry and durable trial eligibility."""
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


def trial(uid):
    return json.loads(as_user(uid, 'select public.start_pro_trial()'))


class ProTrial(unittest.TestCase):
    def test_unverified_and_anonymous_cannot_claim_or_inspect(self):
        uid = user(confirmed=False)
        self.assertFalse(access(uid)['trial_eligible'])
        self.assertIn('Confirm', as_user(uid, 'select public.start_pro_trial()', fails=True))
        for fn in ['start_pro_trial()', 'my_pro_access()', f"pro_access_for('{uid}')", f"is_pro('{uid}')"]:
            sql(f'set role anon; select public.{fn}', fails=True)
        as_user(uid, f"select public.pro_access_for('{uid}')", fails=True)

    def test_private_tables_not_readable_or_writable(self):
        uid = user()
        for name in ['trial_key', 'trial_claims']:
            for role in ['anon', 'authenticated']:
                sql(f'set role {role}; select * from billing_private.{name}', fails=True)
                sql(f'set role {role}; delete from billing_private.{name}', fails=True)
        self.assertTrue(access(uid)['trial_eligible'])

    def test_parallel_claims_are_one_fixed_fifteen_day_trial(self):
        uid = user()
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(lambda _: trial(uid), range(8)))
        self.assertEqual(len({r['current_period_end'] for r in results}), 1)
        self.assertTrue(all(r['plan']=='trial' and r['status']=='local_trial' for r in results))
        self.assertEqual(sql(f"select extract(epoch from ends_at-started_at)::int from billing_private.trial_claims where user_id='{uid}'"), '1296000')
        self.assertEqual(sql(f"select count(*) from public.subscriptions where user_id='{uid}'"), '0')

    def test_search_and_ai_entitlements_expire_without_resetting_free_balance(self):
        uid = user()
        for _ in range(3): search(uid)
        trial(uid)
        for _ in range(12): self.assertEqual(search(uid)['plan'], 'pro')
        self.assertEqual(sql(f"select used from public.search_allowance_accounts where user_id='{uid}'"), '3')
        self.assertEqual(sql(f"select public.is_pro('{uid}')"), 't')
        sql(f"update billing_private.trial_claims set started_at=now()-interval '16 days', ends_at=now()-interval '1 day' where user_id='{uid}'")
        self.assertEqual(access(uid)['plan'], 'free')
        self.assertEqual(sql(f"select public.is_pro('{uid}')"), 'f')
        self.assertEqual(search(uid)['remaining'], 6)
        as_user(uid, 'select public.start_pro_trial()', fails=True)

    def test_delete_recreate_and_case_changed_email_cannot_restart(self):
        email = f'{uuid.uuid4()}@example.test'
        uid = user(email.upper())
        trial(uid)
        sql(f"delete from auth.users where id='{uid}'")
        new = user(' '+email+' ')
        self.assertFalse(access(new)['trial_eligible'])
        as_user(new, 'select public.start_pro_trial()', fails=True)
        self.assertEqual(sql('select count(*) from billing_private.trial_claims where user_id is null'), '1')

    def test_same_email_parallel_accounts_only_one_winner(self):
        email = f'{uuid.uuid4()}@example.test'
        ids = [user(email), user(email)]  # fixture deliberately permits duplicate emails
        def claim(uid):
            try: trial(uid); return True
            except AssertionError: return False
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sum(pool.map(claim, ids)), 1)

    def test_paid_wins_and_former_paid_account_is_not_trial_eligible(self):
        uid = user()
        trial(uid)
        sql(f"insert into public.subscriptions(user_id,status,current_period_end,stripe_subscription_id,billing_interval) values('{uid}','active',now()+interval '1 year','sub_test','year')")
        self.assertEqual((access(uid)['plan'], access(uid)['billing_interval']), ('pro','year'))
        as_user(uid, 'select public.start_pro_trial()', fails=True)
        sql(f"update public.subscriptions set status='canceled' where user_id='{uid}'")
        self.assertEqual(access(uid)['plan'],'free')  # no trial revival after refund/cancellation
        former = user()
        sql(f"insert into public.subscriptions(user_id,status,stripe_subscription_id) values('{former}','canceled','sub_old')")
        self.assertFalse(access(former)['trial_eligible'])

    def test_caller_bound_access_does_not_reveal_other_users(self):
        a, b = user(), user()
        trial(a)
        self.assertEqual(access(b)['plan'], 'free')
        self.assertNotIn('email_hash', access(a))

    def test_incomplete_payment_keeps_trial_but_paid_conversion_is_permanent(self):
        uid = user()
        trial(uid)
        sql(f"insert into public.subscriptions(user_id,status,stripe_subscription_id) values('{uid}','incomplete','sub_not_paid')")
        self.assertEqual(access(uid)['plan'],'trial')
        sql(f"update public.subscriptions set status='incomplete_expired' where user_id='{uid}'")
        self.assertEqual(access(uid)['plan'],'trial')
        sql(f"update public.subscriptions set status='active',current_period_end=now()+interval '1 month' where user_id='{uid}'")
        self.assertEqual(access(uid)['plan'],'pro')
        sql(f"update public.subscriptions set status='canceled' where user_id='{uid}'")
        self.assertEqual(access(uid)['plan'],'free')
        sql(f"update public.subscriptions set status='incomplete',stripe_subscription_id='sub_second' where user_id='{uid}'")
        self.assertEqual(access(uid)['plan'],'free')


if __name__ == '__main__': unittest.main()
