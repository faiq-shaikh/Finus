"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { FinancialSettings } from "@/types/database";

export function SettingsManager({ settings }: { settings:FinancialSettings | null }) {
  const router = useRouter();
  const [error,setError] = useState("");
  const [success,setSuccess] = useState("");

  async function save(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const { data:{user} } = await createClient().auth.getUser();
    if (!user) { setError("Please sign in again."); return; }
    const { error:saveError } = await createClient().from("financial_settings").upsert({
      user_id:user.id,
      emergency_reserve:Number(form.get("emergency_reserve")),
      daily_transport_estimate:Number(form.get("daily_transport_estimate")),
      daily_university_estimate:Number(form.get("daily_university_estimate")),
      meals_per_day:Number(form.get("meals_per_day")),
    },{ onConflict:"user_id" });
    if (saveError) setError(saveError.message);
    else { setSuccess("Settings saved."); router.refresh(); }
  }

  return <section className="card card-pad">
    <h2 style={{ margin:"0 0 8px",fontSize:16 }}>Daily essentials</h2>
    <p className="stat-sub" style={{ marginBottom:14 }}>These amounts are reserved before Finus calculates your food and flexible daily spending.</p>
    {error && <div className="badge badge-red" role="alert" style={{ marginBottom:12 }}>{error}</div>}
    {success && <div className="badge badge-green" role="status" style={{ marginBottom:12 }}>{success}</div>}
    <form className="form-grid" onSubmit={save}>
      <div className="field"><label>Emergency reserve (PKR)</label><input className="input" name="emergency_reserve" type="number" min="0" step="0.01" defaultValue={settings?.emergency_reserve ?? 0} required /></div>
      <div className="field"><label>Daily transport (PKR)</label><input className="input" name="daily_transport_estimate" type="number" min="0" step="0.01" defaultValue={settings?.daily_transport_estimate ?? 0} required /></div>
      <div className="field"><label>Daily university essentials (PKR)</label><input className="input" name="daily_university_estimate" type="number" min="0" step="0.01" defaultValue={settings?.daily_university_estimate ?? 0} required /></div>
      <div className="field"><label>Meals covered per day</label><select className="select" name="meals_per_day" defaultValue={settings?.meals_per_day ?? 3}><option value="0">0 · Mess covers meals</option><option value="1">1 meal</option><option value="2">2 meals</option><option value="3">3 meals</option></select></div>
      <button className="btn" style={{ gridColumn:"1/-1" }}>Save essentials</button>
    </form>
  </section>;
}
