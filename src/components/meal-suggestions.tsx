"use client";

import { useState } from "react";
import { formatPKR } from "@/lib/utils";
import type { MealSlot, MealSuggestions } from "@/lib/finance/meal-planner";

const slots: Array<{ id:MealSlot; label:string }> = [
  { id:"breakfast", label:"Breakfast" },
  { id:"lunch", label:"Lunch" },
  { id:"dinner", label:"Dinner" },
];

export function MealSuggestionsButton({ level, mealsPerDay, dailyFoodBudget }: {
  level: "basic" | "normal" | "comfortable" | "not_affordable" | "not_configured";
  mealsPerDay: number;
  dailyFoodBudget: number;
}) {
  const [suggestions, setSuggestions] = useState<MealSuggestions | null>(null);
  const [selected, setSelected] = useState<Partial<Record<MealSlot, number>>>({});
  const [hidden, setHidden] = useState<Partial<Record<MealSlot, number[]>>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function suggest() {
    if (!["basic","normal","comfortable"].includes(level)) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/meal-suggestions", {
        method:"POST",
        headers:{ "Content-Type":"application/json" },
        body:JSON.stringify({ level }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Meal suggestions are unavailable.");
      setSuggestions(data.suggestions as MealSuggestions);
      setSelected({});
      setHidden({});
    } catch (suggestionError) {
      setError(suggestionError instanceof Error ? suggestionError.message : "Meal suggestions are unavailable.");
    } finally {
      setLoading(false);
    }
  }

  const selectedTotal = slots.reduce((total, slot) => {
    const hiddenIndexes = hidden[slot.id] ?? [];
    const firstAvailable = suggestions?.[slot.id].findIndex((_,index) => !hiddenIndexes.includes(index)) ?? -1;
    const chosen = selected[slot.id];
    const optionIndex = chosen !== undefined && !hiddenIndexes.includes(chosen) ? chosen : firstAvailable;
    return total + (optionIndex >= 0 ? suggestions?.[slot.id][optionIndex]?.price ?? 0 : 0);
  }, 0);

  return <div>
    <button className="btn btn-secondary" onClick={suggest} disabled={loading || !["basic","normal","comfortable"].includes(level) || mealsPerDay === 0}>
      {loading ? "Finding meals…" : suggestions ? "Refresh meal ideas" : "Suggest meals"}
    </button>
    {mealsPerDay === 0 && <p className="stat-sub">Meal planning is off in Settings.</p>}
    {error && <p className="stat-sub" role="alert" style={{ color:"#dc2626" }}>{error}</p>}
    {suggestions && <div style={{ display:"grid", gap:12, marginTop:14 }}>
      {slots.map((slot) => {
        const visible = suggestions[slot.id].map((option, index) => ({ option, index })).filter(({ index }) => !hidden[slot.id]?.includes(index));
        return <section key={slot.id}>
          <h3 style={{ fontSize:14, margin:"0 0 7px" }}>{slot.label}</h3>
          {visible.length === 0
            ? <p className="stat-sub">No saved-price options fit this meal cap.</p>
            : <div style={{ display:"grid", gap:6 }}>{visible.map(({ option, index }) => <label key={`${slot.id}-${index}`} style={{ display:"flex", alignItems:"center", gap:8, fontSize:13 }}>
                <input type="radio" name={`meal-${slot.id}`} checked={(selected[slot.id] ?? visible[0]?.index) === index} onChange={() => setSelected((value) => ({ ...value, [slot.id]:index }))} />
                <span style={{ flex:1 }}><strong>{option.name}</strong><span className="stat-sub" style={{ display:"block" }}>{option.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")}</span></span>
                <strong>{formatPKR(option.price)}</strong>
                <button type="button" className="btn btn-secondary" style={{ minHeight:28, padding:"3px 7px", fontSize:11 }} onClick={(event) => {
                  event.preventDefault();
                  setHidden((value) => ({ ...value, [slot.id]:[...(value[slot.id] ?? []), index] }));
                  setSelected((value) => ({ ...value, [slot.id]:visible.find((candidate) => candidate.index !== index)?.index }));
                }}>Not available</button>
              </label>)}</div>}
        </section>;
      })}
      <div style={{ display:"flex", justifyContent:"space-between", borderTop:"1px solid #e2e8f0", paddingTop:10 }}>
        <span>Selected meal total · daily food budget {formatPKR(dailyFoodBudget)}</span><strong>{formatPKR(selectedTotal)}</strong>
      </div>
    </div>}
  </div>;
}
