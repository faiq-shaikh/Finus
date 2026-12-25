import type {
  AllowancePeriod,
  AllowanceTransaction,
  Debt,
  ExpenseCategory,
  FinancialSettings,
  FoodPrice,
  FoodRoutineItem,
  Transaction,
  UpcomingExpense,
  WarningLevel,
} from "@/types/database";
import { DEFAULT_EXPENSE_CATEGORY_SLUGS } from "@/lib/constants";
import { daysBetween, roundMoney, toNumber } from "@/lib/utils";

export interface DailyFoodRoutineCost {
  breakfast: number;
  lunch: number;
  dinner: number;
  snack: number;
  totalDailyCost: number;
  itemCount: number;
}

export function calculateDailyFoodRoutineCost(
  routineItems: FoodRoutineItem[],
  foodPrices: FoodPrice[]
): DailyFoodRoutineCost {
  const priceMap = new Map<string, FoodPrice>();
  for (const fp of foodPrices) priceMap.set(fp.id, fp);

  const slots = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };
  let itemCount = 0;

  for (const item of routineItems) {
    const fp = priceMap.get(item.food_price_id);
    if (!fp) continue;
    const cost = toNumber(fp.price) * toNumber(item.quantity);
    slots[item.meal_slot] += cost;
    itemCount += 1;
  }

  const breakfast = roundMoney(slots.breakfast);
  const lunch = roundMoney(slots.lunch);
  const dinner = roundMoney(slots.dinner);
  const snack = roundMoney(slots.snack);

  return {
    breakfast,
    lunch,
    dinner,
    snack,
    totalDailyCost: roundMoney(breakfast + lunch + dinner + snack),
    itemCount,
  };
}

export interface BudgetRecommendationInput {
  today: string; // YYYY-MM-DD
  totalBalance: number;
  availableSpendingMoney: number; // after savings accounts & reserved savings goals
  period: AllowancePeriod | null;
  allowanceTransactions: AllowanceTransaction[];
  transactions: Transaction[];
  categories: ExpenseCategory[];
  upcomingExpenses: UpcomingExpense[];
  debts: Debt[];
  foodPrices: FoodPrice[];
  routineItems: FoodRoutineItem[];
  settings: FinancialSettings;
}

export interface BudgetRecommendation {
  // Core numbers
  currentTotalBalance: number;
  availableSpendingMoney: number;
  upcomingObligations: number;
  overdueObligations: number;
  unpaidDebtsIOwe: number;
  unpaidDebtsOwedToMe: number;
  emergencyReserve: number;
  spendableBalance: number;

  // Period breakdown
  periodStart: string;
  periodEnd: string;
  planningEndDate: string;
  totalDaysInPeriod: number;
  daysElapsed: number;
  remainingDays: number; // includes today (>= 1)
  originalAllowance: number;
  carryForwardAmount: number;
  additionalAllowance: number;
  periodExpenses: number;
  remainingAllowance: number;

  // Daily realistic budget
  recommendedDailyLimit: number;
  essentialDailyAllowance: number;
  optionalDailyAllowance: number;
  estimatedDailyFoodCost: number;
  foodCostSource: "routine" | "historical" | "fallback";
  estimatedDailyUniversityCost: number;
  estimatedDailyTransportCost: number;
  avgHistoricalDailySpend: number;
  todaySpending: number;
  remainingTodayAllowance: number;

  // Category snapshots (current period)
  foodSpendingPeriod: number;
  outingSpendingPeriod: number;
  lateNightSpendingPeriod: number;
  universitySpendingPeriod: number;
  otherSpendingPeriod: number;

  // Shortage prediction
  projectedEndingBalance: number;
  projectedShortfall: number;
  essentialNeededForRemainingDays: number;
  warningLevel: WarningLevel;
  warnings: string[];
  explanation: string;
  recommendations: string[];
  isShortfall: boolean;
}

function getDefaultPeriodDates(today: string, frequency: "weekly" | "monthly"): { start: string; end: string } {
  const [y, m, d] = today.split("-").map(Number);
  if (frequency === "weekly") {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const day = dt.getUTCDay(); // 0=Sun
    const diffToMon = (day + 6) % 7;
    const startDt = new Date(Date.UTC(y, m - 1, d - diffToMon));
    const endDt = new Date(Date.UTC(startDt.getUTCFullYear(), startDt.getUTCMonth(), startDt.getUTCDate() + 6));
    return {
      start: startDt.toISOString().slice(0, 10),
      end: endDt.toISOString().slice(0, 10),
    };
  }
  const startDt = new Date(Date.UTC(y, m - 1, 1));
  const endDt = new Date(Date.UTC(y, m, 0));
  return {
    start: startDt.toISOString().slice(0, 10),
    end: endDt.toISOString().slice(0, 10),
  };
}

/**
 * Deterministic, realistic daily spending limit and financial shortage engine.
 * NEVER fabricates affordability when essentials exceed spendable funds.
 */
export function computeBudgetRecommendation(input: BudgetRecommendationInput): BudgetRecommendation {
  const {
    today,
    totalBalance,
    availableSpendingMoney,
    period,
    allowanceTransactions,
    transactions,
    categories,
    upcomingExpenses,
    debts,
    foodPrices,
    routineItems,
    settings,
  } = input;

  const fallbackDates = getDefaultPeriodDates(today, settings.tracking_frequency);
  const periodStart = period?.start_date ?? fallbackDates.start;
  const periodEnd = period?.end_date ?? fallbackDates.end;

  const totalDaysInPeriod = Math.max(1, daysBetween(periodStart, periodEnd) + 1);
  const rawElapsed = daysBetween(periodStart, today) + 1;
  const daysElapsed = Math.min(totalDaysInPeriod, Math.max(1, rawElapsed));
  const naturalRemainingDays = Math.max(1, daysBetween(today, periodEnd) + 1);
  const requestedPlanningDate = settings.next_allowance_date;
  const requestedPlanningDays = requestedPlanningDate
    ? daysBetween(today, requestedPlanningDate) + 1
    : null;
  const remainingDays =
    typeof requestedPlanningDays === "number" && Number.isInteger(requestedPlanningDays)
      ? Math.min(365, Math.max(1, requestedPlanningDays))
      : naturalRemainingDays;
  const planningEnd = new Date(Date.parse(`${today}T00:00:00Z`) + (remainingDays - 1) * 86_400_000)
    .toISOString()
    .slice(0, 10);

  // Category slug lookup
  const catById = new Map<string, ExpenseCategory>();
  for (const c of categories) catById.set(c.id, c);

  // Allowance vs Additional Money (strictly separated; never counts carry-forward as new allowance)
  const originalAllowance = roundMoney(toNumber(period?.amount ?? 0));
  const carryForwardAmount = roundMoney(toNumber(period?.carry_forward_amount ?? 0));
  const additionalAllowance = roundMoney(
    allowanceTransactions
      .filter(
        (a) =>
          a.entry_type === "additional" &&
          a.local_date >= periodStart &&
          a.local_date <= periodEnd
      )
      .reduce((s, a) => s + toNumber(a.amount), 0)
  );

  // Only real `expense` transactions count as spending (transfers and debt repayments excluded)
  const expenseTxs = transactions.filter((t) => t.tx_type === "expense");
  const periodExpenseTxs = expenseTxs.filter(
    (t) => t.local_date >= periodStart && t.local_date <= periodEnd
  );

  const periodExpenses = roundMoney(periodExpenseTxs.reduce((s, t) => s + toNumber(t.amount), 0));
  const todaySpending = roundMoney(
    expenseTxs.filter((t) => t.local_date === today).reduce((s, t) => s + toNumber(t.amount), 0)
  );

  // Category breakdown for current period
  let foodSpendingPeriod = 0;
  let outingSpendingPeriod = 0;
  let lateNightSpendingPeriod = 0;
  let universitySpendingPeriod = 0;
  let otherSpendingPeriod = 0;

  for (const tx of periodExpenseTxs) {
    const slug = tx.category_id ? catById.get(tx.category_id)?.slug : undefined;
    const amt = toNumber(tx.amount);
    if (slug === DEFAULT_EXPENSE_CATEGORY_SLUGS.FOOD) foodSpendingPeriod += amt;
    else if (slug === DEFAULT_EXPENSE_CATEGORY_SLUGS.OUTING) outingSpendingPeriod += amt;
    else if (slug === DEFAULT_EXPENSE_CATEGORY_SLUGS.LATE_NIGHT) lateNightSpendingPeriod += amt;
    else if (slug === DEFAULT_EXPENSE_CATEGORY_SLUGS.UNIVERSITY) universitySpendingPeriod += amt;
    else otherSpendingPeriod += amt;
  }

  // Last 30 days historical averages for smarter estimation
  const thirtyDaysAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 29 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const recentExpenses = expenseTxs.filter((t) => t.local_date >= thirtyDaysAgo && t.local_date <= today);
  const distinctRecentDays = Math.max(
    1,
    Math.min(30, new Set(recentExpenses.map((t) => t.local_date)).size || 1)
  );

  const recentTotal = recentExpenses.reduce((s, t) => s + toNumber(t.amount), 0);
  const avgHistoricalDailySpend = recentExpenses.length > 0 ? roundMoney(recentTotal / distinctRecentDays) : 0;

  const recentFood = recentExpenses
    .filter((t) => t.category_id && catById.get(t.category_id)?.slug === DEFAULT_EXPENSE_CATEGORY_SLUGS.FOOD)
    .reduce((s, t) => s + toNumber(t.amount), 0);
  const recentFoodDays = Math.max(
    1,
    new Set(
      recentExpenses
        .filter((t) => t.category_id && catById.get(t.category_id)?.slug === DEFAULT_EXPENSE_CATEGORY_SLUGS.FOOD)
        .map((t) => t.local_date)
    ).size
  );

  const recentUniversity = recentExpenses
    .filter((t) => t.category_id && catById.get(t.category_id)?.slug === DEFAULT_EXPENSE_CATEGORY_SLUGS.UNIVERSITY)
    .reduce((s, t) => s + toNumber(t.amount), 0);

  // Upcoming obligations (pending within current period or overdue)
  const pendingUpcoming = upcomingExpenses.filter((u) => u.status === "pending");
  const obligationsInScope = pendingUpcoming.filter((u) => u.due_date <= planningEnd);
  const upcomingObligations = roundMoney(obligationsInScope.reduce((s, u) => s + toNumber(u.amount), 0));
  const overdueObligations = roundMoney(
    pendingUpcoming.filter((u) => u.due_date < today).reduce((s, u) => s + toNumber(u.amount), 0)
  );

  // Debts — NEVER count `owed_to_me` as available cash
  const unpaidDebtsIOwe = roundMoney(
    debts
      .filter((d) => d.debt_type === "i_owe" && d.status !== "paid")
      .reduce((s, d) => s + toNumber(d.remaining_amount), 0)
  );
  const unpaidDebtsOwedToMe = roundMoney(
    debts
      .filter((d) => d.debt_type === "owed_to_me" && d.status !== "paid")
      .reduce((s, d) => s + toNumber(d.remaining_amount), 0)
  );
  const debtsDueInPeriod = roundMoney(
    debts
      .filter(
        (d) =>
          d.debt_type === "i_owe" &&
          d.status !== "paid" &&
          d.due_date &&
          d.due_date <= planningEnd
      )
      .reduce((s, d) => s + toNumber(d.remaining_amount), 0)
  );

  const emergencyReserve = roundMoney(toNumber(settings.emergency_reserve));

  // Core Formula:
  // Spendable Balance = Available Spending Money - Upcoming Obligations - Debts Due - Emergency Reserve
  const rawSpendable = availableSpendingMoney - upcomingObligations - debtsDueInPeriod - emergencyReserve;
  const spendableBalance = roundMoney(rawSpendable);

  // Estimate essential daily food cost from Food Routine > Historical Food > 0
  const routineCost = calculateDailyFoodRoutineCost(routineItems, foodPrices);
  let estimatedDailyFoodCost = 0;
  let foodCostSource: "routine" | "historical" | "fallback" = "fallback";

  if (routineCost.totalDailyCost > 0) {
    estimatedDailyFoodCost = routineCost.totalDailyCost;
    foodCostSource = "routine";
  } else if (recentFood > 0) {
    estimatedDailyFoodCost = roundMoney(recentFood / recentFoodDays);
    foodCostSource = "historical";
  }

  const estimatedDailyTransportCost = roundMoney(toNumber(settings.daily_transport_estimate));
  const configuredUni = roundMoney(toNumber(settings.daily_university_estimate));
  const historicalUniDaily = recentUniversity > 0 ? roundMoney(recentUniversity / Math.max(daysElapsed, 7)) : 0;
  const estimatedDailyUniversityCost = configuredUni > 0 ? configuredUni : historicalUniDaily;

  const essentialDailyAllowance = roundMoney(
    estimatedDailyFoodCost + estimatedDailyTransportCost + estimatedDailyUniversityCost
  );

  // Remaining allowance calculation (separate from account balance)
  const totalPeriodPool = originalAllowance + carryForwardAmount + additionalAllowance;
  const remainingAllowance = roundMoney(totalPeriodPool - periodExpenses);

  // Realistic daily budget calculation
  // Note: Include today's already-spent money when computing the daily limit target for today
  // so recording lunch doesn't shrink the stated "today's limit" artificially after the fact,
  // while future remaining days stay properly balanced.
  const effectivePoolForToday = Math.max(0, spendableBalance);
  const essentialNeededForRemainingDays = roundMoney(essentialDailyAllowance * remainingDays);

  let recommendedDailyLimit = 0;
  let optionalDailyAllowance = 0;
  let isShortfall = false;

  if (effectivePoolForToday <= 0) {
    recommendedDailyLimit = 0;
    optionalDailyAllowance = 0;
    isShortfall = essentialNeededForRemainingDays > 0 || rawSpendable < 0;
  } else if (essentialDailyAllowance > 0) {
    const surplusAfterEssentials = effectivePoolForToday - essentialNeededForRemainingDays;
    if (surplusAfterEssentials >= 0) {
      const outingRatio = Math.min(1, Math.max(0, toNumber(settings.optional_outing_ratio || 0.25)));
      // Keep a slight cushion instead of encouraging burning 100% of surplus immediately
      const allocatedSurplusDaily = (surplusAfterEssentials / remainingDays) * Math.max(0.5, 1 - outingRatio * 0.25);
      optionalDailyAllowance = roundMoney(allocatedSurplusDaily);
      recommendedDailyLimit = roundMoney(essentialDailyAllowance + optionalDailyAllowance);
    } else {
      // Honest shortfall: essentials exceed spendable funds
      isShortfall = true;
      recommendedDailyLimit = roundMoney(effectivePoolForToday / remainingDays);
      optionalDailyAllowance = 0;
    }
  } else {
    // No food routine or history yet: conservative split of spendable balance
    const flatDaily = effectivePoolForToday / remainingDays;
    optionalDailyAllowance = roundMoney(flatDaily * 0.3);
    recommendedDailyLimit = roundMoney(flatDaily);
  }

  const remainingTodayAllowance = roundMoney(recommendedDailyLimit - todaySpending);

  // Financial Shortage Prediction
  const paceDaily =
    avgHistoricalDailySpend > 0
      ? Math.max(essentialDailyAllowance, avgHistoricalDailySpend)
      : essentialDailyAllowance > 0
      ? essentialDailyAllowance
      : periodExpenses > 0
      ? periodExpenses / daysElapsed
      : 0;

  // Remaining future days excluding today's already-counted expenses
  const expectedRemainingExpenses = roundMoney(
    paceDaily * Math.max(0, remainingDays - 1) + Math.max(0, paceDaily - todaySpending)
  );
  const projectedEndingBalance = roundMoney(
    availableSpendingMoney - upcomingObligations - debtsDueInPeriod - expectedRemainingExpenses
  );
  const projectedShortfall = projectedEndingBalance < 0 ? roundMoney(Math.abs(projectedEndingBalance)) : 0;

  // Warning Level & Actionable Alerts
  const warnings: string[] = [];
  const recommendations: string[] = [];
  let warningLevel: WarningLevel = "healthy";

  const pctSpent = totalPeriodPool > 0 ? Math.round((periodExpenses / totalPeriodPool) * 100) : 0;
  const pctElapsed = Math.round((daysElapsed / totalDaysInPeriod) * 100);

  if (rawSpendable < 0 || (essentialDailyAllowance > 0 && essentialNeededForRemainingDays > effectivePoolForToday)) {
    warningLevel = "insufficient";
    const gap = roundMoney(Math.max(Math.abs(Math.min(0, rawSpendable)), essentialNeededForRemainingDays - effectivePoolForToday));
    warnings.push(
      `Essential expenses and obligations exceed your available spending money by Rs. ${Math.round(gap).toLocaleString("en-PK")}.`
    );
    recommendations.push("Pause non-essential outings and late-night food orders immediately.");
    recommendations.push("Review upcoming expenses or ask for temporary support/additional allowance.");
  } else if (projectedEndingBalance < 0) {
    warningLevel = "critical";
    warnings.push(
      `At your current spending rate, you may run short by Rs. ${Math.round(projectedShortfall).toLocaleString("en-PK")} before ${planningEnd}.`
    );
    recommendations.push(
      `Try keeping daily spending under Rs. ${Math.round(recommendedDailyLimit).toLocaleString("en-PK")} for the next ${remainingDays} day${remainingDays === 1 ? "" : "s"}.`
    );
  } else if (totalPeriodPool > 0 && pctSpent > pctElapsed + 15) {
    warningLevel = "caution";
    warnings.push(
      `You've spent ${pctSpent}% of your ${period?.frequency ?? settings.tracking_frequency} allowance, while ${pctElapsed}% of the period has passed.`
    );
    recommendations.push("Slow down optional spending over the next few days to stay on track.");
  } else if (projectedEndingBalance < emergencyReserve) {
    warningLevel = "caution";
    warnings.push("Your projected ending balance dips into your emergency reserve.");
  }

  if (overdueObligations > 0) {
    warnings.push(`You have Rs. ${Math.round(overdueObligations).toLocaleString("en-PK")} in overdue upcoming expenses.`);
  }

  if (todaySpending > recommendedDailyLimit && recommendedDailyLimit > 0) {
    warnings.push(
      `Today's spending (Rs. ${Math.round(todaySpending).toLocaleString("en-PK")}) exceeded your recommended limit (Rs. ${Math.round(recommendedDailyLimit).toLocaleString("en-PK")}).`
    );
  }

  if (lateNightSpendingPeriod > 0 && periodExpenses > 0 && lateNightSpendingPeriod / periodExpenses > 0.18) {
    recommendations.push(
      `Late-night food accounts for ${Math.round((lateNightSpendingPeriod / periodExpenses) * 100)}% of your spending this period — cutting it in half saves Rs. ${Math.round(lateNightSpendingPeriod / 2).toLocaleString("en-PK")}.`
    );
  }

  if (foodCostSource === "fallback") {
    recommendations.push("Set up your Food Price Database and Daily Food Routine for more accurate daily limits.");
  }

  if (upcomingObligations > 0) {
    recommendations.push(
      `Rs. ${Math.round(upcomingObligations).toLocaleString("en-PK")} is reserved for upcoming expenses due on or before ${periodEnd}.`
    );
  }

  // Clear human-readable explanation
  let explanation = "";
  if (availableSpendingMoney <= 0) {
    explanation = "No eligible spending balance is currently available across your active accounts. Add your account balance or record an allowance to generate a daily plan.";
  } else if (warningLevel === "insufficient") {
    explanation = `You have Rs. ${Math.round(availableSpendingMoney).toLocaleString("en-PK")} available across active accounts, but upcoming obligations (Rs. ${Math.round(upcomingObligations).toLocaleString("en-PK")}), reserves (Rs. ${Math.round(emergencyReserve).toLocaleString("en-PK")}), and essential costs exceed it over the next ${remainingDays} day${remainingDays === 1 ? "" : "s"}.`;
  } else if (foodCostSource === "routine") {
    explanation = `You have Rs. ${Math.round(effectivePoolForToday).toLocaleString("en-PK")} spendable for the next ${remainingDays} day${remainingDays === 1 ? "" : "s"} (after reserves and upcoming obligations). Based on your daily food routine (Rs. ${Math.round(estimatedDailyFoodCost).toLocaleString("en-PK")}/day), your realistic daily limit is Rs. ${Math.round(recommendedDailyLimit).toLocaleString("en-PK")}.`;
  } else if (foodCostSource === "historical") {
    explanation = `You have Rs. ${Math.round(effectivePoolForToday).toLocaleString("en-PK")} spendable for the next ${remainingDays} day${remainingDays === 1 ? "" : "s"}. Using your recent food spending average (Rs. ${Math.round(estimatedDailyFoodCost).toLocaleString("en-PK")}/day), your recommended daily limit is Rs. ${Math.round(recommendedDailyLimit).toLocaleString("en-PK")}.`;
  } else {
    explanation = `You have Rs. ${Math.round(effectivePoolForToday).toLocaleString("en-PK")} spendable for the next ${remainingDays} day${remainingDays === 1 ? "" : "s"}. Add items to your Food Price Database so this limit reflects your actual meal costs.`;
  }

  return {
    currentTotalBalance: roundMoney(totalBalance),
    availableSpendingMoney: roundMoney(availableSpendingMoney),
    upcomingObligations,
    overdueObligations,
    unpaidDebtsIOwe,
    unpaidDebtsOwedToMe,
    emergencyReserve,
    spendableBalance,
    periodStart,
    periodEnd,
    planningEndDate: planningEnd,
    totalDaysInPeriod,
    daysElapsed,
    remainingDays,
    originalAllowance,
    carryForwardAmount,
    additionalAllowance,
    periodExpenses,
    remainingAllowance,
    recommendedDailyLimit,
    essentialDailyAllowance,
    optionalDailyAllowance,
    estimatedDailyFoodCost,
    foodCostSource,
    estimatedDailyUniversityCost,
    estimatedDailyTransportCost,
    avgHistoricalDailySpend,
    todaySpending,
    remainingTodayAllowance,
    foodSpendingPeriod: roundMoney(foodSpendingPeriod),
    outingSpendingPeriod: roundMoney(outingSpendingPeriod),
    lateNightSpendingPeriod: roundMoney(lateNightSpendingPeriod),
    universitySpendingPeriod: roundMoney(universitySpendingPeriod),
    otherSpendingPeriod: roundMoney(otherSpendingPeriod),
    projectedEndingBalance,
    projectedShortfall,
    essentialNeededForRemainingDays,
    warningLevel,
    warnings,
    explanation,
    recommendations,
    isShortfall,
  };
}

