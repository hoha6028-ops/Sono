export interface BankOption {
  code: string;
  bin: string;
  label: string;
}

export const SUPPORTED_BANKS: BankOption[] = [
  { code: 'MB', bin: '970422', label: 'MB Bank - Quân Đội (970422)' },
  { code: 'VCB', bin: '970436', label: 'Vietcombank (970436)' },
  { code: 'TCB', bin: '970407', label: 'Techcombank (970407)' },
  { code: 'ICB', bin: '970415', label: 'VietinBank (970415)' },
  { code: 'BIDV', bin: '970418', label: 'BIDV (970418)' },
  { code: 'VBA', bin: '970405', label: 'Agribank (970405)' },
  { code: 'ACB', bin: '970416', label: 'ACB - Á Châu (970416)' },
  { code: 'VPB', bin: '970432', label: 'VPBank (970432)' },
  { code: 'TPB', bin: '970423', label: 'TPBank (970423)' },
  { code: 'STB', bin: '970403', label: 'Sacombank (970403)' },
  { code: 'VIB', bin: '970441', label: 'VIB - Quốc Tế (970441)' },
  { code: 'SHB', bin: '970443', label: 'SHB (970443)' },
  { code: 'HDB', bin: '970437', label: 'HDBank (970437)' },
  { code: 'MSB', bin: '970426', label: 'MSB - Hàng Hải (970426)' },
  { code: 'OCB', bin: '970448', label: 'OCB - Phương Đông (970448)' },
  { code: 'LPB', bin: '970449', label: 'LPBank - Lộc Phát (970449)' },
  { code: 'SEAB', bin: '970440', label: 'SeABank (970440)' },
  { code: 'EIB', bin: '970431', label: 'Eximbank (970431)' },
  { code: 'ABB', bin: '970425', label: 'ABBANK (970425)' },
  { code: 'NAB', bin: '970428', label: 'Nam A Bank (970428)' },
  { code: 'BAB', bin: '970409', label: 'Bac A Bank (970409)' },
  { code: 'KLB', bin: '970452', label: 'KienlongBank (970452)' },
  { code: 'CAKE', bin: '546034', label: 'CAKE by VPBank (546034)' },
  { code: 'TIMO', bin: '963388', label: 'Timo by BVBank (963388)' },
];

export const BANK_BIN_MAP: Record<string, string> = {
  MB: '970422', MBB: '970422', MBBANK: '970422', QUANDOI: '970422',
  VCB: '970436', VIETCOMBANK: '970436',
  TCB: '970407', TECHCOMBANK: '970407',
  ICB: '970415', VTB: '970415', CTG: '970415', VIETINBANK: '970415',
  BIDV: '970418', BID: '970418',
  VBA: '970405', AGR: '970405', AGRIBANK: '970405', VBARD: '970405',
  ACB: '970416',
  VPB: '970432', VPBANK: '970432',
  TPB: '970423', TPBANK: '970423',
  STB: '970403', SAC: '970403', SACOMBANK: '970403',
  VIB: '970441',
  SHB: '970443',
  HDB: '970437', HDBANK: '970437',
  MSB: '970426',
  OCB: '970448',
  EIB: '970431', EXIMBANK: '970431',
  SEAB: '970440', SEABANK: '970440',
  LPB: '970449', LPBANK: '970449', LIENVIETPOSTBANK: '970449',
  ABB: '970425', ABBANK: '970425',
  BAB: '970409', BACABANK: '970409',
  NAB: '970428', NAMABANK: '970428',
  SCB: '970429',
  VAB: '970427', VIETABANK: '970427',
  BVB: '970438', BAOVIETBANK: '970438',
  PVB: '970412', PVCB: '970412', PVCOMBANK: '970412',
  NCB: '970419',
  KLB: '970452', KIENLONGBANK: '970452',
  DOB: '970406', DONGABANK: '970406', VIKKI: '970406',
  VIETBANK: '970433', VB: '970433',
  VCCB: '970454', VCAB: '970454', BVBANK: '970454', BANVIET: '970454',
  PGB: '970430', PGBANK: '970430',
  SGB: '970400', SAIGONBANK: '970400',
  OJB: '970414', OCEANBANK: '970414', MBV: '970414',
  GPB: '970408', GPBANK: '970408',
  CBB: '970444', CBBANK: '970444', VCBNEO: '970444',
  COOPBANK: '970446',
  SHBVN: '970424', SHINHAN: '970424',
  CAKE: '546034',
  UBANK: '546035',
  TIMO: '963388',
  IVB: '970434',
  VRB: '970421',
  PBVN: '970439', PUBLICBANK: '970439',
  HLBVN: '970442', HONGLEONG: '970442',
  HSBC: '458761',
  CIMB: '422589',
  KBANK: '668888',
  SCVN: '970410', STANDARDCHARTERED: '970410',
  WOORI: '970457', WRB: '970457',
  IBKHN: '970455', IBKHCM: '970456', IBK: '970456',
  KBHN: '970462', KBHCM: '970463',
  DBS: '796500',
  NHBHN: '801011', NONGHYUP: '801011',
  CITIBANK: '533948',
  UOB: '970458',
  MAFC: '970468',
  VBSP: '999888',
  VNPTMONEY: '971011',
  VIETTELMONEY: '971005',
};

export function resolveBankBin(bankId: string): string {
  const raw = String(bankId || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (/^\d{6}$/.test(raw)) return raw;
  return BANK_BIN_MAP[raw] || '';
}

export function toAsciiSafe(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tlvField(id: string, value: string): string {
  const valStr = String(value || '');
  const len = String(valStr.length).padStart(2, '0');
  return id + len + valStr;
}

export function crc16ccitt(str: string): string {
  let crc = 0xffff;
  const bytes = new TextEncoder().encode(str);
  for (let b = 0; b < bytes.length; b++) {
    crc ^= bytes[b] << 8;
    for (let i = 0; i < 8; i++) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function buildVietQRPayload(
  bin: string,
  accountNo: string,
  amount: number,
  content: string
): string {
  const cleanBin = String(bin || '').trim();
  const cleanAcc = String(accountNo || '').replace(/\s+/g, '').slice(0, 19);
  const numAmount = Math.max(0, Math.round(Number(amount) || 0));
  const cleanContent = toAsciiSafe(content).slice(0, 25);

  if (!cleanBin || !cleanAcc) return '';

  const beneficiary = tlvField('00', cleanBin) + tlvField('01', cleanAcc);
  const merchantInfo =
    tlvField('00', 'A000000727') +
    tlvField('01', beneficiary) +
    tlvField('02', 'QRIBFTTA');

  let payload = '';
  payload += tlvField('00', '01');
  payload += tlvField('01', numAmount > 0 ? '12' : '11');
  payload += tlvField('38', merchantInfo);
  payload += tlvField('53', '704');
  if (numAmount > 0) {
    payload += tlvField('54', String(numAmount));
  }
  payload += tlvField('58', 'VN');
  if (cleanContent) {
    payload += tlvField('62', tlvField('08', cleanContent));
  }

  const payloadWithCrcTag = payload + '6304';
  return payloadWithCrcTag + crc16ccitt(payloadWithCrcTag);
}
