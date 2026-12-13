export type TransactionType = 'thu' | 'chi';

export interface Transaction {
  id: string;
  type: TransactionType; // 'thu' = Ghi nợ (+), 'chi' = Thu tiền / Khách trả (-)
  amount: number;
  note: string;
  date: string; // YYYY-MM-DD
  createdAt?: string;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  phone: string;
  address: string;
  note: string;
  balance: number;
  avatar: string;
  family: string;
  history: Transaction[];
}

export interface BankInfo {
  id: string;
  no: string;
  name: string;
}

export interface StoreSettings {
  storeName: string;
  storeSubtitle: string;
  storePhone: string;
  storeAddress: string;
  storeLogo: string;
  bankInfo: BankInfo;
  autoApproveWebPayments: boolean;
  gasWebhookUrl: string;
}

export type PaymentMethod = 'bank_transfer' | 'atm_card' | 'intl_card';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentSubmission {
  id: string;
  targetType: 'customer' | 'family';
  targetId: string; // customer.id or family slug/name
  targetName: string;
  targetCode: string;
  amount: number;
  method: PaymentMethod;
  transferContent: string;
  status: PaymentStatus;
  payerNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface FamilyGroup {
  name: string;
  slug: string;
  members: Customer[];
  totalBalance: number;
  owingCount: number;
  txCount: number;
}

export interface AppDataPayload {
  customers: Customer[];
  settings: StoreSettings;
  paymentSubmissions: PaymentSubmission[];
}
