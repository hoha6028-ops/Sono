import fs from 'node:fs';
import path from 'node:path';
import type {
  AppDataPayload,
  Customer,
  PaymentMethod,
  PaymentSubmission,
  StoreSettings,
  Transaction,
} from '../types';
import {
  applyTransactionToCustomer,
  buildFamilyGroups,
  deleteTransactionFromCustomer,
  editTransactionOnCustomer,
  findCustomerByQuery,
  findFamilyByQuery,
  generateCustomerCode,
} from '../utils/debtLogic';
import { distributeFamilyPayment } from '../utils/familyPayment';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'ledger.json');

function createSeedData(): AppDataPayload {
  const settings: StoreSettings = {
    storeName: 'Tạp Hoá Tiếng Hoa',
    storeSubtitle: 'Tạp hoá Tiếng Hoa ©',
    storePhone: '0396038575',
    storeAddress: 'Thôn Quế Phú, Xã Xuân Phú, TP Đà Nẵng',
    storeLogo: '',
    bankInfo: {
      id: 'MB',
      no: 'VQRQADSEP1971',
      name: 'TRAN THI HOA',
    },
    autoApproveWebPayments: false,
    gasWebhookUrl: '',
  };

  const customers: Customer[] = [
    {
      id: '1700000001888',
      code: 'KH1888',
      name: 'Nguyễn Thục Định',
      phone: '0912345678',
      address: 'Thôn Quế Phú, Xã Xuân Phú, TP Đà Nẵng',
      note: 'Khách quen lấy hàng tạp hoá',
      balance: 4108000,
      avatar: '',
      family: '',
      history: [
        {
          id: 'TX188801',
          type: 'thu',
          amount: 2450000,
          note: 'Gạo ST25, nước mắm, dầu ăn, thùng bia Tiger',
          date: '2026-12-05',
          createdAt: '2026-12-05T09:30:00.000Z',
        },
        {
          id: 'TX188802',
          type: 'thu',
          amount: 1658000,
          note: 'Nước ngọt, mì tôm Hảo Hảo, đường cát, sữa hộp',
          date: '2026-12-10',
          createdAt: '2026-12-10T14:15:00.000Z',
        },
      ],
    },
    {
      id: '1700000002042',
      code: 'KH2042',
      name: 'Cô Lan',
      phone: '0987654321',
      address: 'Chợ Xuân Phú, TP Đà Nẵng',
      note: '',
      balance: 450000,
      avatar: '',
      family: 'Nhà Cô Lan',
      history: [
        {
          id: 'TX204201',
          type: 'thu',
          amount: 650000,
          note: 'Bột giặt Omo, nước xả, gia vị',
          date: '2026-12-04',
          createdAt: '2026-12-04T08:00:00.000Z',
        },
        {
          id: 'TX204202',
          type: 'chi',
          amount: 200000,
          note: 'Cô Lan trả trước tiền mặt',
          date: '2026-12-08',
          createdAt: '2026-12-08T16:20:00.000Z',
        },
      ],
    },
    {
      id: '1700000003015',
      code: 'KH3015',
      name: 'Anh Ba Bình',
      phone: '0905222333',
      address: 'Chợ Xuân Phú, TP Đà Nẵng',
      note: 'Con trai Cô Lan',
      balance: 320000,
      avatar: '',
      family: 'Nhà Cô Lan',
      history: [
        {
          id: 'TX301501',
          type: 'thu',
          amount: 320000,
          note: 'Thùng bia Larue, đá lạnh, đồ nhắm',
          date: '2026-12-11',
          createdAt: '2026-12-11T17:45:00.000Z',
        },
      ],
    },
    {
      id: '1700000004089',
      code: 'KH4089',
      name: 'Chị Tư Mai',
      phone: '0935444555',
      address: 'Thôn Quế Phú, Xã Xuân Phú',
      note: '',
      balance: 0,
      avatar: '',
      family: '',
      history: [
        {
          id: 'TX408901',
          type: 'thu',
          amount: 180000,
          note: 'Sữa tươi Vinamilk, bánh kẹo',
          date: '2026-12-01',
          createdAt: '2026-12-01T10:10:00.000Z',
        },
        {
          id: 'TX408902',
          type: 'chi',
          amount: 180000,
          note: 'Đã thanh toán đủ qua VietQR',
          date: '2026-12-02',
          createdAt: '2026-12-02T11:05:00.000Z',
        },
      ],
    },
  ];

  return {
    customers,
    settings,
    paymentSubmissions: [],
  };
}

let memoryCache: AppDataPayload | null = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readStore(): AppDataPayload {
  if (memoryCache) return memoryCache;
  ensureDir();
  if (!fs.existsSync(DATA_FILE)) {
    const seed = createSeedData();
    writeStore(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AppDataPayload>;
    const defaults = createSeedData();
    memoryCache = {
      customers: Array.isArray(parsed.customers) ? parsed.customers : defaults.customers,
      settings: {
        ...defaults.settings,
        ...(parsed.settings || {}),
        bankInfo: {
          ...defaults.settings.bankInfo,
          ...(parsed.settings?.bankInfo || {}),
        },
      },
      paymentSubmissions: Array.isArray(parsed.paymentSubmissions)
        ? parsed.paymentSubmissions
        : [],
    };
    return memoryCache;
  } catch {
    const seed = createSeedData();
    writeStore(seed);
    return seed;
  }
}

export function writeStore(data: AppDataPayload): void {
  ensureDir();
  memoryCache = data;
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

export function createCustomerRecord(input: {
  name: string;
  phone?: string;
  address?: string;
  note?: string;
  family?: string;
  avatar?: string;
  code?: string;
}): Customer {
  const data = readStore();
  const cleanName = String(input.name || '').trim();
  if (!cleanName) throw new Error('Tên khách hàng không được để trống');

  const code =
    String(input.code || '').trim().toUpperCase() ||
    generateCustomerCode(data.customers.map((c) => c.code));

  const newCustomer: Customer = {
    id: String(Date.now()) + Math.floor(Math.random() * 100),
    code,
    name: cleanName,
    phone: String(input.phone || '').trim(),
    address: String(input.address || '').trim(),
    note: String(input.note || '').trim(),
    family: String(input.family || '').trim(),
    avatar: String(input.avatar || ''),
    balance: 0,
    history: [],
  };

  data.customers = [newCustomer, ...data.customers];
  writeStore(data);
  return newCustomer;
}

export function updateCustomerRecord(
  id: string,
  patch: Partial<Pick<Customer, 'name' | 'phone' | 'address' | 'note' | 'family' | 'avatar'>>
): Customer {
  const data = readStore();
  const idx = data.customers.findIndex((c) => String(c.id) === String(id));
  if (idx === -1) throw new Error('Không tìm thấy khách hàng');

  const existing = data.customers[idx];
  const nextName = patch.name !== undefined ? String(patch.name).trim() : existing.name;
  if (!nextName) throw new Error('Tên khách hàng không được để trống');

  const updated: Customer = {
    ...existing,
    name: nextName,
    phone: patch.phone !== undefined ? String(patch.phone).trim() : existing.phone,
    address: patch.address !== undefined ? String(patch.address).trim() : existing.address,
    note: patch.note !== undefined ? String(patch.note).trim() : existing.note,
    family: patch.family !== undefined ? String(patch.family).trim() : existing.family,
    avatar: patch.avatar !== undefined ? String(patch.avatar) : existing.avatar,
  };

  data.customers[idx] = updated;
  writeStore(data);
  return updated;
}

export function deleteCustomerRecord(id: string): void {
  const data = readStore();
  data.customers = data.customers.filter((c) => String(c.id) !== String(id));
  writeStore(data);
}

export function addCustomerTransaction(
  customerId: string,
  input: { type: 'thu' | 'chi'; amount: number; note?: string; date?: string }
): { customer: Customer; transaction: Transaction } {
  const data = readStore();
  const idx = data.customers.findIndex((c) => String(c.id) === String(customerId));
  if (idx === -1) throw new Error('Không tìm thấy khách hàng');

  const amt = Math.round(Number(input.amount) || 0);
  if (amt <= 0) throw new Error('Số tiền phải lớn hơn 0');

  const today = new Date().toISOString().slice(0, 10);
  const tx: Transaction = {
    id: 'TX' + Date.now() + Math.floor(Math.random() * 1000),
    type: input.type === 'chi' ? 'chi' : 'thu',
    amount: amt,
    note:
      String(input.note || '').trim() ||
      (input.type === 'chi' ? 'Thanh toán nợ' : 'Ghi nợ hàng'),
    date: String(input.date || '').trim() || today,
    createdAt: new Date().toISOString(),
  };

  const updated = applyTransactionToCustomer(data.customers[idx], tx);
  data.customers[idx] = updated;
  writeStore(data);
  return { customer: updated, transaction: tx };
}

export function editCustomerTransaction(
  customerId: string,
  txId: string,
  amount: number,
  note?: string
): Customer {
  const data = readStore();
  const idx = data.customers.findIndex((c) => String(c.id) === String(customerId));
  if (idx === -1) throw new Error('Không tìm thấy khách hàng');

  const amt = Math.round(Number(amount) || 0);
  if (amt <= 0) throw new Error('Số tiền phải lớn hơn 0');

  const updated = editTransactionOnCustomer(data.customers[idx], txId, amt, note);
  data.customers[idx] = updated;
  writeStore(data);
  return updated;
}

export function deleteCustomerTransaction(customerId: string, txId: string): Customer {
  const data = readStore();
  const idx = data.customers.findIndex((c) => String(c.id) === String(customerId));
  if (idx === -1) throw new Error('Không tìm thấy khách hàng');

  const updated = deleteTransactionFromCustomer(data.customers[idx], txId);
  data.customers[idx] = updated;
  writeStore(data);
  return updated;
}

export function assignFamilyBatch(custIds: string[], familyName: string): Customer[] {
  const data = readStore();
  const cleanFamily = String(familyName || '').trim();
  const idSet = new Set(custIds.map(String));
  data.customers = data.customers.map((c) =>
    idSet.has(String(c.id)) ? { ...c, family: cleanFamily } : c
  );
  writeStore(data);
  return data.customers;
}

export function renameFamilyBatch(oldName: string, newName: string): Customer[] {
  const data = readStore();
  const oldKey = String(oldName || '').trim().toLowerCase();
  const cleanNew = String(newName || '').trim();
  if (!cleanNew) throw new Error('Tên gia đình mới không được để trống');

  data.customers = data.customers.map((c) =>
    (c.family || '').trim().toLowerCase() === oldKey ? { ...c, family: cleanNew } : c
  );
  writeStore(data);
  return data.customers;
}

export function updateStoreSettings(patch: Partial<StoreSettings>): StoreSettings {
  const data = readStore();
  data.settings = {
    ...data.settings,
    ...patch,
    bankInfo: {
      ...data.settings.bankInfo,
      ...(patch.bankInfo || {}),
    },
  };
  writeStore(data);
  return data.settings;
}

export function importBackupData(customers: Customer[], storeLogo?: string): AppDataPayload {
  const data = readStore();
  if (!Array.isArray(customers)) throw new Error('Dữ liệu nhập không hợp lệ');
  data.customers = customers.map((c) => ({
    id: String(c.id || Date.now() + Math.floor(Math.random() * 1000)),
    code: String(c.code || ''),
    name: String(c.name || ''),
    phone: String(c.phone || ''),
    address: String(c.address || ''),
    note: String(c.note || ''),
    balance: Number(c.balance) || 0,
    avatar: String(c.avatar || ''),
    family: String(c.family || '').trim(),
    history: Array.isArray(c.history)
      ? c.history.map((h) => ({
          id: String(h.id || 'TX' + Date.now() + Math.floor(Math.random() * 10000)),
          type: h.type === 'chi' ? 'chi' : 'thu',
          amount: Number(h.amount) || 0,
          note: String(h.note || ''),
          date: String(h.date || ''),
        }))
      : [],
  }));
  if (typeof storeLogo === 'string' && storeLogo.length > 0) {
    data.settings.storeLogo = storeLogo;
  }
  writeStore(data);
  return data;
}

export function lookupPublicDebt(query: string, typeHint?: string) {
  const data = readStore();
  const cleanQuery = String(query || '').trim();
  const publicStore = {
    storeName: data.settings.storeName,
    storeSubtitle: data.settings.storeSubtitle,
    storePhone: data.settings.storePhone,
    storeAddress: data.settings.storeAddress,
    storeLogo: data.settings.storeLogo,
    bankInfo: data.settings.bankInfo,
    autoApproveWebPayments: data.settings.autoApproveWebPayments,
  };

  if (!cleanQuery) {
    return {
      store: publicStore,
      found: false,
      type: null,
      customer: null,
      family: null,
      pendingSubmissions: [],
    };
  }

  if (typeHint === 'family') {
    const fam = findFamilyByQuery(data.customers, cleanQuery);
    if (fam) {
      const pending = data.paymentSubmissions.filter(
        (p) =>
          p.targetType === 'family' &&
          (p.targetId === fam.slug || p.targetName.toLowerCase() === fam.name.toLowerCase()) &&
          p.status === 'pending'
      );
      return {
        store: publicStore,
        found: true,
        type: 'family' as const,
        customer: null,
        family: fam,
        pendingSubmissions: pending,
      };
    }
  }

  const cust = findCustomerByQuery(data.customers, cleanQuery);
  if (cust) {
    const pending = data.paymentSubmissions.filter(
      (p) =>
        p.targetType === 'customer' &&
        String(p.targetId) === String(cust.id) &&
        p.status === 'pending'
    );
    return {
      store: publicStore,
      found: true,
      type: 'customer' as const,
      customer: cust,
      family: null,
      pendingSubmissions: pending,
    };
  }

  const fam = findFamilyByQuery(data.customers, cleanQuery);
  if (fam) {
    const pending = data.paymentSubmissions.filter(
      (p) =>
        p.targetType === 'family' &&
        (p.targetId === fam.slug || p.targetName.toLowerCase() === fam.name.toLowerCase()) &&
        p.status === 'pending'
    );
    return {
      store: publicStore,
      found: true,
      type: 'family' as const,
      customer: null,
      family: fam,
      pendingSubmissions: pending,
    };
  }

  return {
    store: publicStore,
    found: false,
    type: null,
    customer: null,
    family: null,
    pendingSubmissions: [],
  };
}

function applySubmissionToLedger(
  data: AppDataPayload,
  submission: PaymentSubmission
): void {
  const today = new Date().toISOString().slice(0, 10);
  const methodLabel =
    submission.method === 'bank_transfer'
      ? 'Chuyển khoản VietQR'
      : submission.method === 'atm_card'
      ? 'Thẻ ATM nội địa'
      : 'Thẻ Visa / Mastercard';

  if (submission.targetType === 'customer') {
    const idx = data.customers.findIndex((c) => String(c.id) === String(submission.targetId));
    if (idx === -1) throw new Error('Không tìm thấy khách hàng để gạch nợ');
    const tx: Transaction = {
      id: 'TXWEB' + Date.now() + Math.floor(Math.random() * 1000),
      type: 'chi',
      amount: submission.amount,
      note: `Khách thanh toán qua web (${methodLabel}) · ${submission.transferContent}`,
      date: today,
      createdAt: new Date().toISOString(),
    };
    data.customers[idx] = applyTransactionToCustomer(data.customers[idx], tx);
  } else {
    const groups = buildFamilyGroups(data.customers);
    const fam = groups.find(
      (g) =>
        g.slug === submission.targetId ||
        g.name.toLowerCase() === submission.targetName.toLowerCase()
    );
    if (!fam) throw new Error('Không tìm thấy nhóm gia đình');
    const memberIds = new Set(fam.members.map((m) => m.id));
    const updatedMembers = distributeFamilyPayment(
      fam.members,
      submission.amount,
      `Thanh toán nợ gia đình qua web (${methodLabel}) · ${submission.transferContent}`,
      today,
      'TXFAM' + Date.now()
    );
    const updatedMap = new Map(updatedMembers.map((m) => [m.id, m]));
    data.customers = data.customers.map((c) =>
      memberIds.has(c.id) ? updatedMap.get(c.id) || c : c
    );
  }
}

export function submitPublicPayment(input: {
  targetType: 'customer' | 'family';
  targetId: string;
  amount: number;
  method: PaymentMethod;
  transferContent: string;
  payerNote?: string;
}): {
  submission: PaymentSubmission;
  autoApproved: boolean;
  lookupResult: ReturnType<typeof lookupPublicDebt>;
} {
  const data = readStore();
  const amt = Math.round(Number(input.amount) || 0);
  if (amt <= 0) throw new Error('Số tiền thanh toán phải lớn hơn 0');

  let targetName = '';
  let targetCode = '';
  let normalizedTargetId = String(input.targetId || '').trim();

  if (input.targetType === 'customer') {
    const cust = findCustomerByQuery(data.customers, normalizedTargetId);
    if (!cust) throw new Error('Không tìm thấy hồ sơ khách hàng');
    normalizedTargetId = cust.id;
    targetName = cust.name;
    targetCode = cust.code;
  } else {
    const fam = findFamilyByQuery(data.customers, normalizedTargetId);
    if (!fam) throw new Error('Không tìm thấy hồ sơ gia đình');
    normalizedTargetId = fam.slug;
    targetName = fam.name;
    targetCode = `GD-${fam.slug.toUpperCase().slice(0, 8)}`;
  }

  const shouldAutoApprove =
    data.settings.autoApproveWebPayments || input.method !== 'bank_transfer';

  const submission: PaymentSubmission = {
    id: 'PAY' + Date.now() + Math.floor(Math.random() * 1000),
    targetType: input.targetType,
    targetId: normalizedTargetId,
    targetName,
    targetCode,
    amount: amt,
    method: input.method,
    transferContent: String(input.transferContent || `TTNO ${targetCode}`).trim(),
    status: shouldAutoApprove ? 'approved' : 'pending',
    payerNote: String(input.payerNote || '').trim(),
    createdAt: new Date().toISOString(),
    resolvedAt: shouldAutoApprove ? new Date().toISOString() : undefined,
  };

  if (shouldAutoApprove) {
    applySubmissionToLedger(data, submission);
  }

  data.paymentSubmissions = [submission, ...data.paymentSubmissions].slice(0, 100);
  writeStore(data);

  const lookupResult = lookupPublicDebt(
    input.targetType === 'customer' ? targetCode : normalizedTargetId,
    input.targetType
  );

  return { submission, autoApproved: shouldAutoApprove, lookupResult };
}

export function resolvePaymentSubmission(
  submissionId: string,
  action: 'approve' | 'reject'
): AppDataPayload {
  const data = readStore();
  const idx = data.paymentSubmissions.findIndex((p) => p.id === submissionId);
  if (idx === -1) throw new Error('Không tìm thấy yêu cầu thanh toán');

  const sub = data.paymentSubmissions[idx];
  if (sub.status !== 'pending') {
    throw new Error('Yêu cầu thanh toán này đã được xử lý trước đó');
  }

  if (action === 'approve') {
    applySubmissionToLedger(data, sub);
    data.paymentSubmissions[idx] = {
      ...sub,
      status: 'approved',
      resolvedAt: new Date().toISOString(),
    };
  } else {
    data.paymentSubmissions[idx] = {
      ...sub,
      status: 'rejected',
      resolvedAt: new Date().toISOString(),
    };
  }

  writeStore(data);
  return data;
}
