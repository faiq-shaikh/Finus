import { createClient } from "@/lib/supabase/server";
import { DebtManager } from "@/components/debt-manager";
import type { Account,Debt } from "@/types/database";

export const metadata={title:"People & Debts"};

export default async function DebtsPage(){
 const supabase=await createClient();
 const [debtRes,accountRes]=await Promise.all([supabase.from("debts").select("*").order("created_at",{ascending:false}),supabase.from("accounts").select("*").order("name")]);
 return <div className="page"><div className="page-heading"><h1>People &amp; debts</h1><p>Track money you owe and money owed to you.</p></div><DebtManager debts={(debtRes.data??[]) as Debt[]} accounts={(accountRes.data??[]) as Account[]}/></div>;
}
