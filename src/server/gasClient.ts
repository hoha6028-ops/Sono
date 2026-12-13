import fs from 'node:fs';
import path from 'node:path';
import type { PaymentMethod } from '../types';
import { validateGasWebAppUrl } from '../utils/gasValidation';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const GAS_CONFIG_FILE = path.join(DATA_DIR, 'gas-config.json');

export interface GasConfig {
  gasWebAppUrl: string;
  updatedAt?: string;
}

export function readGasConfig(): GasConfig {
  const envUrl = String(process.env.GAS_WEB_APP_URL || '').trim();
  if (fs.existsSync(GAS_CONFIG_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(GAS_CONFIG_FILE, 'utf8')) as Partial<GasConfig>;
      const storedUrl = String(parsed.gasWebAppUrl || '').trim();
      return {
        gasWebAppUrl: storedUrl || envUrl,
        updatedAt: parsed.updatedAt,
      };
    } catch {
      // ignore corrupted config and fall back to env
    }
  }
  return { gasWebAppUrl: envUrl };
}

export function writeGasConfig(rawUrl: string): {
  config: GasConfig;
  warning?: string;
} {
  const check = validateGasWebAppUrl(rawUrl);
  if (!check.valid) {
    throw new Error(check.error || 'URL Google Apps Script không hợp lệ');
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const nextConfig: GasConfig = {
    gasWebAppUrl: check.normalizedUrl,
    updatedAt: new Date().toISOString(),
  };

  const tmp = `${GAS_CONFIG_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(nextConfig, null, 2), 'utf8');
  fs.renameSync(tmp, GAS_CONFIG_FILE);

  return { config: nextConfig, warning: check.warning };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      redirect: 'follow',
      signal: controller.signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new Error('Kết nối tới Google Apps Script bị quá thời gian (timeout)');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function pingGasWebApp(gasUrl: string): Promise<{
  ok: boolean;
  storeName?: string;
  bankId?: string;
}> {
  const check = validateGasWebAppUrl(gasUrl);
  if (!check.valid || !check.normalizedUrl) {
    throw new Error(check.error || 'Vui lòng nhập URL Google Apps Script Web App');
  }

  const target = new URL(check.normalizedUrl);
  target.searchParams.set('action', 'ping');

  const res = await fetchWithTimeout(target.toString(), { method: 'GET' });
  const text = await res.text();
  let json: { ok?: boolean; storeName?: string; bankId?: string; error?: string };
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(
      'Google Apps Script không trả về JSON hợp lệ. Hãy kiểm tra lại quyền truy cập Web App (chọn "Bất kỳ ai / Anyone") và đảm bảo đã dán đúng file Code.gs mới.'
    );
  }

  if (!res.ok || json.ok === false) {
    throw new Error(json.error || `Google Script trả về lỗi (${res.status})`);
  }

  return {
    ok: true,
    storeName: json.storeName,
    bankId: json.bankId,
  };
}

export async function lookupDebtFromGas(
  gasUrl: string,
  q: string,
  type?: string
) {
  const target = new URL(gasUrl);
  target.searchParams.set('action', 'publicLookup');
  if (q) target.searchParams.set('q', q);
  if (type) target.searchParams.set('type', type);

  const res = await fetchWithTimeout(target.toString(), { method: 'GET' });
  const text = await res.text();
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(
      'Không đọc được dữ liệu từ Google Script. Vui lòng kiểm tra cấu hình quyền Web App (Anyone) hoặc cập nhật Code.gs.'
    );
  }

  if (!res.ok || json.ok === false) {
    throw new Error(String(json.error || `Lỗi từ Google Script (${res.status})`));
  }

  return json;
}

export async function submitPaymentToGas(
  gasUrl: string,
  payload: {
    targetType: 'customer' | 'family';
    targetId: string;
    amount: number;
    method: PaymentMethod;
    transferContent: string;
    payerNote?: string;
  }
) {
  const res = await fetchWithTimeout(gasUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'submitPublicPayment',
      ...payload,
    }),
  });

  const text = await res.text();
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Google Script phản hồi không hợp lệ khi gửi thanh toán.');
  }

  if (!res.ok || json.ok === false) {
    throw new Error(String(json.error || `Lỗi gửi thanh toán (${res.status})`));
  }

  return json;
}
