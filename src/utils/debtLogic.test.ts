import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTransactionToCustomer,
  buildFamilyGroups,
  deleteTransactionFromCustomer,
  editTransactionOnCustomer,
  filterAndSortCustomers,
  findCustomerByQuery,
  findFamilyByQuery,
  formatMoney,
  parseMoney,
} from './debtLogic';
import { buildVietQRPayload, crc16ccitt, resolveBankBin } from './vietqr';
import { distributeFamilyPayment } from './familyPayment';
import { validateGasWebAppUrl } from './gasValidation';
import type { Customer } from '../types';

const sampleCustomers: Customer[] = [
  {
    id: '1',
    code: 'KH1888',
    name: 'Nguyễn Thục Định',
    phone: '0912345678',
    address: 'Thôn Quế Phú',
    note: '',
    balance: 4108000,
    avatar: '',
    family: 'Nhà Chú Định',
    history: [
      { id: 'TX1', type: 'thu', amount: 4108000, note: 'Hàng tạp hoá', date: '2026-12-01' },
    ],
  },
  {
    id: '2',
    code: 'KH2001',
    name: 'Cô Lan',
    phone: '0987654321',
    address: 'Chợ Xuân Phú',
    note: '',
    balance: 350000,
    avatar: '',
    family: 'Nhà Chú Định',
    history: [
      { id: 'TX2', type: 'thu', amount: 500000, note: 'Gạo + dầu ăn', date: '2026-12-02' },
      { id: 'TX3', type: 'chi', amount: 150000, note: 'Trả trước', date: '2026-12-03' },
    ],
  },
  {
    id: '3',
    code: 'KH3005',
    name: 'Anh Minh',
    phone: '0905111222',
    address: 'Xóm Đông',
    note: '',
    balance: 0,
    avatar: '',
    family: '',
    history: [],
  },
];

test('parseMoney and formatMoney handle Vietnamese currency strings', () => {
  assert.equal(parseMoney('4.108.000'), 4108000);
  assert.equal(parseMoney('250,000đ'), 250000);
  assert.equal(formatMoney(4108000), '4.108.000đ');
});

test('apply, edit, and delete transactions update customer balance accurately', () => {
  const c0 = sampleCustomers[2];
  const c1 = applyTransactionToCustomer(c0, {
    id: 'TX10',
    type: 'thu',
    amount: 250000,
    note: 'Gạo ST25',
    date: '2026-12-10',
  });
  assert.equal(c1.balance, 250000);
  assert.equal(c1.history.length, 1);

  const c2 = applyTransactionToCustomer(c1, {
    id: 'TX11',
    type: 'chi',
    amount: 100000,
    note: 'Trả bớt',
    date: '2026-12-11',
  });
  assert.equal(c2.balance, 150000);

  const c3 = editTransactionOnCustomer(c2, 'TX10', 300000);
  assert.equal(c3.balance, 200000);

  const c4 = deleteTransactionFromCustomer(c3, 'TX11');
  assert.equal(c4.balance, 300000);
  assert.equal(c4.history.length, 1);
});

test('buildFamilyGroups aggregates members and balances accurately', () => {
  const groups = buildFamilyGroups(sampleCustomers);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].name, 'Nhà Chú Định');
  assert.equal(groups[0].members.length, 2);
  assert.equal(groups[0].totalBalance, 4458000);
  assert.equal(groups[0].owingCount, 2);
  assert.equal(groups[0].txCount, 3);
});

test('lookup finds customer by code, phone, or name and family by slug', () => {
  assert.equal(findCustomerByQuery(sampleCustomers, 'kh1888')?.id, '1');
  assert.equal(findCustomerByQuery(sampleCustomers, '0987654321')?.id, '2');
  assert.equal(findFamilyByQuery(sampleCustomers, 'nha-chu-dinh')?.name, 'Nhà Chú Định');
});

test('filterAndSortCustomers filters and sorts properly', () => {
  const owing = filterAndSortCustomers(sampleCustomers, {
    search: '',
    filter: 'debt',
    sort: 'debt-desc',
  });
  assert.equal(owing.length, 2);
  assert.equal(owing[0].code, 'KH1888');
});

test('VietQR builder produces valid NAPAS 247 payload with CRC16', () => {
  const bin = resolveBankBin('MB');
  assert.equal(bin, '970422');
  const payload = buildVietQRPayload(bin, 'VQRQADSEP1971', 4108000, 'TTNO KH1888');
  assert.ok(payload.startsWith('000201010212'));
  assert.ok(payload.includes('970422'));
  assert.ok(payload.includes('VQRQADSEP1971'));
  assert.ok(payload.includes('54074108000'));
  assert.ok(payload.includes('TTNO KH1888'));
  const bodyWithoutCrc = payload.slice(0, -4);
  const crc = payload.slice(-4);
  assert.equal(crc16ccitt(bodyWithoutCrc), crc);
});

test('distributeFamilyPayment allocates lump-sum payment across owing members highest-first', () => {
  const familyMembers = sampleCustomers.slice(0, 2); // balances 4108000 and 350000
  const updated = distributeFamilyPayment(
    familyMembers,
    4208000,
    'Trả hộ gia đình',
    '2026-12-12',
    'FAM'
  );
  assert.equal(updated[0].balance, 0);
  assert.equal(updated[1].balance, 250000);
});

test('validateGasWebAppUrl validates and normalizes Google Apps Script URLs', () => {
  assert.equal(validateGasWebAppUrl('').valid, true);
  assert.equal(validateGasWebAppUrl('not-a-url').valid, false);
  const devRes = validateGasWebAppUrl('https://script.google.com/macros/s/ABC123/dev?foo=1');
  assert.equal(devRes.valid, true);
  assert.equal(devRes.normalizedUrl, 'https://script.google.com/macros/s/ABC123/dev');
  assert.ok(devRes.warning);

  const execRes = validateGasWebAppUrl('  https://script.google.com/macros/s/ABC123/exec/  ');
  assert.equal(execRes.valid, true);
  assert.equal(execRes.normalizedUrl, 'https://script.google.com/macros/s/ABC123/exec');
  assert.equal(execRes.warning, undefined);
});

