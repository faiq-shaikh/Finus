import { createClient } from "@/lib/supabase/server";
import { HistoryView } from "@/components/history-view";
import { getTodayLocalDate } from "@/lib/utils";
import type { Account, ExpenseCategory, Transaction } from "@/types/database";

export const metadata = { title:"History" };

export default async function HistoryPage() {
  const supabase = await createClient();
  const [transactionsResult,categoriesResult,accountsResult,settingsResult] = await Promise.all([
    supabase.from("transactions").select("*").order("local_date",{ascending:false}).limit(1000),
    supabase.from("expense_categories").select("*").order("name"),
    supabase.from("accounts").select("*").order("name"),
    supabase.from("financial_settings").select("timezone").maybeSingle(),
  ]);
  return <div className="page">
    <div className="page-heading"><h1>History</h1><p>Review spending by week or month, category, and account.</p></div>
    <HistoryView
      transactions={(transactionsResult.data ?? []) as Transaction[]}
      categories={(categoriesResult.data ?? []) as ExpenseCategory[]}
      accounts={(accountsResult.data ?? []) as Account[]}
      today={getTodayLocalDate(settingsResult.data?.timezone ?? "Asia/Karachi")}
    />
  </div>;
}
