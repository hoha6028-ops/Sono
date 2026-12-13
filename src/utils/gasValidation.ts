export interface GasUrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  warning?: string;
  error?: string;
}

export function validateGasWebAppUrl(rawUrl: string): GasUrlValidationResult {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: true, normalizedUrl: '' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Đường dẫn URL không hợp lệ (phải bắt đầu bằng https://)',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'URL Google Apps Script phải bắt đầu bằng https://',
    };
  }

  // Strip search/hash to keep base Web App endpoint clean
  const cleanUrl = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');

  const isScriptHost =
    parsed.hostname === 'script.google.com' ||
    parsed.hostname.endsWith('.googleusercontent.com');

  let warning: string | undefined;
  if (!isScriptHost) {
    warning = 'URL không thuộc script.google.com — hãy kiểm tra lại nếu đây là link triển khai Web App.';
  } else if (cleanUrl.endsWith('/dev')) {
    warning = 'Bạn đang dùng link /dev (chỉ dùng thử). Hãy triển khai (Deploy) để lấy link kết thúc bằng /exec.';
  }

  return {
    valid: true,
    normalizedUrl: cleanUrl,
    warning,
  };
}
