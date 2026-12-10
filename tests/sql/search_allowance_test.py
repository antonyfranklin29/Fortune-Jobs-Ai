"""Real PostgreSQL tests. No credentials/providers/emails/production; disposable DB only."""
import concurrent.futures
import json
import os
import subprocess
import unittest
import uuid


def sql(statement, *, fails=False):
    if os.environ.get('PGDATABASE') != 'search_allowance_test':
        raise RuntimeError('Disposable search_allowance_test database required')
    result = subprocess.run(['psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', statement], text=True, capture_output=True)
    if fails:
        if result.returncode == 0:
            raise AssertionError('Expected database permission/validation error')
        return result.stderr
    if result.returncode:
        raise AssertionError(result.stderr)
    return result.stdout.strip()


def account():
    user = str(uuid.uuid4())
    sql(f"insert into auth.users values('{user}')")
    return user


def as_user(user, statement, **kwargs):
    return sql(f"set role authenticated; set request.jwt.claim.sub = '{user}'; {statement}", **kwargs)


def search(user, request=None, key='test query'):
    request = request or str(uuid.uuid4())
    return json.loads(as_user(user, f"select public.search_allowance('{request}','{key}')"))


class SearchAllowance(unittest.TestCase):
    def test_ten_total_then_denied(self):
        user = account()
        for n in range(1, 11):
            result = search(user)
            self.assertTrue(result['allowed'])
            self.assertEqual((result['used'], result['remaining'], result['result_limit']), (n, 10-n, 10))
        self.assertFalse(search(user)['allowed'])
        # A day/month boundary is not consulted: this is a lifetime allowance.
        sql(f"update public.search_allowance_receipts set created_at = '2020-01-01' where user_id='{user}'")
        self.assertFalse(search(user)['allowed'])

    def test_concurrent_new_searches_never_exceed_ten(self):
        user = account()
        with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
            results = list(pool.map(lambda _: search(user), range(12)))
        self.assertEqual(sum(r['allowed'] for r in results), 10)
        self.assertEqual(sql(f"select used from public.search_allowance_accounts where user_id='{user}'"), '10')

    def test_same_receipt_is_atomic_and_bound_to_query(self):
        user, receipt = account(), str(uuid.uuid4())
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(lambda _: search(user, receipt), range(8)))
        self.assertTrue(all(r['allowed'] and r['used'] == 1 for r in results))
        self.assertIn('different search', as_user(user, f"select public.search_allowance('{receipt}','different query')", fails=True))
        for _ in range(9):
            search(user)
        # Retrying the original page still works after the balance reaches zero.
        self.assertTrue(search(user, receipt)['allowed'])
        self.assertFalse(search(user)['allowed'])

    def test_pro_is_unlimited_and_downgrade_keeps_prior_free_usage(self):
        user = account()
        for _ in range(3):
            search(user)
        sql(f"insert into public.subscriptions values('{user}','active',now()+interval '1 month')")
        for _ in range(15):
            result = search(user)
            self.assertEqual(result, {'allowed': True, 'plan': 'pro', 'remaining': None, 'result_limit': 100})
        sql(f"update public.subscriptions set status='past_due' where user_id='{user}'")
        self.assertEqual(search(user)['used'], 4)

    def test_expired_pro_and_future_cancellation_period(self):
        user = account()
        sql(f"insert into public.subscriptions values('{user}','active',now()-interval '1 day')")
        self.assertEqual(search(user)['plan'], 'free')
        # Cancellation stays active until the paid period ends, as in existing billing.
        sql(f"update public.subscriptions set current_period_end=now()+interval '1 day' where user_id='{user}'")
        self.assertEqual(search(user)['plan'], 'pro')
        sql(f"update public.subscriptions set status='trialing' where user_id='{user}'")
        self.assertEqual(search(user)['plan'], 'pro')

    def test_status_only_does_not_charge_and_history_clear_does_not_reset(self):
        user = account()
        self.assertEqual(json.loads(as_user(user, 'select public.search_allowance()'))['used'], 0)
        self.assertEqual(sql(f"select count(*) from public.search_allowance_accounts where user_id='{user}'"), '0')
        search(user)
        sql(f"insert into public.search_history values('{user}','fixture history')")
        self.assertEqual(as_user(user, 'select count(*) from public.search_history'), '1')
        as_user(user, f"delete from public.search_history where user_id='{user}'")
        self.assertEqual(as_user(user, 'select count(*) from public.search_history'), '0')
        self.assertEqual(json.loads(as_user(user, 'select public.search_allowance()'))['used'], 1)

    def test_ledger_cannot_be_read_reset_or_forged_by_clients(self):
        user = account()
        search(user)
        for statement in ['select * from public.search_allowance_receipts',
                          'update public.search_allowance_accounts set used=0',
                          'delete from public.search_allowance_accounts']:
            self.assertIn('permission denied', as_user(user, statement, fails=True))
        self.assertIn('permission denied', sql('set role anon; select public.search_allowance()', fails=True))
        self.assertIn('Sign in', sql("set role authenticated; set request.jwt.claim.sub=''; select public.search_allowance()", fails=True))
        self.assertIn('Invalid search receipt', as_user(user, "select public.search_allowance(null,'query')", fails=True))

    def test_accounts_are_independent_and_deletion_cascades(self):
        first, second = account(), account()
        for _ in range(10):
            search(first)
        self.assertFalse(search(first)['allowed'])
        self.assertEqual(search(second)['used'], 1)
        sql(f"delete from auth.users where id='{first}'")
        self.assertEqual(sql(f"select count(*) from public.search_allowance_receipts where user_id='{first}'"), '0')


if __name__ == '__main__':
    unittest.main(verbosity=2)
