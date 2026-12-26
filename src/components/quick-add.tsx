"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatPKR, getTodayLocalDate } from "@/lib/utils";
import type { Account, ExpenseCategory } from "@/types/database";

type AddType = "expense" | "income" | "transfer";

export function QuickAdd({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [type, setType] = useState<AddType>("expense");
  const [fromAccountId, setFromAccountId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    Promise.all([
      supabase.from("accounts").select("*").eq("is_active", true).order("name"),
      supabase.from("expense_categories").select("*").order("name"),
    ]).then(([accountsResult, categoriesResult]) => {
      if (accountsResult.error) setError(accountsResult.error.message);
      else setAccounts((accountsResult.data ?? []) as Account[]);
      if (categoriesResult.error) setError(categoriesResult.error.message);
      else setCategories((categoriesResult.data ?? []) as ExpenseCategory[]);
    });
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    const form = new FormData(event.currentTarget);
    const supabase = createClient();
    const amount = Number(form.get("amount"));
    const accountId = String(form.get("account_id") ?? "");
    const date = String(form.get("local_date") ?? getTodayLocalDate());
    const description = String(form.get("description") ?? "").trim();

    try {
      const result = type === "expense"
        ? await supabase.rpc("rpc_create_expense", {
            p_account_id: accountId,
            p_category_id: String(form.get("category_id") ?? "") || null,
            p_amount: amount,
            p_description: description || "Expense",
            p_occurred_at: new Date(`${date}T12:00:00`).toISOString(),
            p_local_date: date,
            p_notes: null,
          })
        : type === "income"
          ? await supabase.rpc("rpc_record_allowance", {
              p_account_id: accountId,
              p_period_id: null,
              p_entry_type: "additional",
              p_amount: amount,
              p_local_date: date,
              p_description: description || "Money received",
            })
          : await supabase.rpc("rpc_create_transfer", {
              p_from_account_id: accountId,
              p_to_account_id: String(form.get("to_account_id") ?? ""),
              p_amount: amount,
              p_local_date: date,
              p_description: description || null,
            });
      if (result.error) {
        setError(result.error.message);
        return;
      }
      router.refresh();
      onClose();
    } catch (addError) {
      setError(addError instanceof Error ? addError.message : "Unable to save this transaction.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} style={{ position:"fixed", inset:0, zIndex:80, background:"rgba(15,23,42,.45)", display:"grid", placeItems:"center", padding:16 }}>
      <section role="dialog" aria-modal="true" aria-labelledby="quick-add-title" className="card card-pad" style={{ width:"min(100%, 480px)" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
          <h2 id="quick-add-title" style={{ margin:0 }}>Add transaction</h2>
          <button type="button" className="btn btn-secondary icon-btn" aria-label="Close" onClick={onClose}>×</button>
        </div>
        <div className="field" style={{ marginBottom:14 }}>
          <label htmlFor="quick-add-type">Type</label>
          <select id="quick-add-type" className="select" value={type} onChange={(event) => setType(event.target.value as AddType)}>
            <option value="expense">Expense</option><option value="income">Money in</option><option value="transfer">Transfer</option>
          </select>
        </div>
        {error && <div className="badge badge-red" role="alert" style={{ display:"block", marginBottom:12 }}>{error}</div>}
        <form className="form-grid" onSubmit={submit}>
          <div className="field"><label>Amount (PKR)</label><input className="input" name="amount" type="number" min="0.01" step="0.01" required /></div>
          <div className="field"><label>Date</label><input className="input" name="local_date" type="date" defaultValue={getTodayLocalDate()} required /></div>
          <div className="field">
            <label>{type === "transfer" ? "From account" : "Account"}</label>
            <select className="select" name="account_id" required value={fromAccountId || accounts[0]?.id || ""} onChange={(event) => setFromAccountId(event.target.value)}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name} — {formatPKR(account.current_balance)}</option>)}</select>
          </div>
          {type === "transfer" && <div className="field"><label>To account</label><select className="select" name="to_account_id" required>{accounts.filter((account) => account.id !== (fromAccountId || accounts[0]?.id)).map((account) => <option key={account.id} value={account.id}>{account.name} — {formatPKR(account.current_balance)}</option>)}</select></div>}
          {type === "expense" && <div className="field"><label>Category</label><select className="select" name="category_id">{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>}
          <div className="field full"><label>Note (optional)</label><input className="input" name="description" maxLength={200} /></div>
          <button className="btn" style={{ gridColumn:"1/-1" }} disabled={saving || accounts.length === 0 || (type === "transfer" && accounts.length < 2)}>
            {saving ? "Saving…" : "Save"}
          </button>
          {accounts.length === 0 && <p className="stat-sub" style={{ gridColumn:"1/-1" }}>Add an active account in Money before recording transactions.</p>}
        </form>
      </section>
    </div>
  );
}
