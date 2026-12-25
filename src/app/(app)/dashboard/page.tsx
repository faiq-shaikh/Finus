import Link from "next/link";
import { ArrowRight, CircleDollarSign, CreditCard, WalletCards } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { summarizeAccounts } from "@/lib/finance/accounts";
import { computeBudgetRecommendation } from "@/lib/finance/budget-engine";
import { daysBetween, formatPKR, getTodayLocalDate } from "@/lib/utils";
import type { Account, AllowancePeriod, AllowanceTransaction, Debt, ExpenseCategory, FinancialSettings, FoodPrice, FoodRoutineItem, Transaction, UpcomingExpense } from "@/types/database";
import { PlanningDaysControl } from "@/components/planning-days-control";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const [
    accountsRes,
    transactionsRes,
    categoriesRes,
    periodsRes,
    allowanceTxRes,
    settingsRes,
    upcomingRes,
    debtsRes,
    foodRes,
    routineItemsRes,
  ] = await Promise.all([
    supabase.from("accounts").select("*"),
    supabase.from("transactions").select("*").order("occurred_at", { ascending: false }).limit(100),
    supabase.from("expense_categories").select("*"),
    supabase.from("allowance_periods").select("*").eq("is_active", true).order("start_date", { ascending:false }).limit(1),
    supabase.from("allowance_transactions").select("*").order("local_date", { ascending:false }).limit(100),
    supabase.from("financial_settings").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("upcoming_expenses").select("*").eq("status","pending").order("due_date",{ascending:true}),
    supabase.from("debts").select("*").neq("status","paid"),
    supabase.from("food_prices").select("*"),
    supabase.from("food_routine_items").select("*"),
  ]);

  const accounts = (accountsRes.data ?? []) as Account[];
  const transactions = (transactionsRes.data ?? []) as Transaction[];
  const categories = (categoriesRes.data ?? []) as ExpenseCategory[];
  const period = (periodsRes.data?.[0] ?? null) as AllowancePeriod | null;
  const allowanceTx = (allowanceTxRes.data ?? []) as AllowanceTransaction[];
  const settings = (settingsRes.data ?? {
    tracking_frequency:"monthly", next_allowance_date:null, carry_forward_enabled:true, emergency_reserve:0,
    daily_transport_estimate:0, daily_university_estimate:0, optional_outing_ratio:.25,
  }) as FinancialSettings;
  const upcoming = (upcomingRes.data ?? []) as UpcomingExpense[];
  const debts = (debtsRes.data ?? []) as Debt[];
  const foodPrices = (foodRes.data ?? []) as FoodPrice[];
  const routineItems = (routineItemsRes.data ?? []) as FoodRoutineItem[];
  const summary = summarizeAccounts(accounts);
  const today = getTodayLocalDate(settings.timezone ?? "Asia/Karachi");
  const budget = computeBudgetRecommendation({
    today,
    totalBalance: summary.totalBalance,
    availableSpendingMoney: summary.availableSpendingMoney,
    period,
    allowanceTransactions: allowanceTx,
    transactions,
    categories,
    upcomingExpenses: upcoming,
    debts,
    foodPrices,
    routineItems,
    settings,
  });
  const expenseTransactions = transactions.filter((tx) => tx.tx_type === "expense");
  const todayTransactions = expenseTransactions.filter((tx) => tx.local_date === today);

  return (
    <div className="page">
      <div className="page-heading">
        <h1>Financial overview</h1>
        <p>Here is how your money is doing today.</p>
      </div>

      <div className="stat-grid">
        <div className="card stat-card">
          <div className="stat-label"><span>Total balance</span><WalletCards size={18} /></div>
          <div className="stat-value positive">{formatPKR(summary.totalBalance)}</div>
          <div className="stat-sub">Across {summary.activeCount} active accounts</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label"><span>Available today</span><CircleDollarSign size={18} /></div>
          <div className="stat-value">{formatPKR(budget.remainingTodayAllowance)}</div>
          <div className="stat-sub">Daily limit {formatPKR(budget.recommendedDailyLimit)}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label"><span>Spent today</span><CreditCard size={18} /></div>
          <div className="stat-value negative">{formatPKR(budget.todaySpending)}</div>
          <div className="stat-sub">{todayTransactions.length} transaction{todayTransactions.length === 1 ? "" : "s"}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label"><span>Upcoming expenses</span><CreditCard size={18} /></div>
          <div className="stat-value">{formatPKR(budget.upcomingObligations)}</div>
          <div className="stat-sub">{upcoming.length} payment{upcoming.length === 1 ? "" : "s"} pending</div>
        </div>
      </div>

      <div className="grid-2" style={{ marginTop:16 }}>
        <section className="card card-pad">
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
            <div><h2 style={{ margin:0, fontSize:16 }}>Accounts</h2><p className="stat-sub">Your combined balance</p></div>
            <Link className="btn btn-secondary" href="/accounts">Manage <ArrowRight size={15} /></Link>
          </div>
          <div className="grid-3">
            {accounts.filter((a) => a.is_active).slice(0,6).map((account) => (
              <Link href={`/accounts?account=${account.id}`} key={account.id} style={{ textDecoration:"none", color:"inherit" }} className="card account-card">
                <div className="account-card-header">
                  <div className="account-icon" style={{ background:account.color }}><WalletCards size={18} /></div>
                  <span className="badge">{account.account_type}</span>
                </div>
                <p style={{ margin:"16px 0 4px", color:"#64748b", fontSize:12 }}>{account.name}</p>
                <strong style={{ fontSize:18 }}>{formatPKR(account.current_balance)}</strong>
              </Link>
            ))}
          </div>
          {accounts.length === 0 && <div className="empty">No accounts yet. Add an account to begin.</div>}
        </section>

        <section className="card card-pad">
          <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Plan until next allowance</h2>
          <PlanningDaysControl
            days={budget.remainingDays}
            naturalDays={Math.max(1, daysBetween(today, budget.periodEnd) + 1)}
            spendableBalance={Math.max(0, budget.spendableBalance)}
          />
          <div style={{height:16}} />
          <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Today</h2>
          <div style={{ display:"flex", justifyContent:"space-between", marginBottom:8 }}>
            <span style={{ color:"#64748b", fontSize:13 }}>Spent today</span>
            <strong>{formatPKR(budget.todaySpending)}</strong>
          </div>
          <div className="progress">
            <div className="progress-bar" style={{ width:`${budget.recommendedDailyLimit > 0 ? Math.min(100, budget.todaySpending / budget.recommendedDailyLimit * 100) : 100}%`, background:budget.todaySpending > budget.recommendedDailyLimit ? "#dc2626":"#2563eb" }} />
          </div>
          <p style={{ margin:"12px 0 4px", color:"#64748b", fontSize:13 }}>{budget.explanation}</p>
          <span className={`badge ${budget.warningLevel === "healthy" ? "badge-green" : "badge-red"}`}>{budget.warningLevel}</span>
        </section>
      </div>

      <section className="card card-pad" style={{ marginTop:16 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
          <h2 style={{ margin:0, fontSize:16 }}>Recent transactions</h2>
          <Link className="btn btn-secondary" href="/expenses">View all</Link>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Description</th><th>Account</th><th>Date</th><th style={{ textAlign:"right" }}>Amount</th></tr></thead>
            <tbody>
              {transactions.slice(0,8).map((tx) => (
                <tr key={tx.id}>
                  <td>{tx.description}</td>
                  <td>{accounts.find((a) => a.id === tx.account_id)?.name ?? "Account"}</td>
                  <td>{tx.local_date}</td>
                  <td style={{ textAlign:"right", color:tx.direction === "in" ? "#059669":"#dc2626", fontWeight:800 }}>
                    {tx.direction === "in" ? "+" : "-"}{formatPKR(tx.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {transactions.length === 0 && <div className="empty">No transactions yet.</div>}
      </section>
    </div>
  );
}
