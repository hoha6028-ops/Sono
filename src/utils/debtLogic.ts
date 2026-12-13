import type { Customer, FamilyGroup, Transaction } from '../types';
import { toAsciiSafe } from './vietqr';

export function formatMoney(amount: number): string {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('vi-VN').format(Math.abs(Math.round(num))) + 'đ';
}

export function formatSignedMoney(amount: number): string {
  const num = Number(amount) || 0;
  const prefix = num > 0 ? '+' : num < 0 ? '-' : '';
  return prefix + formatMoney(num);
}

export function formatNumberInput(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return parseInt(digits, 10).toLocaleString('vi-VN');
}

export function parseMoney(val: string | number | undefined | null): number {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val).replace(/\./g, '').replace(/,/g, '').replace(/[^\d-]/g, '').trim();
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function slugifyFamilyName(name: string): string {
  return toAsciiSafe(name)
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildFamilyGroups(customers: Customer[]): FamilyGroup[] {
  const map: Record<string, FamilyGroup> = {};
  for (const c of customers) {
    const famName = (c.family || '').trim();
    if (!famName) continue;
    const key = famName.toLowerCase();
    if (!map[key]) {
      map[key] = {
        name: famName,
        slug: slugifyFamilyName(famName) || encodeURIComponent(famName),
        members: [],
        totalBalance: 0,
        owingCount: 0,
        txCount: 0,
      };
    }
    map[key].members.push(c);
    const bal = Number(c.balance) || 0;
    map[key].totalBalance += bal;
    if (bal > 0) map[key].owingCount += 1;
    map[key].txCount += Array.isArray(c.history) ? c.history.length : 0;
  }
  return Object.values(map);
}

export function recomputeBalanceFromHistory(history: Transaction[]): number {
  return (history || []).reduce((acc, tx) => {
    const amt = Number(tx.amount) || 0;
    return tx.type === 'thu' ? acc + amt : acc - amt;
  }, 0);
}

export function applyTransactionToCustomer(
  customer: Customer,
  tx: Transaction
): Customer {
  const amt = Number(tx.amount) || 0;
  const delta = tx.type === 'thu' ? amt : -amt;
  const nextHistory = [...(customer.history || []), tx];
  return {
    ...customer,
    balance: (Number(customer.balance) || 0) + delta,
    history: nextHistory,
  };
}

export function editTransactionOnCustomer(
  customer: Customer,
  txId: string,
  newAmount: number,
  newNote?: string
): Customer {
  const target = (customer.history || []).find((h) => String(h.id) === String(txId));
  if (!target) return customer;

  let nextBalance = Number(customer.balance) || 0;
  if (target.type === 'thu') nextBalance -= target.amount;
  else nextBalance += target.amount;

  if (target.type === 'thu') nextBalance += newAmount;
  else nextBalance -= newAmount;

  return {
    ...customer,
    balance: nextBalance,
    history: customer.history.map((h) =>
      String(h.id) === String(txId)
        ? { ...h, amount: newAmount, note: newNote !== undefined ? newNote : h.note }
        : h
    ),
  };
}

export function deleteTransactionFromCustomer(
  customer: Customer,
  txId: string
): Customer {
  const target = (customer.history || []).find((h) => String(h.id) === String(txId));
  if (!target) return customer;

  const nextBalance =
    target.type === 'thu'
      ? (Number(customer.balance) || 0) - target.amount
      : (Number(customer.balance) || 0) + target.amount;

  return {
    ...customer,
    balance: nextBalance,
    history: customer.history.filter((h) => String(h.id) !== String(txId)),
  };
}

export function findCustomerByQuery(
  customers: Customer[],
  query: string
): Customer | undefined {
  const q = String(query || '').trim();
  if (!q) return undefined;
  const qLower = q.toLowerCase();
  const qDigits = q.replace(/\D/g, '');

  return (
    customers.find((c) => String(c.code || '').toLowerCase() === qLower) ||
    customers.find((c) => String(c.id || '').toLowerCase() === qLower) ||
    (qDigits.length >= 6
      ? customers.find((c) => String(c.phone || '').replace(/\D/g, '') === qDigits)
      : undefined) ||
    customers.find(
      (c) =>
        (c.name || '').toLowerCase() === qLower ||
        (c.name || '').toLowerCase().includes(qLower)
    )
  );
}

export function findFamilyByQuery(
  customers: Customer[],
  query: string
): FamilyGroup | undefined {
  const q = String(query || '').trim();
  if (!q) return undefined;
  const qLower = q.toLowerCase();
  const qSlug = slugifyFamilyName(q);
  const groups = buildFamilyGroups(customers);
  return groups.find(
    (g) =>
      g.name.toLowerCase() === qLower ||
      g.slug === qSlug ||
      g.slug === qLower
  );
}

export type FilterMode = 'all' | 'debt' | 'clear';
export type SortMode = 'debt-desc' | 'debt-asc' | 'name-asc';

export function filterAndSortCustomers(
  customers: Customer[],
  options: { search: string; filter: FilterMode; sort: SortMode }
): Customer[] {
  const search = options.search.toLowerCase().trim();
  let filtered = customers.filter(
    (c) =>
      (c.name || '').toLowerCase().includes(search) ||
      (c.code || '').toLowerCase().includes(search) ||
      (c.family || '').toLowerCase().includes(search) ||
      (c.phone && String(c.phone).includes(search))
  );

  if (options.filter === 'debt') {
    filtered = filtered.filter((c) => c.balance > 0);
  } else if (options.filter === 'clear') {
    filtered = filtered.filter((c) => c.balance <= 0);
  }

  const copy = [...filtered];
  if (options.sort === 'debt-desc') copy.sort((a, b) => b.balance - a.balance);
  else if (options.sort === 'debt-asc') copy.sort((a, b) => a.balance - b.balance);
  else if (options.sort === 'name-asc') {
    copy.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'vi'));
  }
  return copy;
}

export function filterAndSortFamilies(
  families: FamilyGroup[],
  options: { search: string; filter: FilterMode; sort: SortMode }
): FamilyGroup[] {
  const search = options.search.toLowerCase().trim();
  let filtered = families.filter(
    (f) =>
      f.name.toLowerCase().includes(search) ||
      f.members.some(
        (m) =>
          (m.name || '').toLowerCase().includes(search) ||
          (m.phone && String(m.phone).includes(search))
      )
  );

  if (options.filter === 'debt') {
    filtered = filtered.filter((f) => f.totalBalance > 0);
  } else if (options.filter === 'clear') {
    filtered = filtered.filter((f) => f.totalBalance <= 0);
  }

  const copy = [...filtered];
  if (options.sort === 'debt-desc') copy.sort((a, b) => b.totalBalance - a.totalBalance);
  else if (options.sort === 'debt-asc') copy.sort((a, b) => a.totalBalance - b.totalBalance);
  else if (options.sort === 'name-asc') {
    copy.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }
  return copy;
}

export function generateCustomerCode(existingCodes: string[]): string {
  const used = new Set(existingCodes.map((c) => c.toUpperCase()));
  for (let i = 0; i < 50; i++) {
    const candidate = 'KH' + Math.floor(1000 + Math.random() * 9000);
    if (!used.has(candidate)) return candidate;
  }
  return 'KH' + String(Date.now()).slice(-5);
}
