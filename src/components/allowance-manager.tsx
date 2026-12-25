"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatPKR } from "@/lib/utils";
import type { Account, AllowancePeriod, AllowanceTransaction } from "@/types/database";

export function AllowanceManager({ accounts, periods, transactions }: { accounts: Account[]; periods: AllowancePeriod[]; transactions: AllowanceTransaction[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function createPeriod(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from("allowance_periods").update({ is_active:false }).eq("user_id",user.id);
    const { error: insertError } = await supabase.from("allowance_periods").insert({
      user_id:user.id,
      frequency:String(form.get("frequency")),
      amount:Number(form.get("amount")),
      carry_forward_amount:Number(form.get("carry_forward_amount") || 0),
      start_date:String(form.get("start_date")),
      end_date:String(form.get("end_date")),
      description:String(form.get("description") || "").trim() || null,
      is_active:true,
    });
    if (insertError) setError(insertError.message);
    else {
      setSuccess("Allowance period created.");
      event.currentTarget.reset();
      router.refresh();
    }
  }

  async function recordAdditional(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const supabase = createClient();
    const periodId = String(form.get("allowance_period_id") || "");
    const { error: rpcError } = await supabase.rpc("rpc_record_allowance", {
      p_account_id:String(form.get("account_id")),
      p_period_id:periodId || null,
      p_entry_type:"additional",
      p_amount:Number(form.get("amount")),
      p_local_date:String(form.get("local_date")),
      p_description:String(form.get("description")).trim(),
    });
    if (rpcError) setError(rpcError.message);
    else {
      setSuccess("Additional allowance received.");
      event.currentTarget.reset();
      router.refresh();
    }
  }

  return (
    <div>
      {error && <div className="badge badge-red" role="alert" style={{ marginBottom:12 }}>{error}</div>}
      {success && <div className="badge badge-green" role="status" style={{ marginBottom:12 }}>{success}</div>}
      <div className="grid-2">
        <section className="card card-pad">
          <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Create allowance period</h2>
          <form className="form-grid" onSubmit={createPeriod}>
            <div className="field"><label>Frequency</label><select className="select" name="frequency"><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></div>
            <div className="field"><label>Allowance amount (PKR)</label><input className="input" name="amount" type="number" min="0.01" step="0.01" required /></div>
            <div className="field"><label>Start date</label><input className="input" name="start_date" type="date" required /></div>
            <div className="field"><label>End date</label><input className="input" name="end_date" type="date" required /></div>
            <div className="field"><label>Carry forward (PKR)</label><input className="input" name="carry_forward_amount" type="number" min="0" step="0.01" defaultValue="0" /></div>
            <div className="field"><label>Description</label><input className="input" name="description" maxLength={200} /></div>
            <button className="btn" style={{ gridColumn:"1/-1" }}><Plus size={16} /> Create period</button>
          </form>
        </section>
        <section className="card card-pad">
          <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Record additional allowance</h2>
          <form className="form-grid" onSubmit={recordAdditional}>
            <div className="field"><label>Amount (PKR)</label><input className="input" name="amount" type="number" min="0.01" step="0.01" required /></div>
            <div className="field"><label>Received in</label><select className="select" name="account_id" required>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
            <div className="field"><label>Date</label><input className="input" name="local_date" type="date" defaultValue={new Date().toISOString().slice(0,10)} required /></div>
            <div className="field"><label>Allowance period</label><select className="select" name="allowance_period_id"><option value="">Not linked</option>{periods.map((p) => <option key={p.id} value={p.id}>{p.start_date} to {p.end_date}</option>)}</select></div>
            <div className="field full"><label>Description</label><input className="input" name="description" maxLength={200} required /></div>
            <button className="btn" style={{ gridColumn:"1/-1" }}><Plus size={16} /> Record money received</button>
          </form>
        </section>
      </div>
      <section className="card card-pad" style={{ marginTop:16 }}>
        <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Allowance history</h2>
        <div className="table-wrap"><table className="table"><thead><tr><th>Type</th><th>Description</th><th>Account</th><th>Date</th><th style={{ textAlign:"right" }}>Amount</th></tr></thead><tbody>{transactions.map((tx) => <tr key={tx.id}><td>{tx.entry_type === "allowance" ? "Allowance" : "Additional"}</td><td>{tx.description ?? "-"}</td><td>{accounts.find((a) => a.id === tx.account_id)?.name ?? "-"}</td><td>{tx.local_date}</td><td style={{ textAlign:"right", color:"#059669", fontWeight:800 }}>+{formatPKR(tx.amount)}</td></tr>)}</tbody></table></div>
        {transactions.length === 0 && <div className="empty">No allowance received yet.</div>}
      </section>
    </div>
  );
}
