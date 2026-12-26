"use client";

import { useMemo, useState } from "react";
import { formatPKR } from "@/lib/utils";
import type { Account, ExpenseCategory, Transaction } from "@/types/database";

function dateRange(date: string, period: "week" | "month") {
  const selected = new Date(`${date}T00:00:00Z`);
  if (period === "week") {
    const offset = (selected.getUTCDay() + 6) % 7;
    const start = new Date(selected.getTime() - offset * 86_400_000);
    const end = new Date(start.getTime() + 6 * 86_400_000);
    return { start:start.toISOString().slice(0,10), end:end.toISOString().slice(0,10) };
  }
  const start = new Date(Date.UTC(selected.getUTCFullYear(),selected.getUTCMonth(),1));
  const end = new Date(Date.UTC(selected.getUTCFullYear(),selected.getUTCMonth()+1,0));
  return { start:start.toISOString().slice(0,10), end:end.toISOString().slice(0,10) };
}

export function HistoryView({ transactions, categories, accounts, today }: {
  transactions:Transaction[];
  categories:ExpenseCategory[];
  accounts:Account[];
  today:string;
}) {
  const [period,setPeriod] = useState<"week" | "month">("month");
  const [selectedDate,setSelectedDate] = useState(today);
  const [categoryId,setCategoryId] = useState("");
  const [accountId,setAccountId] = useState("");
  const range = dateRange(selectedDate,period);
  const filtered = useMemo(() => transactions.filter((transaction) =>
    transaction.local_date >= range.start &&
    transaction.local_date <= range.end &&
    (!categoryId || transaction.category_id === categoryId) &&
    (!accountId || transaction.account_id === accountId)
  ),[transactions,range.start,range.end,categoryId,accountId]);
  const expenses = filtered.filter((transaction) => transaction.tx_type === "expense");
  const total = expenses.reduce((sum,transaction) => sum + Number(transaction.amount),0);
  const categoryTotals = categories.map((category) => ({
    id:category.id, name:category.name,
    total:expenses.filter((transaction) => transaction.category_id === category.id).reduce((sum,transaction) => sum + Number(transaction.amount),0),
  })).filter((category) => category.total > 0).sort((a,b) => b.total-a.total).slice(0,6);
  const maxCategory = Math.max(1,...categoryTotals.map((category) => category.total));

  return <div>
    <section className="card card-pad">
      <div className="grid-3">
        <div className="field"><label>Period</label><select className="select" value={period} onChange={(event) => setPeriod(event.target.value as "week" | "month")}><option value="week">Week</option><option value="month">Month</option></select></div>
        <div className="field"><label>Choose a date</label><input className="input" type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} /></div>
        <div className="field"><label>Category</label><select className="select" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
        <div className="field"><label>Account</label><select className="select" value={accountId} onChange={(event) => setAccountId(event.target.value)}><option value="">All accounts</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></div>
      </div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:14, paddingTop:12, borderTop:"1px solid #edf0f4" }}>
        <span>{range.start} – {range.end}</span><strong style={{ fontSize:20 }}>Expenses: {formatPKR(total)}</strong>
      </div>
    </section>
    <div className="grid-2" style={{ marginTop:16 }}>
      <section className="card card-pad">
        <h2 style={{ margin:"0 0 14px",fontSize:16 }}>Spending by category</h2>
        {categoryTotals.length ? <div style={{ display:"grid",gap:12 }}>{categoryTotals.map((category) => <div key={category.id}>
          <div style={{ display:"flex",justifyContent:"space-between",fontSize:13,marginBottom:4 }}><span>{category.name}</span><strong>{formatPKR(category.total)}</strong></div>
          <div className="progress"><div className="progress-bar" style={{ width:`${category.total/maxCategory*100}%`,background:"#2563eb" }} /></div>
        </div>)}</div> : <p className="empty">No expenses in this period.</p>}
      </section>
      <section className="card card-pad">
        <h2 style={{ margin:"0 0 14px",fontSize:16 }}>Transactions</h2>
        {filtered.length ? <div className="table-wrap"><table className="table"><thead><tr><th>What</th><th>Category</th><th>Date</th><th style={{ textAlign:"right" }}>Amount</th></tr></thead><tbody>{filtered.map((transaction) => <tr key={transaction.id}>
          <td>{transaction.description}<div className="stat-sub">{accounts.find((account) => account.id === transaction.account_id)?.name ?? "Account"}</div></td>
          <td>{categories.find((category) => category.id === transaction.category_id)?.name ?? transaction.tx_type.replace(/_/g," ")}</td>
          <td>{transaction.local_date}</td>
          <td style={{ textAlign:"right",fontWeight:750,color:transaction.direction === "in" ? "#059669":"#dc2626" }}>{transaction.direction === "in" ? "+":"-"}{formatPKR(transaction.amount)}</td>
        </tr>)}</tbody></table></div> : <p className="empty">No transactions match these filters.</p>}
      </section>
    </div>
  </div>;
}
