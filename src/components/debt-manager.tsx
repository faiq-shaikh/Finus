"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatPKR, getTodayLocalDate } from "@/lib/utils";
import type { Account, Debt } from "@/types/database";

export function DebtManager({ debts, accounts }: { debts: Debt[]; accounts: Account[] }) {
  const router = useRouter();
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");

  async function createDebt(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSuccess("");
    const form=new FormData(event.currentTarget);
    const supabase=createClient();
    const {error:insertError}=await supabase.rpc("rpc_create_debt",{
      p_person_name:String(form.get("person_name")).trim(),
      p_debt_type:String(form.get("debt_type")),
      p_amount:Number(form.get("principal_amount")),
      p_account_id:String(form.get("account_id")),
      p_record_date:String(form.get("record_date")),
      p_due_date:String(form.get("due_date") || "") || null,
      p_description:String(form.get("description") || "").trim() || null,
    });
    if(insertError)setError(insertError.message); else {setSuccess("Debt added and account balance updated.");event.currentTarget.reset();router.refresh();}
  }

  async function repay(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();setError("");setSuccess("");
    const form=new FormData(event.currentTarget);
    const supabase=createClient();
    const {error:rpcError}=await supabase.rpc("rpc_record_debt_payment",{
      p_debt_id:String(form.get("debt_id")),p_account_id:String(form.get("account_id")),
      p_amount:Number(form.get("amount")),p_payment_date:String(form.get("payment_date")),
      p_notes:String(form.get("notes") || "").trim() || null,
    });
    if(rpcError)setError(rpcError.message); else {setSuccess("Payment recorded.");event.currentTarget.reset();router.refresh();}
  }

  const iOwe=debts.filter(d=>d.debt_type==="i_owe").reduce((s,d)=>s+Number(d.remaining_amount),0);
  const owedToMe=debts.filter(d=>d.debt_type==="owed_to_me").reduce((s,d)=>s+Number(d.remaining_amount),0);

  return <div>
    {error&&<div className="badge badge-red" style={{marginBottom:12}}>{error}</div>}
    {success&&<div className="badge badge-green" style={{marginBottom:12}}>{success}</div>}
    <div className="stat-grid" style={{marginBottom:16}}>
      <div className="card stat-card"><div className="stat-label">Money I owe</div><div className="stat-value negative">{formatPKR(iOwe)}</div></div>
      <div className="card stat-card"><div className="stat-label">Owed to me</div><div className="stat-value positive">{formatPKR(owedToMe)}</div></div>
    </div>
    <div className="grid-2">
      <section className="card card-pad"><h2 style={{margin:"0 0 14px",fontSize:16}}>Add debt record</h2><form className="form-grid" onSubmit={createDebt}>
        <div className="field"><label>Person name</label><input className="input" name="person_name" maxLength={80} required /></div>
        <div className="field"><label>Type</label><select className="select" name="debt_type"><option value="i_owe">I owe them</option><option value="owed_to_me">They owe me</option></select></div>
        <div className="field"><label>Amount (PKR)</label><input className="input" name="principal_amount" type="number" min="0.01" step="0.01" required /></div>
        <div className="field"><label>Account</label><select className="select" name="account_id" required>{accounts.map(a=><option key={a.id} value={a.id}>{a.name} — {formatPKR(a.current_balance)}</option>)}</select></div>
        <div className="field"><label>Record date</label><input className="input" name="record_date" type="date" defaultValue={getTodayLocalDate()} required /></div>
        <div className="field full"><label>Due date (optional)</label><input className="input" name="due_date" type="date" /></div>
        <div className="field full"><label>Description</label><textarea className="textarea" name="description" maxLength={300} /></div>
        <button className="btn" style={{gridColumn:"1/-1"}}><Plus size={16}/> Add record</button>
      </form></section>
      <section className="card card-pad"><h2 style={{margin:"0 0 14px",fontSize:16}}>Record repayment</h2><form className="form-grid" onSubmit={repay}>
        <div className="field full"><label>Debt</label><select className="select" name="debt_id" required>{debts.filter(d=>d.status!=="paid").map(d=><option key={d.id} value={d.id}>{d.person_name} — {formatPKR(d.remaining_amount)} remaining</option>)}</select></div>
        <div className="field"><label>Amount (PKR)</label><input className="input" name="amount" type="number" min="0.01" step="0.01" required /></div>
        <div className="field"><label>Account</label><select className="select" name="account_id" required>{accounts.map(a=><option key={a.id} value={a.id}>{a.name} — {formatPKR(a.current_balance)}</option>)}</select></div>
        <div className="field full"><label>Payment date</label><input className="input" name="payment_date" type="date" defaultValue={getTodayLocalDate()} required /></div>
        <div className="field full"><label>Notes</label><input className="input" name="notes" maxLength={240} /></div>
        <button className="btn" style={{gridColumn:"1/-1"}}>Record payment</button>
      </form></section>
    </div>
    <section className="card card-pad" style={{marginTop:16}}><h2 style={{margin:"0 0 14px",fontSize:16}}>Debt history</h2><div className="table-wrap"><table className="table"><thead><tr><th>Person</th><th>Type</th><th>Due</th><th>Status</th><th style={{textAlign:"right"}}>Remaining</th></tr></thead><tbody>{debts.map(d=><tr key={d.id}><td>{d.person_name}</td><td>{d.debt_type==="i_owe"?"I owe":"Owed to me"}</td><td>{d.due_date ?? "-"}</td><td><span className={`badge ${d.status==="paid"?"badge-green":""}`}>{d.status}</span></td><td style={{textAlign:"right",fontWeight:800}}>{formatPKR(d.remaining_amount)}</td></tr>)}</tbody></table></div>{debts.length===0&&<div className="empty">No debt records.</div>}</section>
  </div>;
}
