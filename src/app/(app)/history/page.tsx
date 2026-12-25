import { createClient } from "@/lib/supabase/server";
import { buildHistoryMonths } from "@/lib/finance/history";
import { formatPKR } from "@/lib/utils";
import type { AllowanceTransaction, ExpenseCategory, Transaction } from "@/types/database";
export const metadata={title:"History"};
export default async function HistoryPage(){
 const s=await createClient();
 const [txRes,allowRes,categoriesRes]=await Promise.all([s.from("transactions").select("*").order("local_date",{ascending:false}),s.from("allowance_transactions").select("*").order("local_date",{ascending:false}),s.from("expense_categories").select("*")]);
 const tx=(txRes.data??[]) as Transaction[];const allow=(allowRes.data??[]) as AllowanceTransaction[];const categories=(categoriesRes.data??[]) as ExpenseCategory[];
 const months=buildHistoryMonths(tx,allow,categories);
 return<div className="page"><div className="page-heading"><h1>History</h1><p>Monthly and weekly spending records derived from your real transaction dates.</p></div> <div className="grid-3">{months.map(month=><article className="card card-pad" key={month.monthKey}><div style={{display:"flex",justifyContent:"space-between",alignItems:"start"}}><div><h2 style={{margin:"0 0 4px",fontSize:16}}>{month.label}</h2><p className="stat-sub">{month.transactionCount} transactions</p></div><span className="badge">{month.weeks.length} weeks</span></div><div style={{marginTop:16,display:"grid",gap:8,fontSize:13}}><div style={{display:"flex",justifyContent:"space-between"}}><span>Allowance</span><strong>{formatPKR(month.totalAllowance+month.additionalAllowance)}</strong></div><div style={{display:"flex",justifyContent:"space-between"}}><span>Expenses</span><strong className="negative">{formatPKR(month.totalExpenses)}</strong></div><div style={{display:"flex",justifyContent:"space-between"}}><span>Remaining</span><strong className="positive">{formatPKR(month.remainingBalance)}</strong></div></div></article>)}</div>{months.length===0&&<div className="empty card" style={{marginTop:16}}>No historical records yet.</div>}</div>;
}
