import { createClient } from "@/lib/supabase/server";
import { AllowanceManager } from "@/components/allowance-manager";
import type { Account, AllowancePeriod, AllowanceTransaction } from "@/types/database";

export const metadata = { title: "Allowance" };

export default async function AllowancePage() {
  const supabase = await createClient();
  const [accountsRes, periodsRes, txRes] = await Promise.all([
    supabase.from("accounts").select("*").order("name"),
    supabase.from("allowance_periods").select("*").order("start_date",{ascending:false}),
    supabase.from("allowance_transactions").select("*").order("local_date",{ascending:false}).limit(250),
  ]);
  return (
    <div className="page">
      <div className="page-heading"><h1>Allowance</h1><p>Manage weekly or monthly allowance and additional money received.</p></div>
      <AllowanceManager accounts={(accountsRes.data ?? []) as Account[]} periods={(periodsRes.data ?? []) as AllowancePeriod[]} transactions={(txRes.data ?? []) as AllowanceTransaction[]} />
    </div>
  );
}
