import type { BudgetRecommendation } from "@/lib/finance/budget-engine";
import type { MonthSummary, WeekSummary } from "@/lib/finance/history";
import { formatPKR, roundMoney } from "@/lib/utils";

export interface FinancialAssistantContext {
  today: string;
  budget: BudgetRecommendation;
  currentMonth: MonthSummary | null;
  previousMonth: MonthSummary | null;
  currentWeek: WeekSummary | null;
  previousWeek: WeekSummary | null;
  accountNames: Array<{ name: string; type: string; balance: number }>;
  upcomingCount: number;
  dailyFoodRoutineCost: number;
}

/**
 * Deterministic grounded responder that answers student questions using strictly
 * validated application numbers. Used both as a fallback when no AI API key is
 * configured and as the authoritative numeric grounding passed to the LLM.
 */
export function buildDeterministicAnswer(question: string, ctx: FinancialAssistantContext): string {
  const q = question.toLowerCase();
  const b = ctx.budget;

  // Affordability check: "can I afford something worth Rs. 2,000?"
  const affordMatch = q.match(/(?:afford|buy|spend)\D{0,20}(?:rs\.?\s*|pkr\s*)?(\d[\d,]*(?:\.\d+)?)/i);
  if (q.includes("afford") && affordMatch) {
    const itemCost = Number(affordMatch[1].replace(/,/g, ""));
    if (Number.isFinite(itemCost) && itemCost > 0) {
      const afterPurchase = roundMoney(b.spendableBalance - itemCost);
      const afterEssentials = roundMoney(afterPurchase - b.essentialNeededForRemainingDays);
      if (afterPurchase < 0) {
        return `No, buying something for ${formatPKR(itemCost)} would exceed your spendable balance (${formatPKR(b.spendableBalance)}) after reserving upcoming expenses and your emergency reserve by ${formatPKR(Math.abs(afterPurchase))}.`;
      }
      if (afterEssentials < 0) {
        return `Tight fit — you technically have ${formatPKR(b.spendableBalance)} spendable, so ${formatPKR(itemCost)} leaves ${formatPKR(afterPurchase)}. However, your estimated essentials for the remaining ${b.remainingDays} days need ${formatPKR(b.essentialNeededForRemainingDays)}, leaving a shortfall of ${formatPKR(Math.abs(afterEssentials))}.`;
      }
      const newDaily = roundMoney(afterPurchase / Math.max(1, b.remainingDays));
      return `Yes, you can afford ${formatPKR(itemCost)}. After this purchase, your spendable balance will be ${formatPKR(afterPurchase)} for the remaining ${b.remainingDays} days (~${formatPKR(newDaily)}/day), and your estimated essentials (${formatPKR(b.essentialNeededForRemainingDays)}) stay covered.`;
    }
  }

  // Daily spending limit
  if (q.includes("today") || q.includes("daily limit") || q.includes("spend today")) {
    return `Your recommended daily spending limit is ${formatPKR(b.recommendedDailyLimit)} (Essential: ${formatPKR(b.essentialDailyAllowance)}, Optional: ${formatPKR(b.optionalDailyAllowance)}). You have spent ${formatPKR(b.todaySpending)} today, leaving ${formatPKR(b.remainingTodayAllowance)} for the rest of the day.\n\n${b.explanation}`;
  }

  // Will allowance last?
  if (q.includes("last") || q.includes("run out") || q.includes("shortage") || q.includes("enough")) {
    if (b.warningLevel === "insufficient") {
      return `At the moment, essentials and obligations exceed your available spending money (${formatPKR(b.availableSpendingMoney)}). Upcoming obligations total ${formatPKR(b.upcomingObligations)} and your emergency reserve is ${formatPKR(b.emergencyReserve)}. Pause non-essential outings and late-night food immediately.`;
    }
    if (b.projectedEndingBalance < 0) {
      return `At your current spending rate, your allowance is projected to fall short by ${formatPKR(b.projectedShortfall)} before ${b.planningEndDate}. Try staying under ${formatPKR(b.recommendedDailyLimit)}/day for the next ${b.remainingDays} days.`;
    }
    return `Yes, your current plan looks sustainable through ${b.planningEndDate}. Your projected ending balance is ${formatPKR(b.projectedEndingBalance)} with ${b.remainingDays} day${b.remainingDays === 1 ? "" : "s"} remaining, keeping upcoming obligations (${formatPKR(b.upcomingObligations)}) reserved.`;
  }

  // Late-night food
  if (q.includes("late night") || q.includes("late-night")) {
    const monthLate = ctx.currentMonth?.categoryBreakdown.find((c) => c.slug === "late-night-food")?.amount ?? 0;
    const pct = ctx.currentMonth && ctx.currentMonth.totalExpenses > 0
      ? Math.round((monthLate / ctx.currentMonth.totalExpenses) * 100)
      : 0;
    return `You spent ${formatPKR(b.lateNightSpendingPeriod)} on Late Night Food in your current allowance period, and ${formatPKR(monthLate)} so far in ${ctx.currentMonth?.label ?? "this month"} (${pct}% of monthly expenses). Cutting late-night orders in half would save about ${formatPKR(monthLate / 2)} this month.`;
  }

  // Regular food
  if (q.includes("food")) {
    const monthFood = ctx.currentMonth?.categoryBreakdown.find((c) => c.slug === "food")?.amount ?? 0;
    const routineNote = ctx.dailyFoodRoutineCost > 0
      ? ` Your saved Daily Food Routine costs ${formatPKR(ctx.dailyFoodRoutineCost)}/day.`
      : " You have not set up a Daily Food Routine yet.";
    return `You spent ${formatPKR(b.foodSpendingPeriod)} on regular Food during this allowance period, and ${formatPKR(monthFood)} in ${ctx.currentMonth?.label ?? "this month"}.${routineNote}`;
  }

  // Top / highest category
  if (q.includes("most") || q.includes("highest") || q.includes("category") || q.includes("where")) {
    const top = ctx.currentMonth?.highestCategory;
    if (!top) return "No expenses are recorded for this month yet, so there is no top spending category yet.";
    return `Your highest spending category in ${ctx.currentMonth?.label} is ${top.name} at ${formatPKR(top.amount)} (${top.percentage}% of total monthly expenses across ${top.count} transaction${top.count === 1 ? "" : "s"}).`;
  }

  // Week-over-week comparison
  if (q.includes("compare") || q.includes("last week") || q.includes("previous week")) {
    const cw = ctx.currentWeek;
    const pw = ctx.previousWeek;
    if (!cw || !pw) {
      return `This week (${cw?.rangeLabel ?? "current"}): ${formatPKR(cw?.totalExpenses ?? 0)} spent. Previous week data is not available yet for comparison.`;
    }
    const diff = roundMoney(cw.totalExpenses - pw.totalExpenses);
    const pct = pw.totalExpenses > 0 ? Math.round((diff / pw.totalExpenses) * 100) : 0;
    const trend = diff > 0 ? `${pct}% higher` : diff < 0 ? `${Math.abs(pct)}% lower` : "the same";
    return `Week comparison:\n• ${cw.rangeLabel}: ${formatPKR(cw.totalExpenses)}\n• ${pw.rangeLabel}: ${formatPKR(pw.totalExpenses)}\nYour spending is ${trend} (${diff >= 0 ? "+" : ""}${formatPKR(diff)}).`;
  }

  // Debts
  if (q.includes("owe") || q.includes("debt") || q.includes("friend")) {
    return `Debt summary:\n• Total I Owe: ${formatPKR(b.unpaidDebtsIOwe)}\n• Total Owed to Me: ${formatPKR(b.unpaidDebtsOwedToMe)} (not counted as available cash until repaid).`;
  }

  // Save more / reduce
  if (q.includes("save") || q.includes("reduce") || q.includes("cut")) {
    const tips: string[] = [];
    if (b.lateNightSpendingPeriod > 0) {
      tips.push(`Late Night Food (${formatPKR(b.lateNightSpendingPeriod)} this period) is the easiest optional expense to trim.`);
    }
    if (b.outingSpendingPeriod > 0) {
      tips.push(`Outings (${formatPKR(b.outingSpendingPeriod)} this period) could be capped weekly.`);
    }
    if (tips.length === 0) {
      tips.push("Keep logging daily expenses so I can spot which optional category offers the biggest savings.");
    }
    return `To save more money this period (projected ending balance: ${formatPKR(b.projectedEndingBalance)}):\n• ${tips.join("\n• ")}\n• Target daily spending: ${formatPKR(b.recommendedDailyLimit)}.`;
  }

  // Default executive snapshot
  const accountsLine = ctx.accountNames
    .map((a) => `${a.name}: ${formatPKR(a.balance)}`)
    .join(", ");

  return [
    `Here is your current financial snapshot (${ctx.today}):`,
    `• Total Money: ${formatPKR(b.currentTotalBalance)}${accountsLine ? ` (${accountsLine})` : ""}`,
    `• Available Spending Money: ${formatPKR(b.availableSpendingMoney)}`,
    `• Recommended Daily Limit: ${formatPKR(b.recommendedDailyLimit)} (Spent today: ${formatPKR(b.todaySpending)})`,
    `• Remaining Allowance: ${formatPKR(b.remainingAllowance)} across ${b.remainingDays} days left`,
    `• Upcoming Obligations Reserved: ${formatPKR(b.upcomingObligations)} (${ctx.upcomingCount} pending)`,
    `• Status: ${b.warningLevel.toUpperCase()} — Projected ending balance: ${formatPKR(b.projectedEndingBalance)}`,
  ].join("\n");
}

/**
 * Server-side AI assistant call. Sends only the minimal aggregated financial summary
 * (never raw DB credentials, emails, or other users' data).
 * Falls back cleanly to deterministic grounded responses when AI_API_KEY is absent or fails.
 */
export async function generateAssistantReply(
  question: string,
  ctx: FinancialAssistantContext
): Promise<{ content: string; source: "llm" | "deterministic" }> {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) {
    return { content: buildDeterministicAnswer(question, ctx), source: "deterministic" };
  }

  const baseUrl = (process.env.AI_API_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  const model = process.env.AI_MODEL || "gpt-4o-mini";

  // Minimal privacy-respecting summary (no PII, no raw account IDs)
  const minimalSummary = {
    today: ctx.today,
    currency: "PKR",
    totalBalance: ctx.budget.currentTotalBalance,
    availableSpendingMoney: ctx.budget.availableSpendingMoney,
    spendableBalance: ctx.budget.spendableBalance,
    emergencyReserve: ctx.budget.emergencyReserve,
    upcomingObligations: ctx.budget.upcomingObligations,
    unpaidDebtsIOwe: ctx.budget.unpaidDebtsIOwe,
    unpaidDebtsOwedToMe: ctx.budget.unpaidDebtsOwedToMe,
    periodStart: ctx.budget.periodStart,
    periodEnd: ctx.budget.periodEnd,
    planningEndDate: ctx.budget.planningEndDate,
    remainingDays: ctx.budget.remainingDays,
    originalAllowance: ctx.budget.originalAllowance,
    additionalAllowance: ctx.budget.additionalAllowance,
    periodExpenses: ctx.budget.periodExpenses,
    remainingAllowance: ctx.budget.remainingAllowance,
    recommendedDailyLimit: ctx.budget.recommendedDailyLimit,
    essentialDailyAllowance: ctx.budget.essentialDailyAllowance,
    optionalDailyAllowance: ctx.budget.optionalDailyAllowance,
    todaySpending: ctx.budget.todaySpending,
    dailyFoodRoutineCost: ctx.dailyFoodRoutineCost,
    projectedEndingBalance: ctx.budget.projectedEndingBalance,
    warningLevel: ctx.budget.warningLevel,
    categoryTotalsPeriod: {
      food: ctx.budget.foodSpendingPeriod,
      outing: ctx.budget.outingSpendingPeriod,
      lateNightFood: ctx.budget.lateNightSpendingPeriod,
      university: ctx.budget.universitySpendingPeriod,
      other: ctx.budget.otherSpendingPeriod,
    },
    currentMonthExpenses: ctx.currentMonth?.totalExpenses ?? 0,
    previousMonthExpenses: ctx.previousMonth?.totalExpenses ?? 0,
    currentWeekExpenses: ctx.currentWeek?.totalExpenses ?? 0,
    previousWeekExpenses: ctx.previousWeek?.totalExpenses ?? 0,
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 400,
        messages: [
          {
            role: "system",
            content:
              "You are Finus AI, a concise personal finance assistant using Pakistani Rupees (Rs.). " +
              "NEVER invent numbers or do arithmetic differently from the provided JSON summary. " +
              "Always cite exact Rs. figures from the summary, explain recommendations practically for a university student, and keep answers brief and clear. " +
              "Money owed to the student is NOT available cash until repaid.",
          },
          {
            role: "system",
            content: `Verified financial summary JSON: ${JSON.stringify(minimalSummary)}`,
          },
          {
            role: "user",
            content: question,
          },
        ],
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!response.ok) {
      return { content: buildDeterministicAnswer(question, ctx), source: "deterministic" };
    }

    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text === "string" && text.trim().length > 0) {
      return { content: text.trim(), source: "llm" };
    }
    return { content: buildDeterministicAnswer(question, ctx), source: "deterministic" };
  } catch {
    return { content: buildDeterministicAnswer(question, ctx), source: "deterministic" };
  }
}

