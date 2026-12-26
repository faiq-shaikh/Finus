import type { FoodPrice } from "@/types/database";
import { roundMoney, toNumber } from "@/lib/utils";

export type MealSlot = "breakfast" | "lunch" | "dinner";
export interface MealSuggestion {
  name: string;
  items: Array<{ name: string; quantity: number }>;
  price: number;
}
export type MealSuggestions = Record<MealSlot, MealSuggestion[]>;

const mealSlots: MealSlot[] = ["breakfast", "lunch", "dinner"];

export function mealCaps(level: "basic" | "normal" | "comfortable", mealsPerDay: number): Record<MealSlot, number> {
  const caps = level === "basic"
    ? { breakfast:120, lunch:210, dinner:210 }
    : level === "normal"
      ? { breakfast:160, lunch:210, dinner:260 }
      : { breakfast:160, lunch:260, dinner:410 };
  const scale = Math.max(0, Math.min(3, mealsPerDay)) / 3;
  return {
    breakfast: roundMoney(caps.breakfast * scale),
    lunch: roundMoney(caps.lunch * scale),
    dinner: roundMoney(caps.dinner * scale),
  };
}

export function buildFallbackMealSuggestions(
  prices: FoodPrice[],
  caps: Record<MealSlot, number>
): MealSuggestions {
  const find = (...terms: string[]) => prices.find((price) =>
    terms.some((term) => price.item_name.toLowerCase().includes(term))
  );
  const make = (slot: MealSlot, name: string, ingredients: Array<[FoodPrice | undefined, number]>): MealSuggestion | null => {
    if (ingredients.some(([ingredient]) => !ingredient)) return null;
    const items = ingredients.map(([ingredient, quantity]) => ({ name: ingredient!.item_name, quantity }));
    const price = roundMoney(ingredients.reduce((total, [ingredient, quantity]) => total + toNumber(ingredient!.price) * quantity, 0));
    return price <= (caps[slot] ?? 0) ? { name, items, price } : null;
  };
  const results: MealSuggestions = { breakfast:[], lunch:[], dinner:[] };
  for (const activeSlot of mealSlots) {
    const roti = find("roti");
    const egg = find("egg");
    const tea = find("tea");
    const paratha = find("paratha");
    const daal = find("daal", "dal", "vegetable plate", "vegetable");
    const chana = find("chana");
    const sadaBiryani = find("sada biryani", "plain biryani");
    const chickenBiryani = find("chicken biryani");
    const candidates = activeSlot === "breakfast"
      ? [
          make(activeSlot,"Paratha and tea", [[paratha,1],[tea,1]]),
          make(activeSlot,"Paratha with two eggs", [[paratha,1],[egg,2]]),
          make(activeSlot,"Roti, egg and tea", [[roti,2],[egg,1],[tea,1]]),
        ]
      : activeSlot === "lunch"
        ? [
            make(activeSlot,"Daal with two roti", [[daal,1],[roti,2]]),
            make(activeSlot,"Chana with two roti", [[chana,1],[roti,2]]),
            make(activeSlot,"Sada biryani", [[sadaBiryani,1]]),
          ]
        : [
            make(activeSlot,"Chicken biryani", [[chickenBiryani,1]]),
            make(activeSlot,"Daal with two roti", [[daal,1],[roti,2]]),
            make(activeSlot,"Sada biryani with two eggs", [[sadaBiryani,1],[egg,2]]),
          ];
    results[activeSlot] = candidates.filter((option): option is MealSuggestion => option !== null);
  }
  return results;
}

export function validateMealSuggestions(
  raw: unknown,
  prices: FoodPrice[],
  caps: Record<MealSlot, number>
): MealSuggestions | null {
  if (!raw || typeof raw !== "object") return null;
  const priceByName = new Map(prices.map((price) => [price.item_name.toLowerCase(), price]));
  const suggestions = raw as Partial<Record<MealSlot, unknown>>;
  const validated = { breakfast:[], lunch:[], dinner:[] } as MealSuggestions;
  for (const slot of mealSlots) {
    const options = suggestions[slot];
    if (!Array.isArray(options)) return null;
    validated[slot] = options.slice(0, 3).flatMap((option): MealSuggestion[] => {
      if (!option || typeof option !== "object") return [];
      const candidate = option as { name?: unknown; items?: unknown };
      if (typeof candidate.name !== "string" || !Array.isArray(candidate.items) || candidate.items.length === 0) return [];
      const items: MealSuggestion["items"] = [];
      let total = 0;
      for (const rawItem of candidate.items) {
        if (!rawItem || typeof rawItem !== "object") return [];
        const item = rawItem as { name?: unknown; quantity?: unknown };
        if (typeof item.name !== "string" || !Number.isInteger(item.quantity) || Number(item.quantity) < 1 || Number(item.quantity) > 5) return [];
        const price = priceByName.get(item.name.toLowerCase());
        if (!price) return [];
        items.push({ name:price.item_name, quantity:Number(item.quantity) });
        total += toNumber(price.price) * Number(item.quantity);
      }
      const price = roundMoney(total);
      if (price > caps[slot]) return [];
      return [{ name:candidate.name.slice(0, 60), items, price }];
    });
  }
  return validated;
}
