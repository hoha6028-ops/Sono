import QRCode from 'qrcode';
import { buildVietQRPayload, resolveBankBin } from './vietqr';

export async function generateQrDataUrl(text: string, width = 260): Promise<string> {
  if (!text) return '';
  return QRCode.toDataURL(text, {
    width,
    margin: 2,
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
    errorCorrectionLevel: 'M',
  });
}

export async function generateVietQrDataUrl(
  bankId: string,
  accountNo: string,
  amount: number,
  content: string,
  width = 260
): Promise<string> {
  const bin = resolveBankBin(bankId);
  if (!bin || !accountNo) return '';
  const payload = buildVietQRPayload(bin, accountNo, amount, content);
  if (!payload) return '';
  return generateQrDataUrl(payload, width);
}
