-- =============================================================================
-- Finus: Personal Finance Tracker — Initial PostgreSQL Schema + RLS + RPC
-- =============================================================================
-- All monetary values use NUMERIC(14, 2) in PKR (never floating point).
-- Every user-owned table has user_id referencing auth.users(id) with strict RLS.
-- Account balances are ALWAYS maintained via atomic SECURITY DEFINER RPCs
-- checking auth.uid() = user_id to prevent race conditions and double-counting.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. PROFILES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  university TEXT,
  currency TEXT NOT NULL DEFAULT 'PKR',
  avatar_url TEXT,
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. FINANCIAL SETTINGS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.financial_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  tracking_frequency TEXT NOT NULL DEFAULT 'monthly' CHECK (tracking_frequency IN ('weekly', 'monthly')),
  carry_forward_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  emergency_reserve NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (emergency_reserve >= 0),
  daily_transport_estimate NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (daily_transport_estimate >= 0),
  daily_university_estimate NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (daily_university_estimate >= 0),
  optional_outing_ratio NUMERIC(5, 4) NOT NULL DEFAULT 0.25 CHECK (optional_outing_ratio >= 0 AND optional_outing_ratio <= 1),
  allow_overdraft BOOLEAN NOT NULL DEFAULT FALSE,
  timezone TEXT NOT NULL DEFAULT 'Asia/Karachi',
  notify_daily_limit BOOLEAN NOT NULL DEFAULT TRUE,
  notify_upcoming_days INTEGER NOT NULL DEFAULT 3 CHECK (notify_upcoming_days >= 0 AND notify_upcoming_days <= 30),
  notify_low_balance_threshold NUMERIC(14, 2) NOT NULL DEFAULT 1000 CHECK (notify_low_balance_threshold >= 0),
  notify_shortage_warning BOOLEAN NOT NULL DEFAULT TRUE,
  notify_budget_exceeded BOOLEAN NOT NULL DEFAULT TRUE,
  notify_debt_reminders BOOLEAN NOT NULL DEFAULT TRUE,
  notify_period_end BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 3. ACCOUNTS (Multi-Account Management)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  account_type TEXT NOT NULL CHECK (account_type IN ('cash', 'easypaisa', 'nayapay', 'bank', 'savings', 'other')),
  opening_balance NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
  current_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  include_in_available BOOLEAN NOT NULL DEFAULT TRUE,
  color TEXT NOT NULL DEFAULT '#2563eb',
  notes TEXT,
  last_transaction_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_accounts_user ON public.accounts(user_id);

-- -----------------------------------------------------------------------------
-- 4. EXPENSE CATEGORIES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  slug TEXT NOT NULL,
  description TEXT,
  color TEXT NOT NULL DEFAULT '#2563eb',
  icon TEXT NOT NULL DEFAULT 'tag',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_essential BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, slug)
);
CREATE INDEX IF NOT EXISTS idx_expense_categories_user ON public.expense_categories(user_id);

-- -----------------------------------------------------------------------------
-- 5. ALLOWANCE PERIODS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.allowance_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  frequency TEXT NOT NULL CHECK (frequency IN ('weekly', 'monthly')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  carry_forward_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (carry_forward_amount >= 0),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_allowance_periods_user_dates ON public.allowance_periods(user_id, start_date DESC);

-- -----------------------------------------------------------------------------
-- 6. ALLOWANCE TRANSACTIONS (Original + Additional Money Received)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.allowance_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  allowance_period_id UUID REFERENCES public.allowance_periods(id) ON DELETE SET NULL,
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('allowance', 'additional')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  local_date DATE NOT NULL DEFAULT CURRENT_DATE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_allowance_tx_user_date ON public.allowance_transactions(user_id, local_date DESC);
CREATE INDEX IF NOT EXISTS idx_allowance_tx_account ON public.allowance_transactions(account_id);

-- -----------------------------------------------------------------------------
-- 7. TRANSFERS (Between Own Accounts — NEVER counted as expense or allowance)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  from_account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  to_account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  transferred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  local_date DATE NOT NULL DEFAULT CURRENT_DATE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (from_account_id <> to_account_id)
);
CREATE INDEX IF NOT EXISTS idx_transfers_user_date ON public.transfers(user_id, local_date DESC);
CREATE INDEX IF NOT EXISTS idx_transfers_from ON public.transfers(from_account_id);
CREATE INDEX IF NOT EXISTS idx_transfers_to ON public.transfers(to_account_id);

-- -----------------------------------------------------------------------------
-- 8. TRANSACTIONS (Unified Ledger — expenses + linked ledger references)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  category_id UUID REFERENCES public.expense_categories(id) ON DELETE SET NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('expense', 'allowance', 'additional_allowance', 'transfer_out', 'transfer_in', 'debt_borrowed', 'debt_lent', 'debt_repayment_paid', 'debt_repayment_received', 'savings_contribution', 'savings_withdrawal')),
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  description TEXT NOT NULL,
  notes TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  local_date DATE NOT NULL DEFAULT CURRENT_DATE,
  reference_type TEXT,
  reference_id UUID,
  counterparty_account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON public.transactions(user_id, local_date DESC, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_user_type ON public.transactions(user_id, tx_type);
CREATE INDEX IF NOT EXISTS idx_transactions_account ON public.transactions(account_id, local_date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON public.transactions(category_id);

-- -----------------------------------------------------------------------------
-- 9. BUDGETS (Category Budgets)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.expense_categories(id) ON DELETE CASCADE,
  period_type TEXT NOT NULL CHECK (period_type IN ('weekly', 'monthly')),
  limit_amount NUMERIC(14, 2) NOT NULL CHECK (limit_amount > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, category_id, period_type)
);
CREATE INDEX IF NOT EXISTS idx_budgets_user ON public.budgets(user_id);

-- -----------------------------------------------------------------------------
-- 10. UPCOMING EXPENSES & RECURRING PAYMENTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recurring_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  category_id UUID REFERENCES public.expense_categories(id) ON DELETE SET NULL,
  recurrence TEXT NOT NULL CHECK (recurrence IN ('weekly', 'monthly', 'yearly')),
  next_due_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.upcoming_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recurring_payment_id UUID REFERENCES public.recurring_payments(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  due_date DATE NOT NULL,
  category_id UUID REFERENCES public.expense_categories(id) ON DELETE SET NULL,
  recurrence TEXT NOT NULL DEFAULT 'once' CHECK (recurrence IN ('once', 'weekly', 'monthly', 'yearly')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'skipped')),
  paid_transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_upcoming_user_due ON public.upcoming_expenses(user_id, status, due_date ASC);

-- -----------------------------------------------------------------------------
-- 11. PEOPLE & DEBTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.people (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  phone TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_people_user ON public.people(user_id);

CREATE TABLE IF NOT EXISTS public.debts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  person_id UUID REFERENCES public.people(id) ON DELETE SET NULL,
  person_name TEXT NOT NULL CHECK (char_length(trim(person_name)) > 0),
  debt_type TEXT NOT NULL CHECK (debt_type IN ('i_owe', 'owed_to_me')),
  principal_amount NUMERIC(14, 2) NOT NULL CHECK (principal_amount > 0),
  remaining_amount NUMERIC(14, 2) NOT NULL CHECK (remaining_amount >= 0),
  record_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'partial', 'paid')),
  affect_account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_debts_user_type ON public.debts(user_id, debt_type, status);

CREATE TABLE IF NOT EXISTS public.debt_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  debt_id UUID NOT NULL REFERENCES public.debts(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_debt_payments_debt ON public.debt_payments(debt_id);

-- -----------------------------------------------------------------------------
-- 12. FOOD PRICE DATABASE & DAILY FOOD ROUTINE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.food_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL CHECK (char_length(trim(item_name)) > 0),
  price NUMERIC(14, 2) NOT NULL CHECK (price >= 0),
  unit TEXT NOT NULL DEFAULT '1 item',
  category TEXT NOT NULL DEFAULT 'meal',
  shop TEXT,
  is_sample BOOLEAN NOT NULL DEFAULT FALSE,
  last_updated DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_food_prices_user ON public.food_prices(user_id);

CREATE TABLE IF NOT EXISTS public.food_routines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Default Daily Routine',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.food_routine_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  routine_id UUID NOT NULL REFERENCES public.food_routines(id) ON DELETE CASCADE,
  food_price_id UUID NOT NULL REFERENCES public.food_prices(id) ON DELETE CASCADE,
  meal_slot TEXT NOT NULL CHECK (meal_slot IN ('breakfast', 'lunch', 'dinner', 'snack')),
  quantity NUMERIC(8, 2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_food_routine_items_routine ON public.food_routine_items(routine_id);

-- -----------------------------------------------------------------------------
-- 13. SAVINGS GOALS & CONTRIBUTIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.savings_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  target_amount NUMERIC(14, 2) NOT NULL CHECK (target_amount > 0),
  current_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (current_amount >= 0),
  target_date DATE,
  is_reserved BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_savings_goals_user ON public.savings_goals(user_id);

CREATE TABLE IF NOT EXISTS public.savings_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id UUID NOT NULL REFERENCES public.savings_goals(id) ON DELETE CASCADE,
  account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  contributed_at DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 14. NOTIFICATIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  notif_type TEXT NOT NULL CHECK (notif_type IN ('daily_limit', 'upcoming_payment', 'overdue_payment', 'low_balance', 'shortage_warning', 'budget_exceeded', 'debt_reminder', 'period_end', 'info')),
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_url TEXT,
  dedupe_key TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe ON public.notifications(user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 15. AUDIT LOGS (Append-only history for financial changes)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON public.audit_logs(user_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 16. AI CONVERSATION HISTORY (Private per user)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'deterministic',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_messages_user ON public.ai_messages(user_id, created_at ASC);

-- =============================================================================
-- UPDATED_AT TRIGGER
-- =============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'financial_settings', 'accounts', 'allowance_periods',
    'transactions', 'budgets', 'upcoming_expenses', 'debts',
    'food_prices', 'food_routines', 'savings_goals'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t, t);
  END LOOP;
END $$;

-- =============================================================================
-- NEW USER BOOTSTRAP TRIGGER
-- Creates profile, financial_settings, 4 default student expense categories,
-- a starter Cash account (Rs. 0), and an empty default food routine.
-- No fake financial amounts are inserted.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.financial_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.expense_categories (user_id, name, slug, description, color, icon, is_default, is_essential)
  VALUES
    (NEW.id, 'Food', 'food', 'Regular meals, snacks, drinks, and everyday food purchases.', '#2563eb', 'utensils', TRUE, TRUE),
    (NEW.id, 'Outing', 'outing', 'Restaurants, cafes, hanging out with friends, and recreation.', '#8b5cf6', 'compass', TRUE, FALSE),
    (NEW.id, 'Late Night Food', 'late-night-food', 'Food purchased or ordered late at night.', '#f59e0b', 'moon', TRUE, FALSE),
    (NEW.id, 'University Expenses', 'university-expenses', 'Assignment papers, pens, registers, printing, photocopies, stationery.', '#059669', 'graduation-cap', TRUE, TRUE)
  ON CONFLICT (user_id, slug) DO NOTHING;

  INSERT INTO public.accounts (user_id, name, account_type, opening_balance, current_balance, is_active, include_in_available, color)
  VALUES (NEW.id, 'Cash', 'cash', 0, 0, TRUE, TRUE, '#10b981');

  INSERT INTO public.food_routines (user_id, name, is_active)
  VALUES (NEW.id, 'Default Daily Routine', TRUE);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) ON EVERY USER-OWNED TABLE
-- =============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allowance_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allowance_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upcoming_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debt_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_routine_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;

-- Profiles (keyed by id = auth.uid())
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_delete_own" ON public.profiles FOR DELETE USING (auth.uid() = id);

-- Helper macro for standard user_id tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'financial_settings', 'accounts', 'expense_categories', 'allowance_periods',
    'allowance_transactions', 'transfers', 'transactions', 'budgets',
    'recurring_payments', 'upcoming_expenses', 'people', 'debts', 'debt_payments',
    'food_prices', 'food_routines', 'food_routine_items', 'savings_goals',
    'savings_contributions', 'notifications', 'audit_logs', 'ai_messages'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_select_own" ON public.%I', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "%s_insert_own" ON public.%I', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "%s_update_own" ON public.%I', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "%s_delete_own" ON public.%I', tbl, tbl);

    EXECUTE format('CREATE POLICY "%s_select_own" ON public.%I FOR SELECT USING (auth.uid() = user_id)', tbl, tbl);
    EXECUTE format('CREATE POLICY "%s_insert_own" ON public.%I FOR INSERT WITH CHECK (auth.uid() = user_id)', tbl, tbl);
    EXECUTE format('CREATE POLICY "%s_update_own" ON public.%I FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)', tbl, tbl);
    EXECUTE format('CREATE POLICY "%s_delete_own" ON public.%I FOR DELETE USING (auth.uid() = user_id)', tbl, tbl);
  END LOOP;
END $$;

-- Make audit_logs append-only for users (no direct update/delete)
DROP POLICY IF EXISTS "audit_logs_update_own" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_delete_own" ON public.audit_logs;

-- =============================================================================
-- ATOMIC FINANCIAL RPC FUNCTIONS (Transactions + Balance Reconciliation)
-- =============================================================================

-- 1. Create Expense (atomically inserts transaction & deducts account balance)
CREATE OR REPLACE FUNCTION public.rpc_create_expense(
  p_account_id UUID,
  p_category_id UUID,
  p_amount NUMERIC,
  p_description TEXT,
  p_occurred_at TIMESTAMPTZ,
  p_local_date DATE,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_account public.accounts;
  v_allow_overdraft BOOLEAN := FALSE;
  v_tx public.transactions;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero'; END IF;

  SELECT * INTO v_account FROM public.accounts WHERE id = p_account_id AND user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found or access denied'; END IF;

  IF p_category_id IS NOT NULL THEN
    PERFORM 1 FROM public.expense_categories WHERE id = p_category_id AND user_id = v_user_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Category not found or access denied'; END IF;
  END IF;

  SELECT COALESCE(allow_overdraft, FALSE) INTO v_allow_overdraft
  FROM public.financial_settings WHERE user_id = v_user_id;

  IF NOT v_allow_overdraft AND v_account.current_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient balance in %. Available: Rs. %', v_account.name, v_account.current_balance;
  END IF;

  INSERT INTO public.transactions (
    user_id, account_id, category_id, tx_type, direction, amount,
    description, notes, occurred_at, local_date
  ) VALUES (
    v_user_id, p_account_id, p_category_id, 'expense', 'out', round(p_amount, 2),
    trim(p_description), NULLIF(trim(COALESCE(p_notes, '')), ''), p_occurred_at, p_local_date
  ) RETURNING * INTO v_tx;

  UPDATE public.accounts
  SET current_balance = current_balance - round(p_amount, 2),
      last_transaction_at = GREATEST(COALESCE(last_transaction_at, p_occurred_at), p_occurred_at)
  WHERE id = p_account_id AND user_id = v_user_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, summary, metadata)
  VALUES (v_user_id, 'expense.created', 'transaction', v_tx.id,
    format('Expense Rs. %s from %s', round(p_amount, 2), v_account.name),
    jsonb_build_object('account_id', p_account_id, 'amount', round(p_amount, 2)));

  RETURN v_tx;
END;
$$;

-- 2. Update Expense (reverses old balance effect, applies new atomically)
CREATE OR REPLACE FUNCTION public.rpc_update_expense(
  p_tx_id UUID,
  p_account_id UUID,
  p_category_id UUID,
  p_amount NUMERIC,
  p_description TEXT,
  p_occurred_at TIMESTAMPTZ,
  p_local_date DATE,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_old public.transactions;
  v_new_acc public.accounts;
  v_allow_overdraft BOOLEAN := FALSE;
  v_updated public.transactions;
  v_available NUMERIC;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero'; END IF;

  SELECT * INTO v_old FROM public.transactions
  WHERE id = p_tx_id AND user_id = v_user_id AND tx_type = 'expense' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Expense transaction not found or access denied'; END IF;

  SELECT COALESCE(allow_overdraft, FALSE) INTO v_allow_overdraft
  FROM public.financial_settings WHERE user_id = v_user_id;

  -- Lock accounts in deterministic UUID order to prevent deadlocks
  IF v_old.account_id = p_account_id THEN
    SELECT * INTO v_new_acc FROM public.accounts WHERE id = p_account_id AND user_id = v_user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
    v_available := v_new_acc.current_balance + v_old.amount;
    IF NOT v_allow_overdraft AND v_available < p_amount THEN
      RAISE EXCEPTION 'Insufficient balance in %', v_new_acc.name;
    END IF;
    UPDATE public.accounts
    SET current_balance = current_balance + v_old.amount - round(p_amount, 2),
        last_transaction_at = GREATEST(COALESCE(last_transaction_at, p_occurred_at), p_occurred_at)
    WHERE id = p_account_id AND user_id = v_user_id;
  ELSE
    IF v_old.account_id < p_account_id THEN
      PERFORM 1 FROM public.accounts WHERE id = v_old.account_id AND user_id = v_user_id FOR UPDATE;
      SELECT * INTO v_new_acc FROM public.accounts WHERE id = p_account_id AND user_id = v_user_id FOR UPDATE;
    ELSE
      SELECT * INTO v_new_acc FROM public.accounts WHERE id = p_account_id AND user_id = v_user_id FOR UPDATE;
      PERFORM 1 FROM public.accounts WHERE id = v_old.account_id AND user_id = v_user_id FOR UPDATE;
    END IF;
    IF v_new_acc.id IS NULL THEN RAISE EXCEPTION 'Destination account not found'; END IF;
    IF NOT v_allow_overdraft AND v_new_acc.current_balance < p_amount THEN
      RAISE EXCEPTION 'Insufficient balance in %', v_new_acc.name;
    END IF;
    UPDATE public.accounts SET current_balance = current_balance + v_old.amount WHERE id = v_old.account_id AND user_id = v_user_id;
    UPDATE public.accounts
    SET current_balance = current_balance - round(p_amount, 2),
        last_transaction_at = GREATEST(COALESCE(last_transaction_at, p_occurred_at), p_occurred_at)
    WHERE id = p_account_id AND user_id = v_user_id;
  END IF;

  UPDATE public.transactions
  SET account_id = p_account_id,
      category_id = p_category_id,
      amount = round(p_amount, 2),
      description = trim(p_description),
      notes = NULLIF(trim(COALESCE(p_notes, '')), ''),
      occurred_at = p_occurred_at,
      local_date = p_local_date
  WHERE id = p_tx_id AND user_id = v_user_id
  RETURNING * INTO v_updated;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, summary, metadata)
  VALUES (v_user_id, 'expense.updated', 'transaction', v_updated.id,
    format('Updated expense to Rs. %s', round(p_amount, 2)),
    jsonb_build_object('old_amount', v_old.amount, 'new_amount', round(p_amount, 2)));

  RETURN v_updated;
END;
$$;

-- 3. Delete Expense (atomically refunds account balance & deletes transaction)
CREATE OR REPLACE FUNCTION public.rpc_delete_expense(p_tx_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_old public.transactions;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  SELECT * INTO v_old FROM public.transactions
  WHERE id = p_tx_id AND user_id = v_user_id AND tx_type = 'expense' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Expense transaction not found or access denied'; END IF;

  UPDATE public.upcoming_expenses SET paid_transaction_id = NULL WHERE paid_transaction_id = p_tx_id AND user_id = v_user_id;

  DELETE FROM public.transactions WHERE id = p_tx_id AND user_id = v_user_id;

  UPDATE public.accounts
  SET current_balance = current_balance + v_old.amount
  WHERE id = v_old.account_id AND user_id = v_user_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, summary, metadata)
  VALUES (v_user_id, 'expense.deleted', 'transaction', p_tx_id,
    format('Deleted expense Rs. %s', v_old.amount),
    jsonb_build_object('account_id', v_old.account_id, 'amount', v_old.amount));

  RETURN TRUE;
END;
$$;

-- 4. Record Allowance / Additional Money Received
CREATE OR REPLACE FUNCTION public.rpc_record_allowance(
  p_account_id UUID,
  p_period_id UUID,
  p_entry_type TEXT,
  p_amount NUMERIC,
  p_local_date DATE,
  p_description TEXT DEFAULT NULL
)
RETURNS public.allowance_transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_account public.accounts;
  v_atx public.allowance_transactions;
  v_tx_type TEXT;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_entry_type NOT IN ('allowance', 'additional') THEN RAISE EXCEPTION 'Invalid entry type'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero'; END IF;

  SELECT * INTO v_account FROM public.accounts WHERE id = p_account_id AND user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found or access denied'; END IF;

  IF p_period_id IS NOT NULL THEN
    PERFORM 1 FROM public.allowance_periods WHERE id = p_period_id AND user_id = v_user_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Allowance period not found'; END IF;
  END IF;

  INSERT INTO public.allowance_transactions (
    user_id, allowance_period_id, account_id, entry_type, amount, received_at, local_date, description
  ) VALUES (
    v_user_id, p_period_id, p_account_id, p_entry_type, round(p_amount, 2), v_now, p_local_date,
    NULLIF(trim(COALESCE(p_description, '')), '')
  ) RETURNING * INTO v_atx;

  v_tx_type := CASE WHEN p_entry_type = 'allowance' THEN 'allowance' ELSE 'additional_allowance' END;

  INSERT INTO public.transactions (
    user_id, account_id, tx_type, direction, amount, description, occurred_at, local_date,
    reference_type, reference_id
  ) VALUES (
    v_user_id, p_account_id, v_tx_type, 'in', round(p_amount, 2),
    COALESCE(NULLIF(trim(COALESCE(p_description, '')), ''), CASE WHEN p_entry_type = 'allowance' THEN 'Allowance received' ELSE 'Additional allowance received' END),
    v_now, p_local_date, 'allowance_transaction', v_atx.id
  );

  UPDATE public.accounts
  SET current_balance = current_balance + round(p_amount, 2),
      last_transaction_at = GREATEST(COALESCE(last_transaction_at, v_now), v_now)
  WHERE id = p_account_id AND user_id = v_user_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, summary, metadata)
  VALUES (v_user_id, 'allowance.recorded', 'allowance_transaction', v_atx.id,
    format('Received %s Rs. %s in %s', p_entry_type, round(p_amount, 2), v_account.name),
    jsonb_build_object('account_id', p_account_id, 'amount', round(p_amount, 2), 'entry_type', p_entry_type));

  RETURN v_atx;
END;
$$;

-- 5. Atomic Account-to-Account Transfer (never counted as expense or allowance)
CREATE OR REPLACE FUNCTION public.rpc_create_transfer(
  p_from_account_id UUID,
  p_to_account_id UUID,
  p_amount NUMERIC,
  p_local_date DATE,
  p_description TEXT DEFAULT NULL
)
RETURNS public.transfers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_from public.accounts;
  v_to public.accounts;
  v_allow_overdraft BOOLEAN := FALSE;
  v_transfer public.transfers;
  v_now TIMESTAMPTZ := NOW();
  v_desc TEXT;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_from_account_id = p_to_account_id THEN RAISE EXCEPTION 'Source and destination accounts must be different'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Transfer amount must be greater than zero'; END IF;

  -- Lock in deterministic order
  IF p_from_account_id < p_to_account_id THEN
    SELECT * INTO v_from FROM public.accounts WHERE id = p_from_account_id AND user_id = v_user_id FOR UPDATE;
    SELECT * INTO v_to FROM public.accounts WHERE id = p_to_account_id AND user_id = v_user_id FOR UPDATE;
  ELSE
    SELECT * INTO v_to FROM public.accounts WHERE id = p_to_account_id AND user_id = v_user_id FOR UPDATE;
    SELECT * INTO v_from FROM public.accounts WHERE id = p_from_account_id AND user_id = v_user_id FOR UPDATE;
  END IF;

  IF v_from.id IS NULL OR v_to.id IS NULL THEN RAISE EXCEPTION 'One or both accounts not found'; END IF;

  SELECT COALESCE(allow_overdraft, FALSE) INTO v_allow_overdraft
  FROM public.financial_settings WHERE user_id = v_user_id;

  IF NOT v_allow_overdraft AND v_from.current_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient balance in %. Available: Rs. %', v_from.name, v_from.current_balance;
  END IF;

  v_desc := COALESCE(NULLIF(trim(COALESCE(p_description, '')), ''), format('Transfer: %s → %s', v_from.name, v_to.name));

  INSERT INTO public.transfers (
    user_id, from_account_id, to_account_id, amount, transferred_at, local_date, description
  ) VALUES (
    v_user_id, p_from_account_id, p_to_account_id, round(p_amount, 2), v_now, p_local_date, v_desc
  ) RETURNING * INTO v_transfer;

  -- Record paired ledger entries (excluded from expense/allowance totals)
  INSERT INTO public.transactions (
    user_id, account_id, counterparty_account_id, tx_type, direction, amount,
    description, occurred_at, local_date, reference_type, reference_id
  ) VALUES
    (v_user_id, p_from_account_id, p_to_account_id, 'transfer_out', 'out', round(p_amount, 2), v_desc, v_now, p_local_date, 'transfer', v_transfer.id),
    (v_user_id, p_to_account_id, p_from_account_id, 'transfer_in', 'in', round(p_amount, 2), v_desc, v_now, p_local_date, 'transfer', v_transfer.id);

  UPDATE public.accounts
  SET current_balance = current_balance - round(p_amount, 2),
      last_transaction_at = GREATEST(COALESCE(last_transaction_at, v_now), v_now)
  WHERE id = p_from_account_id AND user_id = v_user_id;

  UPDATE public.accounts
  SET current_balance = current_balance + round(p_amount, 2),
      last_transaction_at = GREATEST(COALESCE(last_transaction_at, v_now), v_now)
  WHERE id = p_to_account_id AND user_id = v_user_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, summary, metadata)
  VALUES (v_user_id, 'transfer.created', 'transfer', v_transfer.id,
    format('Transferred Rs. %s from %s to %s', round(p_amount, 2), v_from.name, v_to.name),
    jsonb_build_object('from', p_from_account_id, 'to', p_to_account_id, 'amount', round(p_amount, 2)));

  RETURN v_transfer;
END;
$$;

-- 6. Pay Upcoming Expense (marks paid, creates expense transaction, schedules next recurrence)
CREATE OR REPLACE FUNCTION public.rpc_pay_upcoming_expense(
  p_upcoming_id UUID,
  p_account_id UUID,
  p_paid_date DATE
)
RETURNS public.transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_up public.upcoming_expenses;
  v_tx public.transactions;
  v_next_date DATE;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  SELECT * INTO v_up FROM public.upcoming_expenses
  WHERE id = p_upcoming_id AND user_id = v_user_id AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pending upcoming expense not found'; END IF;

  v_tx := public.rpc_create_expense(
    p_account_id,
    v_up.category_id,
    v_up.amount,
    v_up.name,
    NOW(),
    p_paid_date,
    COALESCE(v_up.description, 'Paid from Upcoming Expenses')
  );

  UPDATE public.upcoming_expenses
  SET status = 'paid', paid_transaction_id = v_tx.id, paid_at = NOW()
  WHERE id = p_upcoming_id AND user_id = v_user_id;

  -- Automatically schedule next occurrence for recurring items
  IF v_up.recurrence IN ('weekly', 'monthly', 'yearly') THEN
    v_next_date := CASE v_up.recurrence
      WHEN 'weekly' THEN v_up.due_date + INTERVAL '7 days'
      WHEN 'monthly' THEN v_up.due_date + INTERVAL '1 month'
      WHEN 'yearly' THEN v_up.due_date + INTERVAL '1 year'
    END::DATE;

    INSERT INTO public.upcoming_expenses (
      user_id, recurring_payment_id, name, amount, due_date, category_id, recurrence, status, description
    ) VALUES (
      v_user_id, v_up.recurring_payment_id, v_up.name, v_up.amount, v_next_date, v_up.category_id, v_up.recurrence, 'pending', v_up.description
    );
  END IF;

  RETURN v_tx;
END;
$$;

-- 7. Record Debt Payment (partial or full repayment, updates account & debt status atomically)
CREATE OR REPLACE FUNCTION public.rpc_record_debt_payment(
  p_debt_id UUID,
  p_account_id UUID,
  p_amount NUMERIC,
  p_payment_date DATE,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.debt_payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_debt public.debts;
  v_acc public.accounts;
  v_allow_overdraft BOOLEAN := FALSE;
  v_tx_id UUID;
  v_payment public.debt_payments;
  v_new_remaining NUMERIC;
  v_new_status TEXT;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Payment amount must be greater than zero'; END IF;

  SELECT * INTO v_debt FROM public.debts WHERE id = p_debt_id AND user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Debt record not found'; END IF;
  IF v_debt.status = 'paid' THEN RAISE EXCEPTION 'Debt is already fully paid'; END IF;
  IF round(p_amount, 2) > v_debt.remaining_amount THEN
    RAISE EXCEPTION 'Payment exceeds remaining debt amount (Rs. %)', v_debt.remaining_amount;
  END IF;

  SELECT * INTO v_acc FROM public.accounts WHERE id = p_account_id AND user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;

  SELECT COALESCE(allow_overdraft, FALSE) INTO v_allow_overdraft
  FROM public.financial_settings WHERE user_id = v_user_id;

  IF v_debt.debt_type = 'i_owe' THEN
    IF NOT v_allow_overdraft AND v_acc.current_balance < p_amount THEN
      RAISE EXCEPTION 'Insufficient balance in %', v_acc.name;
    END IF;
    INSERT INTO public.transactions (
      user_id, account_id, tx_type, direction, amount, description, notes, occurred_at, local_date, reference_type, reference_id
    ) VALUES (
      v_user_id, p_account_id, 'debt_repayment_paid', 'out', round(p_amount, 2),
      format('Debt repayment to %s', v_debt.person_name), NULLIF(trim(COALESCE(p_notes, '')), ''), v_now, p_payment_date, 'debt', v_debt.id
    ) RETURNING id INTO v_tx_id;

    UPDATE public.accounts
    SET current_balance = current_balance - round(p_amount, 2),
        last_transaction_at = GREATEST(COALESCE(last_transaction_at, v_now), v_now)
    WHERE id = p_account_id AND user_id = v_user_id;
  ELSE
    INSERT INTO public.transactions (
      user_id, account_id, tx_type, direction, amount, description, notes, occurred_at, local_date, reference_type, reference_id
    ) VALUES (
      v_user_id, p_account_id, 'debt_repayment_received', 'in', round(p_amount, 2),
      format('Debt repayment from %s', v_debt.person_name), NULLIF(trim(COALESCE(p_notes, '')), ''), v_now, p_payment_date, 'debt', v_debt.id
    ) RETURNING id INTO v_tx_id;

    UPDATE public.accounts
    SET current_balance = current_balance + round(p_amount, 2),
        last_transaction_at = GREATEST(COALESCE(last_transaction_at, v_now), v_now)
    WHERE id = p_account_id AND user_id = v_user_id;
  END IF;

  v_new_remaining := v_debt.remaining_amount - round(p_amount, 2);
  v_new_status := CASE WHEN v_new_remaining = 0 THEN 'paid' ELSE 'partial' END;

  UPDATE public.debts
  SET remaining_amount = v_new_remaining, status = v_new_status
  WHERE id = p_debt_id AND user_id = v_user_id;

  INSERT INTO public.debt_payments (
    user_id, debt_id, account_id, amount, payment_date, notes, transaction_id
  ) VALUES (
    v_user_id, p_debt_id, p_account_id, round(p_amount, 2), p_payment_date, NULLIF(trim(COALESCE(p_notes, '')), ''), v_tx_id
  ) RETURNING * INTO v_payment;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, summary, metadata)
  VALUES (v_user_id, 'debt.payment', 'debt', v_debt.id,
    format('Debt payment Rs. %s (%s) — remaining Rs. %s', round(p_amount, 2), v_debt.person_name, v_new_remaining),
    jsonb_build_object('amount', round(p_amount, 2), 'remaining', v_new_remaining));

  RETURN v_payment;
END;
$$;

-- 8. Safe Delete Account (only allowed when balance = 0)
CREATE OR REPLACE FUNCTION public.rpc_delete_account(p_account_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_acc public.accounts;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO v_acc FROM public.accounts WHERE id = p_account_id AND user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
  IF v_acc.current_balance <> 0 THEN
    RAISE EXCEPTION 'Cannot delete account with non-zero balance (Rs. %). Transfer remaining balance first.', v_acc.current_balance;
  END IF;

  IF EXISTS (SELECT 1 FROM public.transactions WHERE account_id = p_account_id AND user_id = v_user_id) THEN
    -- Preserve historical integrity by soft-deactivating if transactions reference it
    UPDATE public.accounts SET is_active = FALSE, include_in_available = FALSE WHERE id = p_account_id AND user_id = v_user_id;
    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, summary)
    VALUES (v_user_id, 'account.archived', 'account', p_account_id, format('Archived account %s (history preserved)', v_acc.name));
  ELSE
    DELETE FROM public.accounts WHERE id = p_account_id AND user_id = v_user_id;
    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, summary)
    VALUES (v_user_id, 'account.deleted', 'account', p_account_id, format('Deleted account %s', v_acc.name));
  END IF;

  RETURN TRUE;
END;
$$;

-- 9. Reconcile Account Balance (read-only audit helper)
CREATE OR REPLACE FUNCTION public.rpc_reconcile_accounts()
RETURNS TABLE (
  account_id UUID,
  account_name TEXT,
  opening_balance NUMERIC,
  stored_balance NUMERIC,
  computed_balance NUMERIC,
  difference NUMERIC
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    a.id AS account_id,
    a.name AS account_name,
    a.opening_balance,
    a.current_balance AS stored_balance,
    a.opening_balance + COALESCE(SUM(
      CASE WHEN t.direction = 'in' THEN t.amount ELSE -t.amount END
    ), 0) AS computed_balance,
    a.current_balance - (a.opening_balance + COALESCE(SUM(
      CASE WHEN t.direction = 'in' THEN t.amount ELSE -t.amount END
    ), 0)) AS difference
  FROM public.accounts a
  LEFT JOIN public.transactions t ON t.account_id = a.id AND t.user_id = auth.uid()
  WHERE a.user_id = auth.uid()
  GROUP BY a.id, a.name, a.opening_balance, a.current_balance;
$$;

