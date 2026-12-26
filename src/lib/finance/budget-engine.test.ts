import { describe, expect, it } from "vitest";
import { calculateFoodLevelCosts, computeBudgetRecommendation } from "@/lib/finance/budget-engine";
import type { FinancialSettings, FoodPrice, Transaction } from "@/types/database";

const settings: FinancialSettings = {
  id: "settings",
  user_id: "user",
  tracking_frequency: "weekly",
  next_allowance_date: "2027-01-08",
  meals_per_day: 3,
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

  it("reconstructs today's starting balance from ordinary expenses only", () => {
    const ordinary: Transaction = {
      id:"ordinary", user_id:"user", account_id:"account", category_id:null, tx_type:"expense",
      direction:"out", amount:100, description:"Lunch", notes:null, occurred_at:"", local_date:"2026-12-25",
      reference_type:null, reference_id:null, counterparty_account_id:null, created_at:"", updated_at:"",
    };
    const duePayment: Transaction = { ...ordinary, id:"due", amount:600, reference_type:"upcoming_expense" };
    const budget = getBudget({
      availableSpendingMoney:2_300,
      transactions:[ordinary,duePayment],
    });
    expect(budget.todaySpending).toBe(100);
    expect(budget.recommendedDailyLimit).toBe(160);
  });

  it("does not add back spending from excluded savings accounts", () => {
    const savingsExpense: Transaction = {
      id:"savings-expense", user_id:"user", account_id:"savings", category_id:null,
      tx_type:"expense", direction:"out", amount:700, description:"Savings purchase", notes:null,
      occurred_at:"", local_date:"2026-12-25", reference_type:null, reference_id:null,
      counterparty_account_id:null, created_at:"", updated_at:"",
    };
    const budget = getBudget({
      availableSpendingMoney:2_300,
      spendableAccountIds:["eligible"],
      transactions:[savingsExpense],
    });
    expect(budget.todaySpending).toBe(0);
    expect(budget.recommendedDailyLimit).toBeCloseTo(153.33,2);
  });
});

describe("saved-price food levels", () => {
  const prices = [
    ["Roti",30],["Paratha",60],["Tea",60],["Egg",40],["Daal or vegetable plate",150],
    ["Sada biryani",130],["Chicken biryani",260],["Chicken meal without roti",350],["Snack",100],
  ].map(([item_name,price],index) => ({
    id:String(index), user_id:"user", item_name:String(item_name), price:Number(price), unit:"1 item",
    category:"Meals", shop:null, is_sample:true, last_updated:"", created_at:"", updated_at:"",
  })) as FoodPrice[];

  it("uses the saved prices to calculate the planned meal level costs", () => {
    expect(calculateFoodLevelCosts(prices,3)).toEqual({ basic:540, normal:630, comfortable:930 });
  });

  it("does not fabricate a food level when meals are covered elsewhere or prices are missing", () => {
    expect(calculateFoodLevelCosts(prices,0).basic).toBeNull();
    expect(calculateFoodLevelCosts([],3).basic).toBeNull();
  });
});
