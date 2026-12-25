import { createClient } from "@/lib/supabase/server";
import { AccountManager } from "@/components/account-manager";
import { summarizeAccounts } from "@/lib/finance/accounts";
import { formatPKR } from "@/lib/utils";
import type { Account } from "@/types/database";

export const metadata = { title: "Accounts" };

export default async function AccountsPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("accounts").select("*").order("created_at");
  const accounts = (data ?? []) as Account[];
  const summary = summarizeAccounts(accounts);
  return (
    <div className="page">
      <div className="page-heading"><h1>Accounts</h1><p>Manage money across all of your personal accounts.</p></div>
      <div className="stat-grid" style={{ marginBottom:16 }}>
        <div className="card stat-card"><div className="stat-label">Combined balance</div><div className="stat-value positive">{formatPKR(summary.totalBalance)}</div></div>
        <div className="card stat-card"><div className="stat-label">Cash</div><div className="stat-value">{formatPKR(summary.cashBalance)}</div></div>
        <div className="card stat-card"><div className="stat-label">Digital money</div><div className="stat-value">{formatPKR(summary.digitalBalance)}</div></div>
        <div className="card stat-card"><div className="stat-label">Active accounts</div><div className="stat-value">{summary.activeCount}</div></div>
      </div>
      <AccountManager accounts={accounts} />
    </div>
  );
}
