"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatPKR, getTodayLocalDate } from "@/lib/utils";
import type { Account, UpcomingExpense } from "@/types/database";

export function UpcomingManager({ items, accounts }: { items: UpcomingExpense[]; accounts: Account[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [accountId, setAccountId] = useState(accounts.find((account) => account.is_active)?.id ?? "");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const supabase = createClient();
    const { data:{user} } = await supabase.auth.getUser();
    if (!user) return;
    const { error: insertError } = await supabase.from("upcoming_expenses").insert({
      user_id:user.id,
      name:String(form.get("name")).trim(),
      amount:Number(form.get("amount")),
      due_date:String(form.get("due_date")),
      category_id:null,
      recurrence:String(form.get("recurrence")),
      description:String(form.get("description") || "").trim() || null,
      status:"pending",
    });
    if (insertError) setError(insertError.message);
    else { setSuccess("Upcoming expense added."); event.currentTarget.reset(); router.refresh(); }
  }

  async function markPaid(item: UpcomingExpense) {
    if (!accountId) {
      setError("Add an active account before paying a due.");
      return;
    }
    const supabase = createClient();
    setError("");
    setSuccess("");
    const { error: rpcError } = await supabase.rpc("rpc_pay_upcoming_expense", {
      p_upcoming_id:item.id,
      p_account_id:accountId,
      p_paid_date:getTodayLocalDate(),
    });
    if (rpcError) setError(rpcError.message);
    else { setSuccess("Payment recorded."); router.refresh(); }
  }

  return (
    <div>
      {error && <div className="badge badge-red" style={{ marginBottom:12 }}>{error}</div>}
      {success && <div className="badge badge-green" style={{ marginBottom:12 }}>{success}</div>}
      <section className="card card-pad" style={{ marginBottom:16 }}>
        <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Add upcoming expense</h2>
        <form className="form-grid" onSubmit={submit}>
          <div className="field"><label>Name</label><input className="input" name="name" maxLength={120} required /></div>
          <div className="field"><label>Amount (PKR)</label><input className="input" name="amount" type="number" min="0.01" step="0.01" required /></div>
          <div className="field"><label>Due date</label><input className="input" name="due_date" type="date" required /></div>
          <div className="field"><label>Repeat</label><select className="select" name="recurrence"><option value="once">None</option><option value="monthly">Monthly</option></select></div>
          <div className="field full"><label>Description</label><textarea className="textarea" name="description" maxLength={300} /></div>
          <button className="btn" style={{ gridColumn:"1/-1" }}><Plus size={16} /> Add payment</button>
        </form>
      </section>
      <section className="card card-pad">
        <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Payments</h2>
        <div className="field" style={{ maxWidth:320, marginBottom:12 }}><label>Pay from</label><select className="select" value={accountId} onChange={(event) => setAccountId(event.target.value)}>{accounts.filter((account) => account.is_active).map((account) => <option key={account.id} value={account.id}>{account.name} — {formatPKR(account.current_balance)}</option>)}</select></div>
        <div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>Due</th><th>Recurrence</th><th>Status</th><th style={{ textAlign:"right" }}>Amount</th><th /></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td>{item.name}</td><td>{item.due_date}</td><td>{item.recurrence}</td><td><span className={`badge ${item.status === "paid" ? "badge-green" : ""}`}>{item.status}</span></td><td style={{ textAlign:"right", fontWeight:800 }}>{formatPKR(item.amount)}</td><td>{item.status === "pending" && <button className="btn btn-secondary" onClick={() => markPaid(item)}><Check size={15} /> Mark paid</button>}</td></tr>)}</tbody></table></div>
        {items.length === 0 && <div className="empty">No upcoming expenses.</div>}
      </section>
    </div>
  );
}
