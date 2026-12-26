"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getTodayLocalDate } from "@/lib/utils";
import type { Account, FinancialSettings } from "@/types/database";

export function AllowanceManager({ accounts, settings }: { accounts: Account[]; settings: FinancialSettings | null }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const today = getTodayLocalDate(settings?.timezone ?? "Asia/Karachi");
  const savedDate = settings?.next_allowance_date && settings.next_allowance_date >= today
    ? settings.next_allowance_date
    : today;

  async function recordAllowance(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const { error: rpcError } = await createClient().rpc("rpc_set_allowance_plan", {
      p_amount:Number(form.get("amount")),
      p_frequency:String(form.get("frequency")),
      p_start_date:today,
      p_next_date:String(form.get("next_date")),
      p_account_id:String(form.get("account_id")),
    });
    if (rpcError) setError(rpcError.message);
    else {
      setSuccess("Allowance recorded and next date saved.");
      event.currentTarget.reset();
      router.refresh();
    }
  }

  return <section className="card card-pad">
    <h2 style={{ margin:"0 0 8px", fontSize:16 }}>Record allowance</h2>
    <p className="stat-sub" style={{ marginBottom:14 }}>This adds money to the chosen account and saves your weekly or monthly schedule.</p>
    {error && <div className="badge badge-red" role="alert" style={{ marginBottom:12 }}>{error}</div>}
    {success && <div className="badge badge-green" role="status" style={{ marginBottom:12 }}>{success}</div>}
    <form className="form-grid" onSubmit={recordAllowance}>
      <div className="field"><label>Amount (PKR)</label><input className="input" name="amount" type="number" min="0.01" step="0.01" required /></div>
      <div className="field"><label>Frequency</label><select className="select" name="frequency" defaultValue={settings?.tracking_frequency ?? "monthly"}><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></div>
      <div className="field"><label>Next allowance date</label><input className="input" name="next_date" type="date" min={today} defaultValue={savedDate} required /></div>
      <div className="field"><label>Received in</label><select className="select" name="account_id" required>{accounts.filter((account) => account.is_active).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></div>
      <button className="btn" style={{ gridColumn:"1/-1" }} disabled={!accounts.some((account) => account.is_active)}><Plus size={16} /> Record received allowance</button>
      {!accounts.some((account) => account.is_active) && <p className="stat-sub" style={{ gridColumn:"1/-1" }}>Activate an account before recording allowance.</p>}
    </form>
  </section>;
}
