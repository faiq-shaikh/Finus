import { createClient } from "@/lib/supabase/server";
import { FoodManager } from "@/components/food-manager";
import type { FoodPrice } from "@/types/database";
export const metadata={title:"Food Price Database"};
export default async function FoodPricesPage(){
 const supabase=await createClient();const {data}=await supabase.from("food_prices").select("*").order("item_name");
 return <div className="page"><div className="page-heading"><h1>Food price database</h1><p>Maintain local prices for realistic food estimates.</p></div><FoodManager items={(data??[]) as FoodPrice[]}/></div>;
}
