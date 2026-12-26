-- Additive migration for the simplified Finus experience. No user data is removed.

ALTER TABLE public.financial_settings
  ADD COLUMN IF NOT EXISTS meals_per_day SMALLINT NOT NULL DEFAULT 3
    CHECK (meals_per_day BETWEEN 0 AND 3);
UPDATE public.financial_settings SET allow_overdraft = FALSE WHERE allow_overdraft = TRUE;

ALTER TABLE public.accounts DROP CONSTRAINT IF EXISTS accounts_account_type_check;
UPDATE public.accounts SET account_type = 'other' WHERE account_type = 'nayapay';
ALTER TABLE public.accounts ADD CONSTRAINT accounts_account_type_check
  CHECK (account_type IN ('cash', 'easypaisa', 'jazzcash', 'bank', 'savings', 'other'));

CREATE OR REPLACE FUNCTION public.prevent_negative_account_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.current_balance < 0 AND TG_OP = 'INSERT' THEN
    RAISE EXCEPTION 'Account balance cannot go below zero';
  ELSIF NEW.current_balance < 0 AND (
    OLD.current_balance >= 0 OR NEW.current_balance < OLD.current_balance
  ) THEN
    RAISE EXCEPTION 'Account balance cannot go below zero';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS accounts_prevent_negative_balance ON public.accounts;
CREATE TRIGGER accounts_prevent_negative_balance
  BEFORE INSERT OR UPDATE OF current_balance ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION public.prevent_negative_account_balance();
REVOKE ALL ON FUNCTION public.prevent_negative_account_balance() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prevent_negative_account_balance() FROM anon;

INSERT INTO public.expense_categories (user_id, name, slug, description, color, icon, is_default, is_essential)
SELECT u.id, category.name, category.slug, category.description, category.color, category.icon, TRUE, category.is_essential
FROM auth.users AS u
CROSS JOIN (VALUES
  ('Transport', 'transport', 'Travel and local transport.', '#0891b2', 'bus', TRUE),
  ('Other', 'other', 'Other everyday spending.', '#64748b', 'tag', FALSE)
) AS category(name, slug, description, color, icon, is_essential)
ON CONFLICT (user_id, slug) DO NOTHING;

UPDATE public.expense_categories
  SET name = 'University'
  WHERE slug = 'university-expenses' AND name = 'University Expenses';

CREATE OR REPLACE FUNCTION public.seed_finus_categories()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.expense_categories
    SET name = 'University'
    WHERE user_id = NEW.id AND slug = 'university-expenses' AND name = 'University Expenses';
  INSERT INTO public.expense_categories (user_id, name, slug, description, color, icon, is_default, is_essential)
  VALUES
    (NEW.id, 'Transport', 'transport', 'Travel and local transport.', '#0891b2', 'bus', TRUE, TRUE),
    (NEW.id, 'Other', 'other', 'Other everyday spending.', '#64748b', 'tag', TRUE, FALSE)
  ON CONFLICT (user_id, slug) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_finus_categories ON auth.users;
CREATE TRIGGER on_auth_user_created_finus_categories
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.seed_finus_categories();
REVOKE ALL ON FUNCTION public.seed_finus_categories() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.seed_finus_categories() FROM anon;

CREATE OR REPLACE FUNCTION public.rpc_set_allowance_plan(
  p_amount NUMERIC,
  p_frequency TEXT,
  p_start_date DATE,
  p_next_date DATE,
  p_account_id UUID
)
RETURNS public.allowance_periods
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_period public.allowance_periods;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero'; END IF;
  IF p_frequency NOT IN ('weekly', 'monthly') THEN RAISE EXCEPTION 'Frequency must be weekly or monthly'; END IF;
  IF p_start_date IS NULL OR p_next_date IS NULL OR p_next_date < p_start_date THEN
    RAISE EXCEPTION 'Next allowance date must be on or after the received date';
  END IF;
  PERFORM 1 FROM public.financial_settings WHERE user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Financial settings not found'; END IF;
  PERFORM 1 FROM public.accounts
    WHERE id = p_account_id AND user_id = v_user_id AND is_active = TRUE FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active account not found'; END IF;

  UPDATE public.allowance_periods SET is_active = FALSE WHERE user_id = v_user_id AND is_active = TRUE;
  INSERT INTO public.allowance_periods (
    user_id, frequency, amount, carry_forward_amount, start_date, end_date, description, is_active
  ) VALUES (
    v_user_id, p_frequency, round(p_amount, 2), 0, p_start_date, p_next_date, 'Allowance plan', TRUE
  ) RETURNING * INTO v_period;

  UPDATE public.financial_settings
  SET tracking_frequency = p_frequency, next_allowance_date = p_next_date
  WHERE user_id = v_user_id;

  PERFORM public.rpc_record_allowance(
    p_account_id, v_period.id, 'allowance', p_amount, p_start_date, 'Allowance received'
  );
  RETURN v_period;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_set_allowance_plan(NUMERIC, TEXT, DATE, DATE, UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.rpc_set_allowance_plan(NUMERIC, TEXT, DATE, DATE, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_set_allowance_plan(NUMERIC, TEXT, DATE, DATE, UUID) FROM anon;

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
    p_account_id, v_up.category_id, v_up.amount, v_up.name, NOW(), p_paid_date,
    COALESCE(v_up.description, 'Paid from Plan')
  );
  UPDATE public.transactions
    SET reference_type = 'upcoming_expense', reference_id = p_upcoming_id
    WHERE id = v_tx.id AND user_id = v_user_id;
  UPDATE public.upcoming_expenses
    SET status = 'paid', paid_transaction_id = v_tx.id, paid_at = NOW()
    WHERE id = p_upcoming_id AND user_id = v_user_id;

  IF v_up.recurrence = 'monthly' THEN
    v_next_date := (v_up.due_date + INTERVAL '1 month')::DATE;
    INSERT INTO public.upcoming_expenses (
      user_id, recurring_payment_id, name, amount, due_date, category_id, recurrence, status, description
    ) VALUES (
      v_user_id, v_up.recurring_payment_id, v_up.name, v_up.amount, v_next_date,
      v_up.category_id, 'monthly', 'pending', v_up.description
    );
  END IF;
  RETURN v_tx;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_pay_upcoming_expense(UUID, UUID, DATE) TO authenticated;
REVOKE ALL ON FUNCTION public.rpc_pay_upcoming_expense(UUID, UUID, DATE) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_pay_upcoming_expense(UUID, UUID, DATE) FROM anon;

CREATE OR REPLACE FUNCTION public.rpc_create_debt(
  p_person_name TEXT,
  p_debt_type TEXT,
  p_amount NUMERIC,
  p_account_id UUID,
  p_record_date DATE,
  p_due_date DATE DEFAULT NULL,
  p_description TEXT DEFAULT NULL
)
RETURNS public.debts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_account public.accounts;
  v_debt public.debts;
  v_direction TEXT;
  v_tx_type TEXT;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_debt_type NOT IN ('i_owe', 'owed_to_me') THEN RAISE EXCEPTION 'Invalid debt type'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Amount must be greater than zero'; END IF;
  IF NULLIF(trim(COALESCE(p_person_name, '')), '') IS NULL THEN RAISE EXCEPTION 'Person name is required'; END IF;

  SELECT * INTO v_account FROM public.accounts
    WHERE id = p_account_id AND user_id = v_user_id AND is_active = TRUE FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active account not found'; END IF;
  IF p_debt_type = 'owed_to_me' AND v_account.current_balance < round(p_amount, 2) THEN
    RAISE EXCEPTION 'Insufficient balance in %. Available: Rs. %', v_account.name, v_account.current_balance;
  END IF;

  INSERT INTO public.debts (
    user_id, person_name, debt_type, principal_amount, remaining_amount, record_date,
    due_date, description, status, affect_account_id
  ) VALUES (
    v_user_id, trim(p_person_name), p_debt_type, round(p_amount, 2), round(p_amount, 2),
    p_record_date, p_due_date, NULLIF(trim(COALESCE(p_description, '')), ''),
    'unpaid', p_account_id
  ) RETURNING * INTO v_debt;

  v_direction := CASE WHEN p_debt_type = 'i_owe' THEN 'in' ELSE 'out' END;
  v_tx_type := CASE WHEN p_debt_type = 'i_owe' THEN 'debt_borrowed' ELSE 'debt_lent' END;
  INSERT INTO public.transactions (
    user_id, account_id, tx_type, direction, amount, description, occurred_at, local_date,
    reference_type, reference_id
  ) VALUES (
    v_user_id, p_account_id, v_tx_type, v_direction, round(p_amount, 2),
    CASE WHEN p_debt_type = 'i_owe' THEN 'Borrowed from ' ELSE 'Lent to ' END || trim(p_person_name),
    v_now, p_record_date, 'debt', v_debt.id
  );

  UPDATE public.accounts
  SET current_balance = CASE WHEN p_debt_type = 'i_owe'
        THEN current_balance + round(p_amount, 2)
        ELSE current_balance - round(p_amount, 2)
      END,
      last_transaction_at = GREATEST(COALESCE(last_transaction_at, v_now), v_now)
  WHERE id = p_account_id AND user_id = v_user_id;

  RETURN v_debt;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_create_debt(TEXT, TEXT, NUMERIC, UUID, DATE, DATE, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.rpc_create_debt(TEXT, TEXT, NUMERIC, UUID, DATE, DATE, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_create_debt(TEXT, TEXT, NUMERIC, UUID, DATE, DATE, TEXT) FROM anon;
