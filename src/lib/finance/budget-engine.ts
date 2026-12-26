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
  spendableAccountIds?: string[];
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
  flexibleDailySpending: number;
  foodBudgetAmount: number;
  foodBudgetLevel: "basic" | "normal" | "comfortable" | "not_affordable" | "not_configured";
  dailyShortfall: number;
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

export interface FoodLevelCosts {
  basic: number | null;
  normal: number | null;
  comfortable: number | null;
}

export function calculateFoodLevelCosts(foodPrices: FoodPrice[], mealsPerDay: number): FoodLevelCosts {
  if (mealsPerDay <= 0) return { basic: null, normal: null, comfortable: null };

  const priceOf = (...names: string[]): number | null => {
    const item = foodPrices.find((food) => {
      const name = food.item_name.toLowerCase().trim();
      return names.some((candidate) => name.includes(candidate));
    });
    return item ? toNumber(item.price) : null;
  };
  const roti = priceOf("roti");
  const paratha = priceOf("paratha");
  const tea = priceOf("tea");
  const egg = priceOf("egg");
  const daal = priceOf("daal", "dal", "vegetable plate", "vegetable");
  const sadaBiryani = priceOf("sada biryani", "plain biryani");
  const chickenBiryani = priceOf("chicken biryani");
  const chickenMeal = priceOf("chicken meal");
  const snack = priceOf("snack");
  const scale = mealsPerDay / 3;

  const basic = paratha !== null && tea !== null && roti !== null && daal !== null
    ? roundMoney((paratha + tea + (daal + 2 * roti) * 2) * scale)
    : null;
  const normal = basic !== null && paratha !== null && tea !== null && daal !== null &&
      roti !== null && egg !== null && chickenBiryani !== null
    ? roundMoney((paratha + egg + tea + daal + 2 * roti + chickenBiryani) * scale)
    : null;
  const comfortable = normal !== null && paratha !== null && egg !== null && tea !== null &&
      chickenBiryani !== null && chickenMeal !== null && roti !== null && snack !== null
    ? roundMoney((paratha + egg + tea + chickenBiryani + chickenMeal + 2 * roti + snack) * scale)
    : null;
  return { basic, normal, comfortable };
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
    expenseTxs
      .filter((t) => t.local_date === today && t.reference_type !== "upcoming_expense")
      .filter((t) => !input.spendableAccountIds || input.spendableAccountIds.includes(t.account_id))
      .reduce((s, t) => s + toNumber(t.amount), 0)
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

  // Today's expenses have already reduced account balances. Add them back to
  // reconstruct today's starting spendable amount before allocating the period.
  const spendableAtStartOfToday = roundMoney(spendableBalance + todaySpending);
  recommendedDailyLimit = roundMoney(Math.max(0, spendableAtStartOfToday) / remainingDays);
  optionalDailyAllowance = roundMoney(Math.max(0, recommendedDailyLimit - essentialDailyAllowance));
  const dailyShortfall = roundMoney(Math.max(0, -rawSpendable));
  isShortfall = rawSpendable < 0;
  const dailyEssentials = roundMoney(estimatedDailyTransportCost + estimatedDailyUniversityCost);
  const dailyFoodCapacity = roundMoney(Math.max(0, recommendedDailyLimit - dailyEssentials));
  const foodLevels = calculateFoodLevelCosts(foodPrices, settings.meals_per_day ?? 3);
  let foodBudgetLevel: BudgetRecommendation["foodBudgetLevel"] = "not_configured";
  let foodBudgetAmount = 0;
  if (foodLevels.basic === null) {
    foodBudgetLevel = "not_configured";
  } else if (dailyFoodCapacity >= (foodLevels.comfortable ?? Number.POSITIVE_INFINITY)) {
    foodBudgetLevel = "comfortable";
    foodBudgetAmount = foodLevels.comfortable ?? 0;
  } else if (dailyFoodCapacity >= (foodLevels.normal ?? Number.POSITIVE_INFINITY)) {
    foodBudgetLevel = "normal";
    foodBudgetAmount = foodLevels.normal ?? 0;
  } else if (dailyFoodCapacity >= foodLevels.basic) {
    foodBudgetLevel = "basic";
    foodBudgetAmount = foodLevels.basic;
  } else {
    foodBudgetLevel = "not_affordable";
    foodBudgetAmount = 0;
  }
  const flexibleDailySpending = foodBudgetLevel === "not_affordable" ||
      (foodBudgetLevel === "not_configured" && (settings.meals_per_day ?? 3) > 0)
    ? 0
    : roundMoney(Math.max(0, dailyFoodCapacity - foodBudgetAmount));

  const remainingTodayAllowance = roundMoney(recommendedDailyLimit - todaySpending);

  // Financial Shortage Prediction
  const projectedEndingBalance = spendableBalance;
  const projectedShortfall = dailyShortfall;

  // Warning Level & Actionable Alerts
  const warnings: string[] = [];
  const recommendations: string[] = [];
  let warningLevel: WarningLevel = "healthy";

  if (rawSpendable < 0) {
    warningLevel = "insufficient";
    warnings.push(`You are short by Rs. ${Math.round(dailyShortfall).toLocaleString("en-PK")} after dues and your emergency reserve.`);
    recommendations.push("Pause non-essential outings and late-night food orders immediately.");
    recommendations.push("Review upcoming expenses or ask for temporary support/additional allowance.");
  } else if (foodBudgetLevel === "not_affordable") {
    warningLevel = "critical";
    if (foodLevels.basic !== null) {
      warnings.push(`You are Rs. ${Math.max(0, Math.round(foodLevels.basic - dailyFoodCapacity))} short per day for basic meals.`);
    }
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

  if (requestedPlanningDate && requestedPlanningDate < today) {
    warnings.push("Your next allowance date has passed. Record the allowance or update the date.");
  }
  if (foodBudgetLevel === "not_configured" && (settings.meals_per_day ?? 3) > 0) {
    recommendations.push("Add food prices in Settings to calculate meal levels.");
  }

  if (upcomingObligations > 0) {
    recommendations.push(
      `Rs. ${Math.round(upcomingObligations).toLocaleString("en-PK")} is reserved for upcoming expenses due on or before ${planningEnd}.`
    );
  }

  // Clear human-readable explanation
  let explanation = "";
  if (availableSpendingMoney <= 0) {
    explanation = "No eligible spending balance is currently available across your active accounts. Add your account balance or record an allowance to generate a daily plan.";
  } else if (warningLevel === "insufficient") {
    explanation = `You have Rs. ${Math.round(availableSpendingMoney).toLocaleString("en-PK")} available across active accounts, but upcoming obligations (Rs. ${Math.round(upcomingObligations).toLocaleString("en-PK")}), reserves (Rs. ${Math.round(emergencyReserve).toLocaleString("en-PK")}), and essential costs exceed it over the next ${remainingDays} day${remainingDays === 1 ? "" : "s"}.`;
  } else {
    explanation = `Rs. ${Math.round(effectivePoolForToday).toLocaleString("en-PK")} is available after dues and your emergency reserve for ${remainingDays} day${remainingDays === 1 ? "" : "s"} (including today).`;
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
    flexibleDailySpending,
    foodBudgetAmount: roundMoney(foodBudgetAmount),
    foodBudgetLevel,
    dailyShortfall,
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

