import { createClient } from "@/lib/supabase/server";
import { DebtManager } from "@/components/debt-manager";
import { UpcomingManager } from "@/components/upcoming-manager";
import type { Account, Debt, UpcomingExpense } from "@/types/database";

export const metadata = { title:"Plan" };

export default async function PlanPage() {
  const supabase = await createClient();
  const [itemsResult, debtsResult, accountsResult] = await Promise.all([
    supabase.from("upcoming_expenses").select("*").order("due_date",{ascending:true}),
    supabase.from("debts").select("*").order("created_at",{ascending:false}),
    supabase.from("accounts").select("*").eq("is_active",true).order("name"),
  ]);
  return <div className="page">
    <div className="page-heading"><h1>Plan</h1><p>Keep track of payments due and money owed.</p></div>
    <UpcomingManager items={(itemsResult.data ?? []) as UpcomingExpense[]} accounts={(accountsResult.data ?? []) as Account[]} />
    <section style={{ marginTop:20 }}>
      <h2 style={{ margin:"0 0 12px", fontSize:18 }}>People and debts</h2>
      <DebtManager debts={(debtsResult.data ?? []) as Debt[]} accounts={(accountsResult.data ?? []) as Account[]} />
    </section>
  </div>;
}
