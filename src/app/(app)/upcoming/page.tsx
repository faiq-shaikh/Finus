import { createClient } from "@/lib/supabase/server";
import { UpcomingManager } from "@/components/upcoming-manager";
import type { Account, ExpenseCategory, UpcomingExpense } from "@/types/database";

export const metadata = { title:"Upcoming Expenses" };

export default async function UpcomingPage() {
  const supabase = await createClient();
  const [itemsRes,categoriesRes,accountsRes] = await Promise.all([
    supabase.from("upcoming_expenses").select("*").order("due_date",{ascending:true}),
    supabase.from("expense_categories").select("*").order("name"),
    supabase.from("accounts").select("*").order("name"),
  ]);
  return <div className="page"><div className="page-heading"><h1>Upcoming expenses</h1><p>Plan payments and reserve money before they are due.</p></div><UpcomingManager items={(itemsRes.data ?? []) as UpcomingExpense[]} categories={(categoriesRes.data ?? []) as ExpenseCategory[]} accounts={(accountsRes.data ?? []) as Account[]} /></div>;
}
