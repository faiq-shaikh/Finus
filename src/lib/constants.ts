import type { AccountType, MealSlot } from "@/types/database";

export const ACCOUNT_TYPE_META: Record<
  AccountType,
  { label: string; group: "cash" | "digital" | "savings"; defaultColor: string; description: string }
> = {
  cash: {
    label: "Cash (Physical Wallet)",
    group: "cash",
    defaultColor: "#10b981",
    description: "Notes and coins in your physical wallet.",
  },
  easypaisa: {
    label: "Easypaisa",
    group: "digital",
    defaultColor: "#059669",
    description: "Easypaisa mobile wallet balance.",
  },
  jazzcash: {
    label: "JazzCash",
    group: "digital",
    defaultColor: "#dc2626",
    description: "JazzCash mobile wallet balance.",
  },
  bank: {
    label: "Bank Account",
    group: "digital",
    defaultColor: "#2563eb",
    description: "Student or personal bank account.",
  },
  savings: {
    label: "Savings Account",
    group: "savings",
    defaultColor: "#7c3aed",
    description: "Dedicated money set aside for savings.",
  },
  other: {
    label: "Other",
    group: "digital",
    defaultColor: "#475569",
    description: "SadaPay, NayaPay, campus card, or other wallet.",
  },
};

export const MEAL_SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snacks & Drinks",
};

/**
 * Sample starter food prices clearly marked as unverified sample values.
 * Users can import them with one click into their own private Food Price Database.
 */
export const SAMPLE_FOOD_PRICES = [
  { item_name: "Roti", price: 20, unit: "1 piece", category: "Staples", shop: "Local Tandoor" },
  { item_name: "Paratha", price: 60, unit: "1 piece", category: "Breakfast", shop: "Campus Cafe" },
  { item_name: "Tea", price: 50, unit: "1 cup", category: "Drinks", shop: "Dhaba / Cafe" },
  { item_name: "Egg", price: 35, unit: "1 piece", category: "Breakfast", shop: "Local Shop" },
  { item_name: "Rice plate", price: 180, unit: "1 plate", category: "Meals", shop: "University Canteen" },
  { item_name: "Chicken meal", price: 250, unit: "1 serving", category: "Meals", shop: "Mess / Restaurant" },
  { item_name: "Water bottle", price: 50, unit: "500 ml", category: "Drinks", shop: "Tuck Shop" },
];

export const CATEGORY_COLOR_PALETTE = [
  "#2563eb",
  "#8b5cf6",
  "#f59e0b",
  "#059669",
  "#ef4444",
  "#06b6d4",
  "#ec4899",
  "#64748b",
];

export const DEFAULT_EXPENSE_CATEGORY_SLUGS = {
  FOOD: "food",
  OUTING: "outing",
  LATE_NIGHT: "late-night-food",
  UNIVERSITY: "university-expenses",
};

