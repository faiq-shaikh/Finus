"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRightLeft, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Account, AccountType } from "@/types/database";
import { formatPKR, getTodayLocalDate } from "@/lib/utils";

export function AccountManager({ accounts }: { accounts: Account[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [transferFrom, setTransferFrom] = useState("");
  const activeAccounts = accounts.filter((account) => account.is_active);
  const transferSourceId = activeAccounts.some((account) => account.id === transferFrom)
    ? transferFrom
    : activeAccounts[0]?.id ?? "";

  async function submitAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setError("Please sign in again.");
      return;
    }
    const savings = form.get("is_savings") === "on";
    const accountType: AccountType = savings ? "savings" : "cash";
    const balance = Number(form.get("opening_balance"));
    const { error: insertError } = await supabase.from("accounts").insert({
      user_id: user.id,
      name: String(form.get("name")).trim(),
      account_type: accountType,
      opening_balance: balance,
      current_balance: balance,
      is_active: true,
      include_in_available: !savings,
      color: savings ? "#8b5cf6" : "#10b981",
    });
    if (insertError) setError(insertError.message);
    else {
      setSuccess("Account added.");
      event.currentTarget.reset();
      router.refresh();
    }
  }

  async function updateAccount(account: Account, changes: Partial<Account>) {
    setError("");
    setSuccess("");
    const savings = changes.account_type === "savings";
    const { error: updateError } = await createClient().from("accounts").update({
      ...changes,
      ...(changes.account_type ? { include_in_available: !savings } : {}),
    }).eq("id", account.id);
    if (updateError) setError(updateError.message);
    else {
      setSuccess("Account updated.");
      router.refresh();
    }
  }

  async function transfer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const { error: rpcError } = await createClient().rpc("rpc_create_transfer", {
      p_from_account_id: String(form.get("from_account_id")),
      p_to_account_id: String(form.get("to_account_id")),
      p_amount: Number(form.get("amount")),
      p_local_date: String(form.get("local_date")),
      p_description: String(form.get("description") ?? "").trim() || null,
    });
    if (rpcError) setError(rpcError.message);
    else {
      setSuccess("Transfer completed.");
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
          <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Add account</h2>
          <form className="form-grid" onSubmit={submitAccount}>
            <div className="field"><label>Account name</label><input className="input" name="name" placeholder="Cash, Easypaisa, or Bank" required maxLength={60} /></div>
            <div className="field"><label>Opening balance (PKR)</label><input className="input" name="opening_balance" type="number" min="0" step="0.01" defaultValue="0" required /></div>
            <label className="field" style={{ justifyContent:"center" }}><span><input type="checkbox" name="is_savings" /> Savings account (excluded from daily spending)</span></label>
            <button className="btn" style={{ gridColumn:"1/-1" }}><Plus size={16} /> Add account</button>
          </form>
        </section>
        <section className="card card-pad">
          <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Transfer between accounts</h2>
          <form className="form-grid" onSubmit={transfer}>
            <div className="field"><label>From</label><select className="select" name="from_account_id" required value={transferSourceId} onChange={(event) => setTransferFrom(event.target.value)}>{activeAccounts.map((account) => <option key={account.id} value={account.id}>{account.name} — {formatPKR(account.current_balance)}</option>)}</select></div>
            <div className="field"><label>To</label><select className="select" name="to_account_id" required>{activeAccounts.filter((account) => account.id !== transferSourceId).map((account) => <option key={account.id} value={account.id}>{account.name} — {formatPKR(account.current_balance)}</option>)}</select></div>
            <div className="field"><label>Amount (PKR)</label><input className="input" name="amount" type="number" min="0.01" step="0.01" required /></div>
            <div className="field"><label>Date</label><input className="input" name="local_date" type="date" defaultValue={getTodayLocalDate()} required /></div>
            <div className="field full"><label>Note (optional)</label><input className="input" name="description" maxLength={200} /></div>
            <button className="btn" style={{ gridColumn:"1/-1" }} disabled={activeAccounts.length < 2}><ArrowRightLeft size={16} /> Transfer</button>
          </form>
        </section>
      </div>
      <section className="card card-pad" style={{ marginTop:16 }}>
        <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Your money</h2>
        {accounts.length === 0 && <div className="empty">Add your first account to get started.</div>}
        <div style={{ display:"grid", gap:10 }}>
          {accounts.map((account) => <article key={account.id} style={{ display:"grid", gridTemplateColumns:"1fr auto", alignItems:"center", gap:12, padding:"12px 0", borderBottom:"1px solid #edf0f4" }}>
            <div><strong>{account.name}</strong><div className="stat-sub">{formatPKR(account.current_balance)}{account.account_type === "savings" ? " · Savings" : ""}</div></div>
            <div style={{ display:"flex", alignItems:"center", gap:14, fontSize:12 }}>
              <label><input type="checkbox" checked={account.is_active} onChange={(event) => updateAccount(account, { is_active:event.target.checked })} /> Active</label>
              <label><input type="checkbox" checked={account.account_type === "savings"} onChange={(event) => updateAccount(account, { account_type:event.target.checked ? "savings" : "cash" })} /> Savings</label>
            </div>
          </article>)}
        </div>
      </section>
    </div>
  );
}
