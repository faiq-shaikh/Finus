import { createClient } from "@/lib/supabase/server";
import { CategoryManager } from "@/components/category-manager";
import { FoodManager } from "@/components/food-manager";
import { SettingsManager } from "@/components/settings-manager";
import type { ExpenseCategory, FinancialSettings, FoodPrice } from "@/types/database";

export const metadata = { title:"Settings" };

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data:{user} } = await supabase.auth.getUser();
  if (!user) return null;
  const [settingsResult,categoriesResult,pricesResult] = await Promise.all([
    supabase.from("financial_settings").select("*").eq("user_id",user.id).maybeSingle(),
    supabase.from("expense_categories").select("*").order("name"),
    supabase.from("food_prices").select("*").order("item_name"),
  ]);
  return <div className="page">
    <div className="page-heading"><h1>Settings</h1><p>Set the essentials and prices Finus uses for your daily food plan.</p></div>
    <SettingsManager settings={(settingsResult.data ?? null) as FinancialSettings | null} />
    <div className="grid-2" style={{ marginTop:16,alignItems:"start" }}>
      <CategoryManager categories={(categoriesResult.data ?? []) as ExpenseCategory[]} />
      <FoodManager items={(pricesResult.data ?? []) as FoodPrice[]} />
    </div>
  </div>;
}
