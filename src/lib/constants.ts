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
  { item_name: "Roti", price: 30, unit: "1 piece", category: "Staples", shop: "Sample price; verify locally" },
  { item_name: "Sada biryani", price: 130, unit: "1 plate", category: "Meals", shop: "Sample listing; verify locally" },
  { item_name: "Chicken biryani", price: 260, unit: "1 plate", category: "Meals", shop: "Sample listing; verify locally" },
  { item_name: "Paratha", price: 60, unit: "1 piece", category: "Breakfast", shop: "Estimate; verify locally" },
  { item_name: "Tea", price: 60, unit: "1 cup", category: "Drinks", shop: "Estimate; verify locally" },
  { item_name: "Egg", price: 40, unit: "1 piece", category: "Breakfast", shop: "Estimate; verify locally" },
  { item_name: "Daal or vegetable plate", price: 150, unit: "1 plate", category: "Meals", shop: "Estimate; verify locally" },
  { item_name: "Chicken meal without roti", price: 350, unit: "1 serving", category: "Meals", shop: "Estimate; verify locally" },
  { item_name: "Chana plate", price: 120, unit: "1 plate", category: "Meals", shop: "Estimate; verify locally" },
  { item_name: "Snack", price: 100, unit: "1 serving", category: "Snacks", shop: "Estimate; verify locally" },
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
  TRANSPORT: "transport",
  OTHER: "other",
};

