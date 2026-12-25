import { describe, expect, it } from "vitest";
import { computeBudgetRecommendation } from "@/lib/finance/budget-engine";
import type { FinancialSettings } from "@/types/database";

const settings: FinancialSettings = {
  id: "settings",
  user_id: "user",
  tracking_frequency: "weekly",
  next_allowance_date: "2027-01-08",
  carry_forward_enabled: true,
  emergency_reserve: 0,
  daily_transport_estimate: 0,
  daily_university_estimate: 0,
  optional_outing_ratio: 0.25,
  allow_overdraft: false,
  timezone: "Asia/Karachi",
  notify_daily_limit: true,
  notify_upcoming_days: 3,
  notify_low_balance_threshold: 1000,
  notify_shortage_warning: true,
  notify_budget_exceeded: true,
  notify_debt_reminders: true,
  notify_period_end: true,
  created_at: "",
  updated_at: "",
};

function getBudget(overrides: Partial<Parameters<typeof computeBudgetRecommendation>[0]> = {}) {
  return computeBudgetRecommendation({
    today: "2026-12-25",
    totalBalance: 3000,
    availableSpendingMoney: 3000,
    period: null,
    allowanceTransactions: [],
    transactions: [],
    categories: [],
    upcomingExpenses: [],
    debts: [],
    foodPrices: [],
    routineItems: [],
    settings,
    ...overrides,
  });
}

describe("manual allowance planning horizon", () => {
  it("spreads the available balance across the user's chosen number of days", () => {
    const budget = getBudget();

    expect(budget.remainingDays).toBe(15);
    expect(budget.planningEndDate).toBe("2027-01-08");
    expect(budget.recommendedDailyLimit).toBe(200);
  });

  it("counts down toward the saved allowance date", () => {
    const budget = getBudget({ today: "2026-12-26" });

    expect(budget.remainingDays).toBe(14);
    expect(budget.recommendedDailyLimit).toBeCloseTo(214.29, 2);
  });

  it("reserves obligations due before the chosen next allowance date", () => {
    const budget = getBudget({
      availableSpendingMoney: 3000,
      upcomingExpenses: [{
        id: "upcoming",
        user_id: "user",
        recurring_payment_id: null,
        name: "Bill",
        amount: 600,
        due_date: "2027-01-02",
        category_id: null,
        recurrence: "once",
        status: "pending",
        paid_transaction_id: null,
        paid_at: null,
        description: null,
        created_at: "",
        updated_at: "",
      }],
    });

    expect(budget.upcomingObligations).toBe(600);
    expect(budget.spendableBalance).toBe(2400);
    expect(budget.recommendedDailyLimit).toBe(160);
  });
});
