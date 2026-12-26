"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { SAMPLE_FOOD_PRICES } from "@/lib/constants";
import { formatPKR, getTodayLocalDate } from "@/lib/utils";
import type { FoodPrice } from "@/types/database";

export function FoodManager({ items }: { items: FoodPrice[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const { data:{user} } = await createClient().auth.getUser();
    if (!user) { setError("Please sign in again."); return; }
    const { error:addError } = await createClient().from("food_prices").insert({
      user_id:user.id,
      item_name:String(form.get("item_name")).trim(),
      price:Number(form.get("price")),
      unit:String(form.get("unit")).trim(),
      category:String(form.get("category")).trim(),
      shop:String(form.get("shop") || "").trim() || null,
      is_sample:false,
      last_updated:getTodayLocalDate(),
    });
    if (addError) setError(addError.message);
    else { setSuccess("Food price added."); event.currentTarget.reset(); router.refresh(); }
  }

  async function importSamples() {
    setError("");
    setSuccess("");
    const { data:{user} } = await createClient().auth.getUser();
    if (!user) { setError("Please sign in again."); return; }
    const rows = SAMPLE_FOOD_PRICES.map((item) => ({ ...item,user_id:user.id,is_sample:true,last_updated:getTodayLocalDate() }));
    const { error:insertError } = await createClient().from("food_prices").insert(rows);
    if (insertError) setError(insertError.message);
    else { setSuccess("Sample prices imported. Verify and edit these values against local prices."); router.refresh(); }
  }

  async function update(event: React.FormEvent<HTMLFormElement>, item: FoodPrice) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const { error:updateError } = await createClient().from("food_prices").update({
      item_name:String(form.get("item_name")).trim(),
      price:Number(form.get("price")),
      unit:String(form.get("unit")).trim(),
      category:String(form.get("category")).trim(),
      shop:String(form.get("shop") || "").trim() || null,
      is_sample:false,
      last_updated:getTodayLocalDate(),
    }).eq("id",item.id);
    if (updateError) setError(updateError.message);
    else { setSuccess("Food price updated."); setEditing(null); router.refresh(); }
  }

  async function remove(item: FoodPrice) {
    if (!window.confirm(`Remove ${item.item_name} from your saved food prices?`)) return;
    setError("");
    const { error:deleteError } = await createClient().from("food_prices").delete().eq("id",item.id);
    if (deleteError) setError(deleteError.message);
    else { setSuccess("Food price removed."); router.refresh(); }
  }

  return <section className="card card-pad">
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"start", gap:12, marginBottom:12 }}>
      <div><h2 style={{ margin:0,fontSize:16 }}>Food prices</h2><p className="stat-sub">Editable prices help Finus calculate meal levels and suggestions.</p></div>
      {items.length === 0 && <button type="button" className="btn btn-secondary" onClick={importSamples}>Load 10 sample prices</button>}
    </div>
    {error && <div className="badge badge-red" role="alert" style={{ marginBottom:10 }}>{error}</div>}
    {success && <div className="badge badge-green" role="status" style={{ marginBottom:10 }}>{success}</div>}
    <form className="form-grid" onSubmit={add} style={{ marginBottom:18 }}>
      <div className="field"><label>Food item</label><input className="input" name="item_name" required maxLength={80} /></div>
      <div className="field"><label>Price (PKR)</label><input className="input" name="price" type="number" min="0" step="0.01" required /></div>
      <div className="field"><label>Unit</label><input className="input" name="unit" defaultValue="1 item" required /></div>
      <div className="field"><label>Category</label><input className="input" name="category" defaultValue="Meals" required /></div>
      <div className="field"><label>Shop (optional)</label><input className="input" name="shop" /></div>
      <button className="btn" style={{ gridColumn:"1/-1" }}>Add price</button>
    </form>
    <div style={{ display:"grid", gap:8 }}>
      {items.map((item) => editing === item.id
        ? <form key={item.id} className="form-grid" onSubmit={(event) => update(event,item)} style={{ padding:"12px 0", borderTop:"1px solid #edf0f4" }}>
            <div className="field"><label>Item</label><input className="input" name="item_name" defaultValue={item.item_name} required /></div>
            <div className="field"><label>Price</label><input className="input" name="price" type="number" min="0" step="0.01" defaultValue={item.price} required /></div>
            <div className="field"><label>Unit</label><input className="input" name="unit" defaultValue={item.unit} required /></div>
            <div className="field"><label>Category</label><input className="input" name="category" defaultValue={item.category} required /></div>
            <div className="field"><label>Shop</label><input className="input" name="shop" defaultValue={item.shop ?? ""} /></div>
            <div style={{ display:"flex", gap:8, alignItems:"end" }}><button className="btn">Save</button><button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button></div>
          </form>
        : <div key={item.id} style={{ display:"grid", gridTemplateColumns:"1fr auto auto", alignItems:"center", gap:10, padding:"8px 0", borderTop:"1px solid #edf0f4" }}>
            <div><strong>{item.item_name}</strong>{item.is_sample && <span className="badge" style={{ marginLeft:7 }}>Sample · verify</span>}<div className="stat-sub">{item.unit}{item.shop ? ` · ${item.shop}` : ""}</div></div>
            <strong>{formatPKR(item.price)}</strong>
            <div style={{ display:"flex", gap:6 }}><button className="btn btn-secondary" onClick={() => setEditing(item.id)}>Edit</button><button className="btn btn-secondary" onClick={() => remove(item)}>Remove</button></div>
          </div>)}
      {items.length === 0 && <p className="empty">Add or load sample prices to enable daily meal planning.</p>}
    </div>
  </section>;
}
