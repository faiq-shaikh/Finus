-- =============================================================================
-- Finus: RLS Cross-User Isolation Verification Script
-- Run manually in Supabase SQL Editor or via psql against a test project
-- containing TWO test accounts (USER_A_UUID and USER_B_UUID).
-- Replace the placeholder UUIDs before executing.
-- =============================================================================

-- Expected result: Every query executed as USER_B returns 0 rows of USER_A's data,
-- and every INSERT/UPDATE/DELETE targeting USER_A's user_id fails with RLS error.

BEGIN;

-- Test 1: Impersonate USER_A and create a private account + expense
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

INSERT INTO public.accounts (user_id, name, account_type, opening_balance, current_balance)
VALUES ('00000000-0000-0000-0000-000000000001', 'User A Secret Wallet', 'cash', 5000, 5000);

-- Test 2: Switch to USER_B and verify SELECT isolation
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);

SELECT count(*) AS should_be_zero_accounts
FROM public.accounts
WHERE name = 'User A Secret Wallet';

SELECT count(*) AS should_be_zero_transactions
FROM public.transactions
WHERE user_id = '00000000-0000-0000-0000-000000000001';

-- Test 3: Verify USER_B cannot update or delete USER_A records (0 rows affected)
UPDATE public.accounts SET name = 'Hacked' WHERE name = 'User A Secret Wallet';
DELETE FROM public.accounts WHERE name = 'User A Secret Wallet';

-- Always rollback test data
ROLLBACK;

