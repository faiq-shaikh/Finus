import type { BudgetRecommendation } from "@/lib/finance/budget-engine";
import type { Budget, Debt, ExpenseCategory, FinancialSettings, Transaction, UpcomingExpense } from "@/types/database";
import { daysBetween, formatPKR, toNumber } from "@/lib/utils";

export interface GeneratedNotification {
  notif_type:
    | "daily_limit"
    | "upcoming_payment"
    | "overdue_payment"
    | "low_balance"
    | "shortage_warning"
    | "budget_exceeded"
    | "debt_reminder"
    | "period_end";
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  action_url: string;
  dedupe_key: string;
}

export function generateNotifications(input: {
  today: string;
  budget: BudgetRecommendation;
  upcomingExpenses: UpcomingExpense[];
  debts: Debt[];
  budgets: Budget[];
  categories: ExpenseCategory[];
  transactions: Transaction[];
  settings: FinancialSettings;
}): GeneratedNotification[] {
  const { today, budget, upcomingExpenses, debts, budgets, categories, transactions, settings } = input;
  const items: GeneratedNotification[] = [];

  if (settings.notify_daily_limit && budget.recommendedDailyLimit > 0 && budget.todaySpending > budget.recommendedDailyLimit) {
    items.push({
      notif_type: "daily_limit",
      severity: "warning",
      title: "Daily spending limit exceeded",
      message: `Today's spending (${formatPKR(budget.todaySpending)}) is above your recommended limit (${formatPKR(budget.recommendedDailyLimit)}).`,
      action_url: "/expenses",
      dedupe_key: `daily_limit:${today}`,
    });
  }

  if (settings.notify_shortage_warning && (budget.warningLevel === "critical" || budget.warningLevel === "insufficient")) {
    items.push({
      notif_type: "shortage_warning",
      severity: "critical",
      title: budget.warningLevel === "insufficient" ? "Insufficient funds for essentials" : "Projected allowance shortage",
      message: budget.warnings[0] || `Projected ending balance is ${formatPKR(budget.projectedEndingBalance)}.`,
      action_url: "/budgets",
      dedupe_key: `shortage:${budget.periodEnd}:${budget.warningLevel}`,
    });
  }

  if (budget.currentTotalBalance > 0 && budget.availableSpendingMoney <= toNumber(settings.notify_low_balance_threshold)) {
    items.push({
      notif_type: "low_balance",
      severity: "warning",
      title: "Low available balance",
      message: `Available spending money is down to ${formatPKR(budget.availableSpendingMoney)}.`,
      action_url: "/accounts",
      dedupe_key: `low_balance:${today}`,
    });
  }

  for (const up of upcomingExpenses) {
    if (up.status !== "pending") continue;
    const diff = daysBetween(today, up.due_date);
    if (diff < 0) {
      items.push({
        notif_type: "overdue_payment",
        severity: "critical",
        title: `Overdue: ${up.name}`,
        message: `${formatPKR(up.amount)} was due on ${up.due_date}.`,
        action_url: "/upcoming",
        dedupe_key: `overdue:${up.id}:${today}`,
      });
    } else if (diff <= settings.notify_upcoming_days) {
      items.push({
        notif_type: "upcoming_payment",
        severity: diff === 0 ? "warning" : "info",
        title: diff === 0 ? `Due today: ${up.name}` : `Upcoming: ${up.name}`,
        message: `${formatPKR(up.amount)} due ${diff === 0 ? "today" : `in ${diff} day${diff === 1 ? "" : "s"} (${up.due_date})`}.`,
        action_url: "/upcoming",
        dedupe_key: `upcoming:${up.id}:${up.due_date}`,
      });
    }
  }

  if (settings.notify_debt_reminders) {
    for (const d of debts) {
      if (d.status === "paid" || !d.due_date) continue;
      const diff = daysBetween(today, d.due_date);
      if (diff <= 3) {
        items.push({
          notif_type: "debt_reminder",
          severity: diff < 0 ? "critical" : "warning",
          title:
            d.debt_type === "i_owe"
              ? `Repay ${d.person_name}`
              : `Follow up with ${d.person_name}`,
          message:
            diff < 0
              ? `${formatPKR(d.remaining_amount)} is overdue since ${d.due_date}.`
              : `${formatPKR(d.remaining_amount)} due ${diff === 0 ? "today" : `on ${d.due_date}`}.`,
          action_url: "/debts",
          dedupe_key: `debt:${d.id}:${d.due_date}:${diff < 0 ? "overdue" : "soon"}`,
        });
      }
    }
  }

  if (settings.notify_budget_exceeded) {
    const catMap = new Map(categories.map((c) => [c.id, c]));
    for (const b of budgets) {
      if (!b.is_active) continue;
      const spent = transactions
        .filter(
          (t) =>
            t.tx_type === "expense" &&
            t.category_id === b.category_id &&
            t.local_date >= budget.periodStart &&
            t.local_date <= budget.periodEnd
        )
        .reduce((s, t) => s + toNumber(t.amount), 0);
      if (spent > toNumber(b.limit_amount)) {
        const name = catMap.get(b.category_id)?.name ?? "Category";
        items.push({
          notif_type: "budget_exceeded",
          severity: "warning",
          title: `${name} budget exceeded`,
          message: `Spent ${formatPKR(spent)} of your ${formatPKR(b.limit_amount)} ${b.period_type} limit.`,
          action_url: "/budgets",
          dedupe_key: `budget_exceeded:${b.id}:${budget.periodStart}`,
        });
      }
    }
  }

  if (settings.notify_period_end && budget.remainingDays <= 2 && budget.originalAllowance > 0) {
    items.push({
      notif_type: "period_end",
      severity: "info",
      title: "Allowance period ending soon",
      message: `Your current period ends on ${budget.periodEnd} (${budget.remainingDays} day${budget.remainingDays === 1 ? "" : "s"} left).`,
      action_url: "/allowance",
      dedupe_key: `period_end:${budget.periodEnd}`,
    });
  }

  return items;
}

