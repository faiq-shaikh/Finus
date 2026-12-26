import Link from "next/link";
import { ArrowRight, CalendarClock, CircleDollarSign, CreditCard } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { summarizeAccounts } from "@/lib/finance/accounts";
import { computeBudgetRecommendation } from "@/lib/finance/budget-engine";
import { formatPKR, getTodayLocalDate } from "@/lib/utils";
import { MealSuggestionsButton } from "@/components/meal-suggestions";
import type { Account, AllowancePeriod, AllowanceTransaction, Debt, ExpenseCategory, FinancialSettings, FoodPrice, FoodRoutineItem, Transaction, UpcomingExpense } from "@/types/database";

export const metadata = { title:"Home" };

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data:{ user } } = await supabase.auth.getUser();
  if (!user) return null;
  const [accountsRes, transactionsRes, categoriesRes, periodRes, allowanceRes, settingsRes, upcomingRes, debtsRes, pricesRes] = await Promise.all([
    supabase.from("accounts").select("*"),
    supabase.from("transactions").select("*").order("occurred_at", { ascending:false }).limit(100),
    supabase.from("expense_categories").select("*"),
    supabase.from("allowance_periods").select("*").eq("is_active", true).order("start_date", { ascending:false }).limit(1),
    supabase.from("allowance_transactions").select("*").order("local_date", { ascending:false }).limit(100),
    supabase.from("financial_settings").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("upcoming_expenses").select("*").eq("status", "pending").order("due_date", { ascending:true }),
    supabase.from("debts").select("*").in("status", ["unpaid", "partial"]).eq("debt_type", "i_owe"),
    supabase.from("food_prices").select("*"),
  ]);
  const accounts = (accountsRes.data ?? []) as Account[];
  const transactions = (transactionsRes.data ?? []) as Transaction[];
  const categories = (categoriesRes.data ?? []) as ExpenseCategory[];
  const period = (periodRes.data?.[0] ?? null) as AllowancePeriod | null;
  const allowanceTransactions = (allowanceRes.data ?? []) as AllowanceTransaction[];
  const settings = (settingsRes.data ?? {
    tracking_frequency:"monthly", next_allowance_date:null, meals_per_day:3, carry_forward_enabled:true,
    emergency_reserve:0, daily_transport_estimate:0, daily_university_estimate:0, optional_outing_ratio:.25,
  }) as FinancialSettings;
  const upcoming = (upcomingRes.data ?? []) as UpcomingExpense[];
  const debts = (debtsRes.data ?? []) as Debt[];
  const foodPrices = (pricesRes.data ?? []) as FoodPrice[];
  const accountSummary = summarizeAccounts(accounts);
  const today = getTodayLocalDate(settings.timezone ?? "Asia/Karachi");
  const budget = computeBudgetRecommendation({
    today, totalBalance:accountSummary.totalBalance, availableSpendingMoney:accountSummary.availableSpendingMoney,
    spendableAccountIds:accounts.filter((account) => account.is_active && account.include_in_available && account.account_type !== "savings").map((account) => account.id),
    period, allowanceTransactions, transactions, categories, upcomingExpenses:upcoming, debts,
    foodPrices, routineItems:[] as FoodRoutineItem[], settings,
  });
  const dues = [
    ...upcoming.map((due) => ({ id:due.id, name:due.name, date:due.due_date, amount:Number(due.amount), type:"Payment" })),
    ...debts.filter((debt) => debt.due_date).map((debt) => ({ id:debt.id, name:debt.person_name, date:debt.due_date!, amount:Number(debt.remaining_amount), type:"Debt" })),
  ].sort((a,b) => a.date.localeCompare(b.date)).slice(0,3);
  const recentTransactions = transactions.slice(0,5);
  const foodLevel = budget.foodBudgetLevel;
  const foodLevelLabel = settings.meals_per_day === 0
    ? "Covered by mess"
    : foodLevel === "not_affordable"
      ? "Basic meals not covered"
      : foodLevel === "not_configured"
        ? "Set up food prices"
        : `${foodLevel} · ${formatPKR(budget.foodBudgetAmount)}`;

  return <div className="page">
    <div className="page-heading"><h1>Home</h1><p>A clear view of what you can spend and what is coming up.</p></div>
    <div className="grid-2">
      <section className="card card-pad">
        <div className="stat-label"><span>Today's daily limit</span><CircleDollarSign size={18} /></div>
        <div style={{ fontSize:38, lineHeight:1.15, fontWeight:850, margin:"10px 0" }}>{formatPKR(budget.recommendedDailyLimit)}</div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:12 }}>
          <div><span className="stat-sub">Spent today</span><div className="negative" style={{ fontWeight:750 }}>{formatPKR(budget.todaySpending)}</div></div>
          <div><span className="stat-sub">Left today</span><div style={{ fontWeight:750 }}>{formatPKR(Math.max(0,budget.remainingTodayAllowance))}</div></div>
          <div><span className="stat-sub">Food budget</span><div style={{ fontWeight:750 }}>{foodLevelLabel}</div></div>
          <div><span className="stat-sub">Flexible spending</span><div style={{ fontWeight:750 }}>{formatPKR(budget.flexibleDailySpending)}</div></div>
        </div>
        {budget.dailyShortfall > 0 && <p className="badge badge-red" role="alert">Short by {formatPKR(budget.dailyShortfall)} after dues and reserve.</p>}
        {budget.warnings.filter((warning) => warning.includes("short per day")).map((warning) => <p key={warning} className="badge badge-red" role="alert">{warning}</p>)}
        {budget.remainingTodayAllowance < 0 && <p className="badge badge-red" role="alert">Over today's limit by {formatPKR(Math.abs(budget.remainingTodayAllowance))}.</p>}
        {budget.warnings.filter((warning) => warning.includes("allowance date")).map((warning) => <p key={warning} className="badge badge-red" role="alert">{warning}</p>)}
        <MealSuggestionsButton level={foodLevel} mealsPerDay={settings.meals_per_day ?? 3} dailyFoodBudget={budget.foodBudgetAmount} />
      </section>
      <section className="card card-pad">
        <div className="stat-label"><span>Available money</span><WalletCardsIcon /></div>
        <div style={{ fontSize:30, fontWeight:800, margin:"10px 0" }}>{formatPKR(Math.max(0,budget.spendableBalance))}</div>
        <p className="stat-sub">After upcoming dues, debt due before allowance, and your reserve.</p>
        <div style={{ display:"flex", alignItems:"center", gap:8, marginTop:18 }}><CalendarClock size={18} /><strong>{budget.remainingDays} day{budget.remainingDays === 1 ? "" : "s"} until allowance</strong></div>
        <p className="stat-sub" style={{ marginTop:5 }}>Next allowance: {settings.next_allowance_date ?? budget.planningEndDate}</p>
        <Link className="btn btn-secondary" href="/money" style={{ marginTop:12 }}>Adjust allowance date <ArrowRight size={15} /></Link>
        {budget.overdueObligations > 0 && <p className="badge badge-red" style={{ display:"block", marginTop:12 }}>Overdue payments: {formatPKR(budget.overdueObligations)}</p>}
      </section>
    </div>
    <div className="grid-2" style={{ marginTop:16 }}>
      <section className="card card-pad">
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}><h2 style={{ margin:0, fontSize:16 }}>Next dues</h2><Link href="/plan" className="btn btn-secondary">Plan</Link></div>
        {dues.length ? <div style={{ display:"grid", gap:10 }}>{dues.map((due) => <div key={`${due.type}-${due.id}`} style={{ display:"flex", justifyContent:"space-between", gap:12 }}><div><strong>{due.name}</strong><div className="stat-sub">{due.type} · {due.date}</div></div><strong>{formatPKR(due.amount)}</strong></div>)}</div> : <p className="empty">No upcoming payments or debts due.</p>}
      </section>
      <section className="card card-pad">
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}><h2 style={{ margin:0, fontSize:16 }}>Recent transactions</h2><Link href="/history" className="btn btn-secondary">History</Link></div>
        {recentTransactions.length ? <div style={{ display:"grid", gap:10 }}>{recentTransactions.map((tx) => <div key={tx.id} style={{ display:"flex", justifyContent:"space-between", gap:12 }}><div><strong>{tx.description}</strong><div className="stat-sub">{tx.local_date} · {accounts.find((account) => account.id === tx.account_id)?.name ?? "Account"}</div></div><strong style={{ color:tx.direction === "in" ? "#059669":"#dc2626" }}>{tx.direction === "in" ? "+":"-"}{formatPKR(tx.amount)}</strong></div>)}</div> : <p className="empty">No transactions yet. Use Add to record your first one.</p>}
      </section>
    </div>
  </div>;
}

function WalletCardsIcon() {
  return <CreditCard size={18} />;
}
