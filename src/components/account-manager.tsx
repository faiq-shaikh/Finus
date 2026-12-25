"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRightLeft, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ACCOUNT_TYPE_META } from "@/lib/constants";
import type { Account, AccountType } from "@/types/database";
import { formatPKR } from "@/lib/utils";

export function AccountManager({ accounts }: { accounts: Account[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submitAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const type = String(form.get("account_type")) as AccountType;
    const balance = Number(form.get("opening_balance"));
    const { error: insertError } = await supabase.from("accounts").insert({
      user_id: user.id,
      name: String(form.get("name")).trim(),
      account_type: type,
      opening_balance: balance,
      current_balance: balance,
      is_active: form.get("is_active") === "on",
      include_in_available: form.get("include_in_available") === "on",
      color: ACCOUNT_TYPE_META[type].defaultColor,
    });
    if (insertError) setError(insertError.message);
    else {
      setSuccess("Account created successfully.");
      event.currentTarget.reset();
      router.refresh();
    }
  }

  async function transfer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("rpc_create_transfer", {
      p_from_account_id: String(form.get("from_account_id")),
      p_to_account_id: String(form.get("to_account_id")),
      p_amount: Number(form.get("amount")),
      p_local_date: String(form.get("local_date")),
      p_description: String(form.get("description") ?? "").trim() || null,
    });
    if (rpcError) setError(rpcError.message);
    else {
      setSuccess("Transfer completed successfully.");
      event.currentTarget.reset();
      router.refresh();
    }
  }

  async function deleteAccount(id: string) {
    if (!window.confirm("Delete this account? This only works if its balance is zero.")) return;
    setError("");
    setSuccess("");
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("rpc_delete_account", { p_account_id: id });
    if (rpcError) setError(rpcError.message);
    else {
      setSuccess("Account deleted.");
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
            <div className="field"><label htmlFor="name">Account name</label><input className="input" id="name" name="name" required maxLength={60} /></div>
            <div className="field"><label htmlFor="account_type">Account type</label>
              <select className="select" id="account_type" name="account_type" defaultValue="cash">
                {Object.entries(ACCOUNT_TYPE_META).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="opening_balance">Opening balance (PKR)</label><input className="input" id="opening_balance" name="opening_balance" type="number" min="0" step="0.01" defaultValue="0" required /></div>
            <div className="field" style={{ justifyContent:"end", gap:10 }}>
              <label><input type="checkbox" name="is_active" defaultChecked /> Active account</label>
              <label><input type="checkbox" name="include_in_available" defaultChecked /> Include in available money</label>
            </div>
            <button className="btn" style={{ gridColumn:"1/-1" }}><Plus size={16} /> Add account</button>
          </form>
        </section>

        <section className="card card-pad">
          <h2 style={{ margin:"0 0 14px", fontSize:16 }}>Transfer between accounts</h2>
          <form className="form-grid" onSubmit={transfer}>
            <div className="field"><label htmlFor="from_account_id">From</label><select className="select" id="from_account_id" name="from_account_id" required>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} — {formatPKR(a.current_balance)}</option>)}</select></div>
            <div className="field"><label htmlFor="to_account_id">To</label><select className="select" id="to_account_id" name="to_account_id" required>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
            <div className="field"><label htmlFor="amount">Amount (PKR)</label><input className="input" id="amount" name="amount" type="number" min="0.01" step="0.01" required /></div>
            <div className="field"><label htmlFor="local_date">Date</label><input className="input" id="local_date" name="local_date" type="date" defaultValue={new Date().toISOString().slice(0,10)} required /></div>
            <div className="field full"><label htmlFor="description">Description (optional)</label><input className="input" id="description" name="description" maxLength={200} /></div>
            <button className="btn" style={{ gridColumn:"1/-1" }}><ArrowRightLeft size={16} /> Transfer</button>
          </form>
        </section>
      </div>

      <div className="grid-3" style={{ marginTop:16 }}>
        {accounts.map((account) => (
          <article className="card account-card" key={account.id}>
            <div className="account-card-header">
              <div className="account-icon" style={{ background:account.color }}>{account.account_type === "cash" ? "Rs" : "A"}</div>
              <button className="btn btn-secondary icon-btn" title="Delete account" aria-label={`Delete ${account.name}`} onClick={() => deleteAccount(account.id)}><Trash2 size={15} /></button>
            </div>
            <p style={{ margin:"15px 0 4px", color:"#64748b", fontSize:12 }}>{account.name}</p>
            <strong style={{ fontSize:21 }}>{formatPKR(account.current_balance)}</strong>
            <p style={{ margin:"9px 0 0", color:"#94a3b8", fontSize:11 }}>{ACCOUNT_TYPE_META[account.account_type].label}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
