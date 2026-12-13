import type { Customer, Transaction } from '../types';
import { applyTransactionToCustomer } from './debtLogic';

/**
 * Distribute a lump-sum family payment across family members who owe money
 * (highest debt first). If the payment exceeds total positive debt, any remainder
 * is applied to the first member (producing a credit/negative balance).
 */
export function distributeFamilyPayment(
  members: Customer[],
  totalAmount: number,
  note: string,
  date: string,
  idPrefix: string
): Customer[] {
  let remaining = Math.max(0, Math.round(Number(totalAmount) || 0));
  if (remaining <= 0 || members.length === 0) return members;

  const sortedIds = [...members]
    .sort((a, b) => (Number(b.balance) || 0) - (Number(a.balance) || 0))
    .map((m) => m.id);

  const allocationById: Record<string, number> = {};

  for (const id of sortedIds) {
    if (remaining <= 0) break;
    const member = members.find((m) => m.id === id);
    const bal = Math.max(0, Number(member?.balance) || 0);
    if (bal <= 0) continue;
    const pay = Math.min(remaining, bal);
    allocationById[id] = (allocationById[id] || 0) + pay;
    remaining -= pay;
  }

  if (remaining > 0) {
    const firstId = sortedIds[0];
    allocationById[firstId] = (allocationById[firstId] || 0) + remaining;
  }

  return members.map((m, idx) => {
    const pay = allocationById[m.id] || 0;
    if (pay <= 0) return m;
    const tx: Transaction = {
      id: `${idPrefix}-${idx + 1}`,
      type: 'chi',
      amount: pay,
      note,
      date,
      createdAt: new Date().toISOString(),
    };
    return applyTransactionToCustomer(m, tx);
  });
}
