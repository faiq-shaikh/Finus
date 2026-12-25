import type { AllowanceTransaction, ExpenseCategory, Transaction } from "@/types/database";
import { DEFAULT_EXPENSE_CATEGORY_SLUGS } from "@/lib/constants";
import { roundMoney, toNumber } from "@/lib/utils";

export interface CategoryBreakdownItem {
  categoryId: string | null;
  name: string;
  slug: string;
  color: string;
  amount: number;
  count: number;
  percentage: number;
}

export interface DaySummary {
  date: string;
  label: string;
  total: number;
  count: number;
  transactions: Transaction[];
}

export interface WeekSummary {
  weekNumber: number;
  key: string; // e.g. "2026-12-w1"
  monthKey: string; // "2026-12"
  startDate: string;
  endDate: string;
  rangeLabel: string; // "Dec 1–7"
  daysInWeek: number;
  allowanceReceived: number;
  additionalAllowance: number;
  totalExpenses: number;
  remainingBalance: number;
  avgDailySpending: number;
  transactionCount: number;
  foodExpenses: number;
  outingExpenses: number;
  lateNightExpenses: number;
  universityExpenses: number;
  otherExpenses: number;
  categoryBreakdown: CategoryBreakdownItem[];
  dailyBreakdown: DaySummary[];
  highestDay: { date: string; amount: number } | null;
  lowestDay: { date: string; amount: number } | null;
  transactions: Transaction[];
}

export interface MonthSummary {
  monthKey: string; // "YYYY-MM"
  year: number;
  month: number; // 1..12
  label: string; // "December 2026"
  shortLabel: string; // "Dec 2026"
  daysInMonth: number;
  totalAllowance: number;
  additionalAllowance: number;
  totalExpenses: number;
  remainingBalance: number;
  avgDailySpending: number;
  highestCategory: CategoryBreakdownItem | null;
  transactionCount: number;
  categoryBreakdown: CategoryBreakdownItem[];
  weeks: WeekSummary[];
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function getDaysInCalendarMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Generates exact calendar week buckets inside a month:
 * Week 1: 1–7, Week 2: 8–14, Week 3: 15–21, Week 4: 22–28, Week 5: 29–end (if month has >28 days).
 * Never assumes every month has 4 weeks.
 */
export function buildMonthWeeks(year: number, month: number): Array<{
  weekNumber: number;
  startDate: string;
  endDate: string;
  rangeLabel: string;
  daysInWeek: number;
}> {
  const daysInMonth = getDaysInCalendarMonth(year, month);
  const mm = String(month).padStart(2, "0");
  const monthShort = MONTH_SHORT[month - 1];
  const weeks = [];
  let start = 1;
  let weekNumber = 1;

  while (start <= daysInMonth) {
    const end = Math.min(start + 6, daysInMonth);
    const startDate = `${year}-${mm}-${String(start).padStart(2, "0")}`;
    const endDate = `${year}-${mm}-${String(end).padStart(2, "0")}`;
    const rangeLabel = start === end ? `${monthShort} ${start}` : `${monthShort} ${start}–${end}`;
    weeks.push({
      weekNumber,
      startDate,
      endDate,
      rangeLabel,
      daysInWeek: end - start + 1,
    });
    start = end + 1;
    weekNumber += 1;
  }
  return weeks;
}

function buildCategoryBreakdown(
  expenseTxs: Transaction[],
  categories: ExpenseCategory[]
): CategoryBreakdownItem[] {
  const catMap = new Map<string, ExpenseCategory>();
  for (const c of categories) catMap.set(c.id, c);

  const buckets = new Map<string, CategoryBreakdownItem>();
  let total = 0;

  for (const tx of expenseTxs) {
    const amt = toNumber(tx.amount);
    total += amt;
    const cat = tx.category_id ? catMap.get(tx.category_id) : undefined;
    const key = cat?.id ?? "__uncategorized__";
    const existing = buckets.get(key);
    if (existing) {
      existing.amount += amt;
      existing.count += 1;
    } else {
      buckets.set(key, {
        categoryId: cat?.id ?? null,
        name: cat?.name ?? "Uncategorized",
        slug: cat?.slug ?? "uncategorized",
        color: cat?.color ?? "#64748b",
        amount: amt,
        count: 1,
        percentage: 0,
      });
    }
  }

  return Array.from(buckets.values())
    .map((item) => ({
      ...item,
      amount: roundMoney(item.amount),
      percentage: total > 0 ? roundMoney((item.amount / total) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Derives permanent calendar History → Months → Weeks → Transactions
 * purely from actual transaction local dates (independent of allowance periods).
 * Sorted newest month first.
 */
export function buildHistoryMonths(
  transactions: Transaction[],
  allowanceTransactions: AllowanceTransaction[],
  categories: ExpenseCategory[],
  currentMonthKey?: string
): MonthSummary[] {
  const monthKeys = new Set<string>();
  if (currentMonthKey && /^\d{4}-\d{2}$/.test(currentMonthKey)) {
    monthKeys.add(currentMonthKey);
  }

  const expenses = transactions.filter((t) => t.tx_type === "expense");
  for (const tx of expenses) {
    if (tx.local_date?.length >= 7) monthKeys.add(tx.local_date.slice(0, 7));
  }
  for (const atx of allowanceTransactions) {
    if (atx.local_date?.length >= 7) monthKeys.add(atx.local_date.slice(0, 7));
  }

  const catMap = new Map<string, ExpenseCategory>();
  for (const c of categories) catMap.set(c.id, c);

  const sortedMonthKeys = Array.from(monthKeys).sort((a, b) => b.localeCompare(a));

  return sortedMonthKeys.map((monthKey) => {
    const [year, month] = monthKey.split("-").map(Number);
    const daysInMonth = getDaysInCalendarMonth(year, month);
    const monthExpenses = expenses.filter((t) => t.local_date.startsWith(monthKey));
    const monthAllowances = allowanceTransactions.filter((a) => a.local_date.startsWith(monthKey));

    const totalAllowance = roundMoney(
      monthAllowances
        .filter((a) => a.entry_type === "allowance")
        .reduce((s, a) => s + toNumber(a.amount), 0)
    );
    const additionalAllowance = roundMoney(
      monthAllowances
        .filter((a) => a.entry_type === "additional")
        .reduce((s, a) => s + toNumber(a.amount), 0)
    );
    const totalExpenses = roundMoney(monthExpenses.reduce((s, t) => s + toNumber(t.amount), 0));
    const remainingBalance = roundMoney(totalAllowance + additionalAllowance - totalExpenses);
    const categoryBreakdown = buildCategoryBreakdown(monthExpenses, categories);

    const weekDefs = buildMonthWeeks(year, month);
    const weeks: WeekSummary[] = weekDefs.map((w) => {
      const wExpenses = monthExpenses.filter((t) => t.local_date >= w.startDate && t.local_date <= w.endDate);
      const wAllowances = monthAllowances.filter((a) => a.local_date >= w.startDate && a.local_date <= w.endDate);

      const allowanceReceived = roundMoney(
        wAllowances.filter((a) => a.entry_type === "allowance").reduce((s, a) => s + toNumber(a.amount), 0)
      );
      const wAdditional = roundMoney(
        wAllowances.filter((a) => a.entry_type === "additional").reduce((s, a) => s + toNumber(a.amount), 0)
      );
      const wTotalExp = roundMoney(wExpenses.reduce((s, t) => s + toNumber(t.amount), 0));

      let foodExpenses = 0;
      let outingExpenses = 0;
      let lateNightExpenses = 0;
      let universityExpenses = 0;
      let otherExpenses = 0;

      for (const tx of wExpenses) {
        const slug = tx.category_id ? catMap.get(tx.category_id)?.slug : undefined;
        const amt = toNumber(tx.amount);
        if (slug === DEFAULT_EXPENSE_CATEGORY_SLUGS.FOOD) foodExpenses += amt;
        else if (slug === DEFAULT_EXPENSE_CATEGORY_SLUGS.OUTING) outingExpenses += amt;
        else if (slug === DEFAULT_EXPENSE_CATEGORY_SLUGS.LATE_NIGHT) lateNightExpenses += amt;
        else if (slug === DEFAULT_EXPENSE_CATEGORY_SLUGS.UNIVERSITY) universityExpenses += amt;
        else otherExpenses += amt;
      }

      // Daily breakdown for each calendar day inside the week
      const dailyBreakdown: DaySummary[] = [];
      const startDay = Number(w.startDate.slice(8, 10));
      const endDay = Number(w.endDate.slice(8, 10));
      for (let d = startDay; d <= endDay; d++) {
        const date = `${monthKey}-${String(d).padStart(2, "0")}`;
        const dayTxs = wExpenses.filter((t) => t.local_date === date);
        dailyBreakdown.push({
          date,
          label: `${MONTH_SHORT[month - 1]} ${d}`,
          total: roundMoney(dayTxs.reduce((s, t) => s + toNumber(t.amount), 0)),
          count: dayTxs.length,
          transactions: dayTxs,
        });
      }

      const activeDays = dailyBreakdown.filter((d) => d.total > 0);
      const highestDay =
        activeDays.length > 0
          ? activeDays.reduce((max, cur) => (cur.total > max.total ? cur : max))
          : null;
      const lowestDay =
        activeDays.length > 0
          ? activeDays.reduce((min, cur) => (cur.total < min.total ? cur : min))
          : null;

      return {
        weekNumber: w.weekNumber,
        key: `${monthKey}-w${w.weekNumber}`,
        monthKey,
        startDate: w.startDate,
        endDate: w.endDate,
        rangeLabel: w.rangeLabel,
        daysInWeek: w.daysInWeek,
        allowanceReceived,
        additionalAllowance: wAdditional,
        totalExpenses: wTotalExp,
        remainingBalance: roundMoney(allowanceReceived + wAdditional - wTotalExp),
        avgDailySpending: roundMoney(wTotalExp / w.daysInWeek),
        transactionCount: wExpenses.length,
        foodExpenses: roundMoney(foodExpenses),
        outingExpenses: roundMoney(outingExpenses),
        lateNightExpenses: roundMoney(lateNightExpenses),
        universityExpenses: roundMoney(universityExpenses),
        otherExpenses: roundMoney(otherExpenses),
        categoryBreakdown: buildCategoryBreakdown(wExpenses, categories),
        dailyBreakdown,
        highestDay: highestDay ? { date: highestDay.date, amount: highestDay.total } : null,
        lowestDay: lowestDay ? { date: lowestDay.date, amount: lowestDay.total } : null,
        transactions: [...wExpenses].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)),
      };
    });

    return {
      monthKey,
      year,
      month,
      label: `${MONTH_NAMES[month - 1]} ${year}`,
      shortLabel: `${MONTH_SHORT[month - 1]} ${year}`,
      daysInMonth,
      totalAllowance,
      additionalAllowance,
      totalExpenses,
      remainingBalance,
      avgDailySpending: roundMoney(totalExpenses / daysInMonth),
      highestCategory: categoryBreakdown[0] ?? null,
      transactionCount: monthExpenses.length,
      categoryBreakdown,
      weeks,
    };
  });
}

export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return current > 0 ? 100 : 0;
  return roundMoney(((current - previous) / previous) * 100);
}

