"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { SAMPLE_FOOD_PRICES } from "@/lib/constants";
import { formatPKR } from "@/lib/utils";
import type { FoodPrice } from "@/types/database";

export function FoodManager({ items }: { items: FoodPrice[] }) {
 const router=useRouter(); const [error,setError]=useState(""); const [success,setSuccess]=useState("");
 async function add(event:React.FormEvent<HTMLFormElement>) {
  event.preventDefault();setError("");setSuccess("");
  const form=new FormData(event.currentTarget);const supabase=createClient();
  const {data:{user}}=await supabase.auth.getUser();if(!user)return;
  const {error:insertError}=await supabase.from("food_prices").insert({user_id:user.id,item_name:String(form.get("item_name")).trim(),price:Number(form.get("price")),unit:String(form.get("unit")).trim(),category:String(form.get("category")).trim(),shop:String(form.get("shop")||"").trim()||null,is_sample:false,last_updated:String(form.get("last_updated"))});
  if(insertError)setError(insertError.message);else{setSuccess("Food price added.");event.currentTarget.reset();router.refresh();}
 }
 async function importSamples() {
  setError("");setSuccess("");const supabase=createClient();
  const {data:{user}}=await supabase.auth.getUser();if(!user)return;
  const rows=SAMPLE_FOOD_PRICES.map(x=>({...x,user_id:user.id,is_sample:true,last_updated:new Date().toISOString().slice(0,10)}));
  const {error:insertError}=await supabase.from("food_prices").insert(rows);
  if(insertError)setError(insertError.message);else{setSuccess("Starter prices imported. These values are unverified samples.");router.refresh();}
 }
 return <div>{error&&<div className="badge badge-red" style={{marginBottom:12}}>{error}</div>}{success&&<div className="badge badge-green" style={{marginBottom:12}}>{success}</div>}
 <section className="card card-pad" style={{marginBottom:16}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}><h2 style={{margin:0,fontSize:16}}>Add food price</h2>{items.length===0&&<button className="btn btn-secondary" onClick={importSamples}>Import starter values</button>}</div>
 <form className="form-grid" onSubmit={add}><div className="field"><label>Food item</label><input className="input" name="item_name" required /></div><div className="field"><label>Price (PKR)</label><input className="input" name="price" type="number" min="0" step="0.01" required /></div><div className="field"><label>Quantity or unit</label><input className="input" name="unit" defaultValue="1 item" required /></div><div className="field"><label>Category</label><input className="input" name="category" defaultValue="Meals" required /></div><div className="field"><label>Shop (optional)</label><input className="input" name="shop" /></div><div className="field"><label>Last updated</label><input className="input" name="last_updated" type="date" defaultValue={new Date().toISOString().slice(0,10)} required /></div><button className="btn" style={{gridColumn:"1/-1"}}><Plus size={16}/> Add price</button></form></section>
 <section className="card card-pad"><h2 style={{margin:"0 0 14px",fontSize:16}}>Your food prices</h2><div className="table-wrap"><table className="table"><thead><tr><th>Item</th><th>Category</th><th>Unit</th><th>Shop</th><th style={{textAlign:"right"}}>Price</th></tr></thead><tbody>{items.map(item=><tr key={item.id}><td>{item.item_name}{item.is_sample&&<span className="badge" style={{marginLeft:8}}>Sample</span>}</td><td>{item.category}</td><td>{item.unit}</td><td>{item.shop??"-"}</td><td style={{textAlign:"right",fontWeight:800}}>{formatPKR(item.price)}</td></tr>)}</tbody></table></div>{items.length===0&&<div className="empty">No personal food prices yet.</div>}</section>
 </div>;
}
