import { createClient } from "@/lib/supabase/server";
import { ExpenseChart,CategoryChart } from "@/components/expense-chart";
import type { ExpenseCategory,Transaction } from "@/types/database";
export const metadata={title:"Reports & Analytics"};
export default async function ReportsPage(){
 const s=await createClient();const[txRes,cRes]=await Promise.all([s.from("transactions").select("*").eq("tx_type","expense").order("local_date",{ascending:true}),s.from("expense_categories").select("*")]);
 const tx=(txRes.data??[])as Transaction[];const cats=(cRes.data??[])as ExpenseCategory[];
 const daily=new Map<string,number>();const category=new Map<string,{amount:number;color:string}>();
 tx.forEach(t=>{daily.set(t.local_date,(daily.get(t.local_date)??0)+Number(t.amount));const c=cats.find(x=>x.id===t.category_id);const key=c?.name??"Uncategorized";const old=category.get(key)??{amount:0,color:c?.color??"#94a3b8"};category.set(key,{amount:old.amount+Number(t.amount),color:old.color});});
 const dailyData=[...daily.entries()].slice(-14).map(([name,amount])=>({name:name.slice(5),amount}));
 const categoryData=[...category.entries()].map(([name,value])=>({name,amount:value.amount,color:value.color}));
 return<div className="page"><div className="page-heading"><h1>Reports &amp; analytics</h1><p>Daily spending and category trends from your transactions.</p></div><div className="grid-2"><section className="card card-pad"><h2 style={{margin:"0 0 12px",fontSize:16}}>Daily expenses</h2>{dailyData.length?<ExpenseChart data={dailyData}/>:<div className="empty">No expense data yet.</div>}</section><section className="card card-pad"><h2 style={{margin:"0 0 12px",fontSize:16}}>Category breakdown</h2>{categoryData.length?<CategoryChart data={categoryData}/>:<div className="empty">No category data yet.</div>}</section></div></div>;
}
