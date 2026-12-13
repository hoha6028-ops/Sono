import type {
  Customer,
  FamilyGroup,
  PaymentMethod,
  PaymentSubmission,
  StoreSettings,
} from '../types';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body.error || `Yêu cầu thất bại (${res.status})`);
  }
  return body as T;
}

export interface PublicLookupResponse {
  store: Omit<StoreSettings, 'gasWebhookUrl'>;
  found: boolean;
  type: 'customer' | 'family' | null;
  customer: Customer | null;
  family: FamilyGroup | null;
  pendingSubmissions: PaymentSubmission[];
  source?: 'gas' | 'demo';
}

export interface GasConfigStatus {
  connected: boolean;
  gasWebAppUrl: string;
  updatedAt: string | null;
  warning?: string;
  storeName?: string;
  bankId?: string;
}

export interface GasSourceFiles {
  codeGs: string;
  indexHtml: string;
}

export const api = {
  getGasConfig: () => requestJson<GasConfigStatus>('/api/gas-config'),

  testGasConfig: (gasWebAppUrl: string) =>
    requestJson<{ ok: boolean; storeName?: string; bankId?: string }>(
      '/api/gas-config/test',
      {
        method: 'POST',
        body: JSON.stringify({ gasWebAppUrl }),
      }
    ),

  saveGasConfig: (gasWebAppUrl: string) =>
    requestJson<GasConfigStatus>('/api/gas-config', {
      method: 'PUT',
      body: JSON.stringify({ gasWebAppUrl }),
    }),

  getGasFiles: () => requestJson<GasSourceFiles>('/api/gas-files'),

  publicLookup: (q: string, type?: 'customer' | 'family') => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (type) params.set('type', type);
    return requestJson<PublicLookupResponse>(
      `/api/public/lookup?${params.toString()}`
    );
  },

  submitPublicPayment: (payload: {
    targetType: 'customer' | 'family';
    targetId: string;
    amount: number;
    method: PaymentMethod;
    transferContent: string;
    payerNote?: string;
  }) =>
    requestJson<{
      submission: PaymentSubmission;
      autoApproved: boolean;
      lookupResult: PublicLookupResponse;
      source?: 'gas' | 'demo';
    }>('/api/public/pay', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
