import type { Account, SavingsGoal, Transaction } from "@/types/database";
import { ACCOUNT_TYPE_META } from "@/lib/constants";
import { roundMoney, toNumber } from "@/lib/utils";

export interface AccountsSummary {
  totalBalance: number;
  eligibleBalance: number;
  availableSpendingMoney: number;
  cashBalance: number;
  digitalBalance: number;
  savingsBalance: number;
  reservedSavingsGoals: number;
  activeCount: number;
  totalCount: number;
}

/**
 * Computes combined multi-account balances and available spending money.
 * - Excludes inactive accounts from available money.
 * - Excludes accounts marked `include_in_available = false`.
 * - Excludes savings accounts from spending money unless explicitly marked included AND non-savings.
 * - Subtracts savings goals flagged `is_reserved = true`.
 */
export function summarizeAccounts(
  accounts: Account[],
  savingsGoals: SavingsGoal[] = []
): AccountsSummary {
  let totalBalance = 0;
  let eligibleBalance = 0;
  let cashBalance = 0;
  let digitalBalance = 0;
  let savingsBalance = 0;
  let activeCount = 0;

  for (const acc of accounts) {
    const bal = toNumber(acc.current_balance);
    if (!acc.is_active) continue;

    activeCount += 1;
    totalBalance += bal;

    const group = ACCOUNT_TYPE_META[acc.account_type]?.group ?? "digital";
    if (group === "cash") cashBalance += bal;
    else if (group === "savings") savingsBalance += bal;
    else digitalBalance += bal;

    if (acc.include_in_available && acc.account_type !== "savings") {
      eligibleBalance += bal;
    }
  }

  const reservedSavingsGoals = savingsGoals
    .filter((g) => g.is_reserved)
    .reduce((sum, g) => sum + toNumber(g.current_amount), 0);

  const availableSpendingMoney = Math.max(0, roundMoney(eligibleBalance - reservedSavingsGoals));

  return {
    totalBalance: roundMoney(totalBalance),
    eligibleBalance: roundMoney(eligibleBalance),
    availableSpendingMoney,
    cashBalance: roundMoney(cashBalance),
    digitalBalance: roundMoney(digitalBalance),
    savingsBalance: roundMoney(savingsBalance),
    reservedSavingsGoals: roundMoney(reservedSavingsGoals),
    activeCount,
    totalCount: accounts.length,
  };
}

export interface ReconciliationResult {
  accountId: string;
  accountName: string;
  openingBalance: number;
  storedBalance: number;
  computedBalance: number;
  difference: number;
  isReconciled: boolean;
}

/**
 * Pure TypeScript verification that an account's stored balance equals
 * opening_balance + sum(inflows) - sum(outflows).
 * Transfers affect source (-amount) and destination (+amount), keeping combined total invariant.
 */
export function reconcileAccounts(
  accounts: Account[],
  transactions: Transaction[]
): ReconciliationResult[] {
  const deltas = new Map<string, number>();

  for (const tx of transactions) {
    const delta = tx.direction === "in" ? toNumber(tx.amount) : -toNumber(tx.amount);
    deltas.set(tx.account_id, (deltas.get(tx.account_id) ?? 0) + delta);
  }

  return accounts.map((acc) => {
    const opening = toNumber(acc.opening_balance);
    const stored = toNumber(acc.current_balance);
    const computed = roundMoney(opening + (deltas.get(acc.id) ?? 0));
    const difference = roundMoney(stored - computed);

    return {
      accountId: acc.id,
      accountName: acc.name,
      openingBalance: roundMoney(opening),
      storedBalance: roundMoney(stored),
      computedBalance: computed,
      difference,
      isReconciled: Math.abs(difference) < 0.01,
    };
  });
}

