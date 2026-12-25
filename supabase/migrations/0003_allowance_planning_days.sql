ALTER TABLE public.financial_settings
  ADD COLUMN IF NOT EXISTS next_allowance_date DATE;
