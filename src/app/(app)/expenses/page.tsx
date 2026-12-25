import { createClient } from "@/lib/supabase/server";
import { ExpenseManager } from "@/components/expense-manager";
import type { Account, ExpenseCategory, Transaction } from "@/types/database";

export const metadata = { title: "Expenses" };

export default async function ExpensesPage() {
  const supabase = await createClient();
  const [accountsRes, categoriesRes, transactionsRes] = await Promise.all([
    supabase.from("accounts").select("*").order("name"),
    supabase.from("expense_categories").select("*").order("name"),
    supabase.from("transactions").select("*").eq("tx_type","expense").order("occurred_at",{ascending:false}).limit(250),
  ]);
  return (
    <div className="page">
      <div className="page-heading"><h1>Expenses</h1><p>Add spending and choose the account used to pay.</p></div>
      <ExpenseManager
        accounts={(accountsRes.data ?? []) as Account[]}
        categories={(categoriesRes.data ?? []) as ExpenseCategory[]}
        transactions={(transactionsRes.data ?? []) as Transaction[]}
      />
    </div>
  );
}
