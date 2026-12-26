export type AccountType = "cash" | "easypaisa" | "jazzcash" | "bank" | "savings" | "other";
export type TrackingFrequency = "weekly" | "monthly";
export type Recurrence = "once" | "weekly" | "monthly" | "yearly";
export type UpcomingStatus = "pending" | "paid" | "skipped";
export type DebtType = "i_owe" | "owed_to_me";
export type DebtStatus = "unpaid" | "partial" | "paid";
export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";
export type WarningLevel = "healthy" | "caution" | "critical" | "insufficient";
export type TransactionType =
  | "expense"
  | "allowance"
  | "additional_allowance"
  | "transfer_out"
  | "transfer_in"
  | "debt_borrowed"
  | "debt_lent"
  | "debt_repayment_paid"
  | "debt_repayment_received"
  | "savings_contribution"
  | "savings_withdrawal";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  university: string | null;
  currency: string;
  avatar_url: string | null;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface FinancialSettings {
  id: string;
  user_id: string;
  tracking_frequency: TrackingFrequency;
  next_allowance_date: string | null;
  meals_per_day: number;
  carry_forward_enabled: boolean;
  emergency_reserve: number;
  daily_transport_estimate: number;
  daily_university_estimate: number;
  optional_outing_ratio: number;
  allow_overdraft: boolean;
  timezone: string;
  notify_daily_limit: boolean;
  notify_upcoming_days: number;
  notify_low_balance_threshold: number;
  notify_shortage_warning: boolean;
  notify_budget_exceeded: boolean;
  notify_debt_reminders: boolean;
  notify_period_end: boolean;
  created_at: string;
  updated_at: string;
}

export interface Account {
  id: string;
  user_id: string;
  name: string;
  account_type: AccountType;
  opening_balance: number;
  current_balance: number;
  is_active: boolean;
  include_in_available: boolean;
  color: string;
  notes: string | null;
  last_transaction_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpenseCategory {
  id: string;
  user_id: string;
  name: string;
  slug: string;
  description: string | null;
  color: string;
  icon: string;
  is_default: boolean;
  is_essential: boolean;
  created_at: string;
}

export interface AllowancePeriod {
  id: string;
  user_id: string;
  frequency: TrackingFrequency;
  amount: number;
  carry_forward_amount: number;
  start_date: string;
  end_date: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AllowanceTransaction {
  id: string;
  user_id: string;
  allowance_period_id: string | null;
  account_id: string;
  entry_type: "allowance" | "additional";
  amount: number;
  received_at: string;
  local_date: string;
  description: string | null;
  created_at: string;
}

export interface Transfer {
  id: string;
  user_id: string;
  from_account_id: string;
  to_account_id: string;
  amount: number;
  transferred_at: string;
  local_date: string;
  description: string | null;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  account_id: string;
  category_id: string | null;
  tx_type: TransactionType;
  direction: "in" | "out";
  amount: number;
  description: string;
  notes: string | null;
  occurred_at: string;
  local_date: string;
  reference_type: string | null;
  reference_id: string | null;
  counterparty_account_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Budget {
  id: string;
  user_id: string;
  category_id: string;
  period_type: TrackingFrequency;
  limit_amount: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UpcomingExpense {
  id: string;
  user_id: string;
  recurring_payment_id: string | null;
  name: string;
  amount: number;
  due_date: string;
  category_id: string | null;
  recurrence: Recurrence;
  status: UpcomingStatus;
  paid_transaction_id: string | null;
  paid_at: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface Person {
  id: string;
  user_id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  created_at: string;
}

export interface Debt {
  id: string;
  user_id: string;
  person_id: string | null;
  person_name: string;
  debt_type: DebtType;
  principal_amount: number;
  remaining_amount: number;
  record_date: string;
  due_date: string | null;
  description: string | null;
  status: DebtStatus;
  affect_account_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DebtPayment {
  id: string;
  user_id: string;
  debt_id: string;
  account_id: string;
  amount: number;
  payment_date: string;
  notes: string | null;
  transaction_id: string | null;
  created_at: string;
}

export interface FoodPrice {
  id: string;
  user_id: string;
  item_name: string;
  price: number;
  unit: string;
  category: string;
  shop: string | null;
  is_sample: boolean;
  last_updated: string;
  created_at: string;
  updated_at: string;
}

export interface FoodRoutine {
  id: string;
  user_id: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface FoodRoutineItem {
  id: string;
  user_id: string;
  routine_id: string;
  food_price_id: string;
  meal_slot: MealSlot;
  quantity: number;
  created_at: string;
}

export interface SavingsGoal {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  is_reserved: boolean;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  notif_type:
    | "daily_limit"
    | "upcoming_payment"
    | "overdue_payment"
    | "low_balance"
    | "shortage_warning"
    | "budget_exceeded"
    | "debt_reminder"
    | "period_end"
    | "info";
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  action_url: string | null;
  dedupe_key: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  user_id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AIMessage {
  id: string;
  user_id: string;
  role: "user" | "assistant";
  content: string;
  source: "llm" | "deterministic";
  created_at: string;
}

