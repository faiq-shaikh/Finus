import { z } from "zod";

const uuidSchema = z.string().uuid("Invalid identifier.");
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.");
const positiveMoney = z.coerce
  .number({ invalid_type_error: "Enter a valid amount." })
  .finite()
  .positive("Amount must be greater than zero.")
  .max(100_000_000, "Amount is too large.");
const nonNegativeMoney = z.coerce
  .number({ invalid_type_error: "Enter a valid amount." })
  .finite()
  .min(0, "Amount cannot be negative.")
  .max(100_000_000, "Amount is too large.");

export const accountSchema = z.object({
  name: z.string().trim().min(1, "Account name is required.").max(60),
  account_type: z.enum(["cash", "easypaisa", "jazzcash", "bank", "savings", "other"]),
  opening_balance: nonNegativeMoney.default(0),
  is_active: z.boolean().default(true),
  include_in_available: z.boolean().default(true),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#2563eb"),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const accountUpdateSchema = accountSchema.partial().omit({ opening_balance: true }).extend({
  id: uuidSchema,
});

export const transferSchema = z
  .object({
    from_account_id: uuidSchema,
    to_account_id: uuidSchema,
    amount: positiveMoney,
    local_date: dateSchema,
    description: z.string().trim().max(200).optional().nullable(),
  })
  .refine((d) => d.from_account_id !== d.to_account_id, {
    message: "Source and destination accounts must be different.",
    path: ["to_account_id"],
  });

export const expenseSchema = z.object({
  account_id: uuidSchema,
  category_id: uuidSchema,
  amount: positiveMoney,
  description: z.string().trim().min(1, "Description is required.").max(200),
  occurred_at: z.string().optional(),
  local_date: dateSchema,
  notes: z.string().trim().max(500).optional().nullable(),
});

export const expenseUpdateSchema = expenseSchema.extend({
  id: uuidSchema,
});

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required.").max(40),
  description: z.string().trim().max(180).optional().nullable(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#2563eb"),
  is_essential: z.boolean().default(false),
});

export const allowancePeriodSchema = z
  .object({
    frequency: z.enum(["weekly", "monthly"]),
    amount: nonNegativeMoney,
    carry_forward_amount: nonNegativeMoney.default(0),
    start_date: dateSchema,
    end_date: dateSchema,
    description: z.string().trim().max(200).optional().nullable(),
    deposit_account_id: uuidSchema.optional().nullable(),
    record_deposit: z.boolean().default(false),
  })
  .refine((d) => d.end_date >= d.start_date, {
    message: "End date must be on or after start date.",
    path: ["end_date"],
  });

export const additionalAllowanceSchema = z.object({
  allowance_period_id: uuidSchema.optional().nullable(),
  account_id: uuidSchema,
  entry_type: z.enum(["allowance", "additional"]).default("additional"),
  amount: positiveMoney,
  local_date: dateSchema,
  description: z.string().trim().min(1, "Please add a short description.").max(200),
});

export const budgetSchema = z.object({
  category_id: uuidSchema,
  period_type: z.enum(["weekly", "monthly"]),
  limit_amount: positiveMoney,
  is_active: z.boolean().default(true),
});

export const upcomingExpenseSchema = z.object({
  name: z.string().trim().min(1, "Expense name is required.").max(120),
  amount: positiveMoney,
  due_date: dateSchema,
  category_id: uuidSchema.optional().nullable(),
  recurrence: z.enum(["once", "weekly", "monthly", "yearly"]).default("once"),
  description: z.string().trim().max(300).optional().nullable(),
});

export const payUpcomingSchema = z.object({
  upcoming_id: uuidSchema,
  account_id: uuidSchema,
  paid_date: dateSchema,
});

export const debtSchema = z.object({
  person_name: z.string().trim().min(1, "Person's name is required.").max(80),
  debt_type: z.enum(["i_owe", "owed_to_me"]),
  principal_amount: positiveMoney,
  record_date: dateSchema,
  due_date: dateSchema.optional().nullable(),
  description: z.string().trim().max(300).optional().nullable(),
});

export const debtPaymentSchema = z.object({
  debt_id: uuidSchema,
  account_id: uuidSchema,
  amount: positiveMoney,
  payment_date: dateSchema,
  notes: z.string().trim().max(240).optional().nullable(),
});

export const foodPriceSchema = z.object({
  item_name: z.string().trim().min(1, "Food item name is required.").max(80),
  price: nonNegativeMoney,
  unit: z.string().trim().min(1, "Unit is required.").max(40).default("1 item"),
  category: z.string().trim().min(1).max(40).default("Meals"),
  shop: z.string().trim().max(80).optional().nullable(),
  last_updated: dateSchema.optional(),
});

export const foodRoutineItemSchema = z.object({
  routine_id: uuidSchema,
  food_price_id: uuidSchema,
  meal_slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  quantity: z.coerce.number().finite().positive().max(20).default(1),
});

export const savingsGoalSchema = z.object({
  name: z.string().trim().min(1, "Goal name is required.").max(80),
  target_amount: positiveMoney,
  current_amount: nonNegativeMoney.default(0),
  target_date: dateSchema.optional().nullable(),
  is_reserved: z.boolean().default(true),
  description: z.string().trim().max(240).optional().nullable(),
});

export const settingsSchema = z.object({
  tracking_frequency: z.enum(["weekly", "monthly"]),
  next_allowance_date: dateSchema.nullable().optional(),
  carry_forward_enabled: z.boolean(),
  emergency_reserve: nonNegativeMoney,
  daily_transport_estimate: nonNegativeMoney,
  daily_university_estimate: nonNegativeMoney,
  optional_outing_ratio: z.coerce.number().min(0).max(1),
  allow_overdraft: z.boolean(),
  timezone: z.string().trim().min(1).max(60),
  notify_daily_limit: z.boolean(),
  notify_upcoming_days: z.coerce.number().int().min(0).max(30),
  notify_low_balance_threshold: nonNegativeMoney,
  notify_shortage_warning: z.boolean(),
  notify_budget_exceeded: z.boolean(),
  notify_debt_reminders: z.boolean(),
  notify_period_end: z.boolean(),
});

export const aiChatSchema = z.object({
  message: z.string().trim().min(1, "Type a question first.").max(600),
});

