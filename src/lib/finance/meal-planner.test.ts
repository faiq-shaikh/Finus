import { describe, expect, it } from "vitest";
import { buildFallbackMealSuggestions, mealCaps, validateMealSuggestions } from "@/lib/finance/meal-planner";
import type { FoodPrice } from "@/types/database";

const savedPrices = [
  ["Roti",30],["Paratha",60],["Tea",60],["Egg",40],["Daal or vegetable plate",150],
  ["Sada biryani",130],["Chicken biryani",260],["Chana plate",120],
].map(([item_name,price],index) => ({
  id:String(index), user_id:"user", item_name:String(item_name), price:Number(price), unit:"1 item",
  category:"Meals", shop:null, is_sample:false, last_updated:"", created_at:"", updated_at:"",
})) as FoodPrice[];

describe("saved-price meal options", () => {
  it("creates fallback options within each selected level's per-meal cap", () => {
    const caps = mealCaps("normal",3);
    const suggestions = buildFallbackMealSuggestions(savedPrices,caps);
    expect(suggestions.breakfast[0].price).toBe(120);
    expect(suggestions.lunch.every((option) => option.price <= caps.lunch)).toBe(true);
    expect(suggestions.dinner.every((option) => option.price <= caps.dinner)).toBe(true);
  });

  it("recomputes AI option prices from saved items and rejects unknown items or over-cap meals", () => {
    const validated = validateMealSuggestions({
      breakfast:[{ name:"Saved-price meal", items:[{ name:"Paratha", quantity:1 },{ name:"Tea", quantity:1 }] }],
      lunch:[{ name:"Made-up price", items:[{ name:"Unknown food", quantity:1 }] }],
      dinner:[{ name:"Over cap", items:[{ name:"Chicken biryani", quantity:2 }] }],
    },savedPrices,mealCaps("basic",3));
    expect(validated?.breakfast[0].price).toBe(120);
    expect(validated?.lunch).toEqual([]);
    expect(validated?.dinner).toEqual([]);
  });
});
