"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatPKR } from "@/lib/utils";
import type { Account, ExpenseCategory, Transaction } from "@/types/database";

export function ExpenseManager({
  accounts,
  categories,
  transactions,
}: {
  accounts: Account[];
  categories: ExpenseCategory[];
  transactions: Transaction[];
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function addExpense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const supabase = createClient();
    const occurredAt = `${String(form.get("local_date"))}T${String(form.get("time"))}:00+05:00`;
    const { error: rpcError } = await supabase.rpc("rpc_create_expense", {
      p_account_id: String(form.get("account_id")),
      p_category_id: String(form.get("category_id")),
      p_amount: Number(form.get("amount")),
      p_description: String(form.get("description")).trim(),
      p_occurred_at: occurredAt,
      p_local_date: String(form.get("local_date")),
      p_notes: String(form.get("notes") ?? "").trim() || null,
    });
    if (rpcError) setError(rpcError.message);
    else {
      setSuccess("Expense added and account balance updated.");
      event.currentTarget.reset();
      router.refresh();
    }
  }

  async function deleteExpense(id: string) {
    if (!window.confirm("Delete this expense and refund the paid account?")) return;
    const supabase = createClient();
    setError("");
    setSuccess("");
    const { error: rpcError } = await supabase.rpc("rpc_delete_expense", { p_tx_id: id });
    if (rpcError) setError(rpcError.message);
    else {
      setSuccess("Expense deleted.");
      router.refresh();
    }
  }

  return (
    <div>
      {error && <div className="badge badge-red" role="alert" style={{ marginBottom:12 }}>{error}</div>}
      {success && <div className="badge badge-green" role="status" style={{ marginBottom:12 }}>{success}</div>}
      <section className="card card-pad" style={{ marginBottom:16 }}>
        <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Add expense</h2>
        <form className="form-grid" onSubmit={addExpense}>
          <div className="field"><label htmlFor="description">Description</label><input className="input" id="description" name="description" maxLength={200} required /></div>
          <div className="field"><label htmlFor="amount">Amount (PKR)</label><input className="input" id="amount" name="amount" type="number" min="0.01" step="0.01" required /></div>
          <div className="field"><label htmlFor="category_id">Category</label><select className="select" id="category_id" name="category_id" required>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
          <div className="field"><label htmlFor="account_id">Paid from</label><select className="select" id="account_id" name="account_id" required>{accounts.filter((a) => a.is_active).map((account) => <option key={account.id} value={account.id}>{account.name} — {formatPKR(account.current_balance)}</option>)}</select></div>
          <div className="field"><label htmlFor="local_date">Date</label><input className="input" id="local_date" name="local_date" type="date" defaultValue={new Date().toISOString().slice(0,10)} required /></div>
          <div className="field"><label htmlFor="time">Time</label><input className="input" id="time" name="time" type="time" defaultValue="12:00" required /></div>
          <div className="field full"><label htmlFor="notes">Notes (optional)</label><textarea className="textarea" id="notes" name="notes" maxLength={500} /></div>
          <button className="btn" style={{ gridColumn:"1/-1" }}><Plus size={16} /> Add expense</button>
        </form>
      </section>
      <section className="card card-pad">
        <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Expense history</h2>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Description</th><th>Category</th><th>Account</th><th>Date</th><th style={{ textAlign:"right" }}>Amount</th><th /></tr></thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td>{tx.description}</td>
                  <td>{categories.find((c) => c.id === tx.category_id)?.name ?? "Uncategorized"}</td>
                  <td>{accounts.find((a) => a.id === tx.account_id)?.name ?? "Account"}</td>
                  <td>{tx.local_date}</td>
                  <td style={{ textAlign:"right", color:"#dc2626", fontWeight:800 }}>-{formatPKR(tx.amount)}</td>
                  <td><button className="btn btn-secondary icon-btn" aria-label={`Delete ${tx.description}`} onClick={() => deleteExpense(tx.id)}><Trash2 size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {transactions.length === 0 && <div className="empty">No expenses recorded yet.</div>}
      </section>
    </div>
  );
}
