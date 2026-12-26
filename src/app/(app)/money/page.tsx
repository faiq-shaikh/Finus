import { createClient } from "@/lib/supabase/server";
import { AccountManager } from "@/components/account-manager";
import { AllowanceManager } from "@/components/allowance-manager";
import { PlanningDaysControl } from "@/components/planning-days-control";
import { summarizeAccounts } from "@/lib/finance/accounts";
import { daysBetween, getTodayLocalDate } from "@/lib/utils";
import type { Account, AllowancePeriod, FinancialSettings } from "@/types/database";

export const metadata = { title:"Money" };

export default async function MoneyPage() {
  const supabase = await createClient();
  const { data:{ user } } = await supabase.auth.getUser();
  if (!user) return null;
  const [accountsResult, settingsResult, periodResult] = await Promise.all([
    supabase.from("accounts").select("*").order("name"),
    supabase.from("financial_settings").select("*").eq("user_id",user.id).maybeSingle(),
    supabase.from("allowance_periods").select("*").eq("is_active",true).order("start_date",{ascending:false}).limit(1),
  ]);
  const accounts = (accountsResult.data ?? []) as Account[];
  const settings = (settingsResult.data ?? null) as FinancialSettings | null;
  const period = (periodResult.data?.[0] ?? null) as AllowancePeriod | null;
  const today = getTodayLocalDate(settings?.timezone ?? "Asia/Karachi");
  const nextDate = settings?.next_allowance_date ?? period?.end_date;
  const naturalDays = nextDate ? Math.max(1,daysBetween(today,nextDate)+1) : settings?.tracking_frequency === "weekly" ? 7 : 30;
  const summary = summarizeAccounts(accounts);
  return <div className="page">
    <div className="page-heading"><h1>Money</h1><p>Manage your accounts and allowance in one place.</p></div>
    <div className="grid-2">
      <AllowanceManager accounts={accounts} settings={settings} />
      <section className="card card-pad">
        <h2 style={{ margin:"0 0 8px", fontSize:16 }}>Days until allowance</h2>
        <PlanningDaysControl days={naturalDays} naturalDays={naturalDays} spendableBalance={summary.availableSpendingMoney} />
      </section>
    </div>
    <section style={{ marginTop:18 }}>
      <h2 style={{ margin:"0 0 12px", fontSize:18 }}>Accounts</h2>
      <AccountManager accounts={accounts} />
    </section>
  </div>;
}
