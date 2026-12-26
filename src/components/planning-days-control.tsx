"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatPKR, getTodayLocalDate } from "@/lib/utils";

export function PlanningDaysControl({
  days,
  naturalDays,
  spendableBalance,
}: {
  days: number;
  naturalDays: number;
  spendableBalance: number;
}) {
  const router = useRouter();
  const [value, setValue] = useState(String(days));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const plannedDailyAmount = spendableBalance / Math.max(1, Number(value) || 1);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved(false);
    const daysToPlan = Number(value);
    if (!Number.isInteger(daysToPlan) || daysToPlan < 1 || daysToPlan > 365) {
      setError("Choose between 1 and 365 days.");
      return;
    }

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setError("Please sign in again to save your plan.");
      return;
    }

    const targetAllowanceDate = new Date(
      Date.parse(`${getTodayLocalDate()}T00:00:00Z`) + (daysToPlan - 1) * 86_400_000
    ).toISOString().slice(0, 10);
    const { error: updateError } = await supabase
      .from("financial_settings")
      .update({ next_allowance_date: targetAllowanceDate })
      .eq("user_id", user.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    setSaved(true);
    router.refresh();
  }

  async function reset() {
    setError("");
    setSaved(false);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setError("Please sign in again to save your plan.");
      return;
    }

    const { error: updateError } = await supabase
      .from("financial_settings")
      .update({ next_allowance_date: null })
      .eq("user_id", user.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    setValue(String(naturalDays));
    router.refresh();
  }

  return (
    <div>
      <p style={{ margin:"0 0 10px", color:"#64748b", fontSize:13 }}>
        {formatPKR(spendableBalance)} in active, non-savings accounts before dues and reserve.
      </p>
      <form onSubmit={save} style={{ display:"flex", alignItems:"end", gap:8 }}>
        <div className="field" style={{ flex:1 }}>
          <label htmlFor="planning-days">Days until next allowance</label>
          <input
            id="planning-days"
            className="input"
            type="number"
            min="1"
            max="365"
            step="1"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            required
          />
        </div>
        <button className="btn" type="submit">Save</button>
      </form>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginTop:10 }}>
        <span style={{ fontSize:13, color:"#64748b" }}>Before dues and reserve</span>
        <strong style={{ fontSize:19 }}>{formatPKR(Math.max(0, plannedDailyAmount))}<span style={{ fontSize:12, color:"#64748b" }}> / day</span></strong>
      </div>
      {saved && <p className="stat-sub" role="status" style={{ color:"#059669" }}>Plan saved.</p>}
      {error && <p className="stat-sub" role="alert" style={{ color:"#dc2626" }}>{error}</p>}
      <button type="button" className="btn btn-secondary" onClick={reset} style={{ marginTop:8, minHeight:32, padding:"6px 10px", fontSize:11 }}>
        Use allowance dates
      </button>
    </div>
  );
}
