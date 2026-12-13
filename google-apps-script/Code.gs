/**
 * ============================================================================
 * SỔ NỢ THÔNG MINH - GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * Hỗ trợ: Khách hàng, Giao dịch, Nhóm Gia Đình, VietQR, Google Sheets
 * & API kết nối Website Khách Hàng Xem Nợ & Thanh Toán Trực Tuyến
 * ============================================================================
 */

function doGet(e) {
  if (e && e.parameter && e.parameter.action) {
    return handlePublicGet_(e.parameter);
  }

  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Sổ Nợ Thông Minh - Tạp Hoá Tiếng Hoa')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    var action = String(body.action || '');

    if (action === 'submitPublicPayment') {
      return jsonOutput_(submitPublicPaymentFromWeb_(body));
    }
    return jsonOutput_({ ok: false, error: 'Action không hợp lệ: ' + action });
  } catch (err) {
    return jsonOutput_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getSpreadsheet_() {
  var ss = null;
  try {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  } catch (e) {}
  if (ss) return ss;

  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('SPREADSHEET_ID');
  if (ssId) {
    try {
      return SpreadsheetApp.openById(ssId);
    } catch (e) {}
  }

  ss = SpreadsheetApp.create('Dữ Liệu Sổ Nợ - Tạp Hoá Tiếng Hoa');
  props.setProperty('SPREADSHEET_ID', ss.getId());
  return ss;
}

/**
 * Đảm bảo đủ 4 Sheet: KhachHang, GiaoDich, CauHinh, ChoDuyet
 */
function ensureSheets_(ss) {
  var khSheet = ss.getSheetByName('KhachHang');
  if (!khSheet) {
    khSheet = ss.insertSheet('KhachHang');
    khSheet.appendRow(['ID', 'MaKH', 'Ten', 'SDT', 'DiaChi', 'GhiChu', 'DuNo', 'Avatar', 'GiaDinh']);
    styleHeader_(khSheet, 9, '#6A9E9F');
    khSheet.getRange('A:F').setNumberFormat('@');
    khSheet.getRange('G:G').setNumberFormat('#,##0');
    khSheet.getRange('H:I').setNumberFormat('@');
    khSheet.setFrozenRows(1);
  } else {
    if (khSheet.getLastColumn() < 9 || String(khSheet.getRange(1, 9).getValue()).trim() === '') {
      khSheet.getRange(1, 9)
        .setValue('GiaDinh')
        .setBackground('#6A9E9F')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
      khSheet.getRange('I:I').setNumberFormat('@');
    }
  }

  var gdSheet = ss.getSheetByName('GiaoDich');
  if (!gdSheet) {
    gdSheet = ss.insertSheet('GiaoDich');
    gdSheet.appendRow(['TxID', 'CustomerID', 'Loai', 'SoTien', 'GhiChu', 'Ngay']);
    styleHeader_(gdSheet, 6, '#8EA885');
    gdSheet.getRange('A:C').setNumberFormat('@');
    gdSheet.getRange('D:D').setNumberFormat('#,##0');
    gdSheet.getRange('E:F').setNumberFormat('@');
    gdSheet.setFrozenRows(1);
  }

  var cfgSheet = ss.getSheetByName('CauHinh');
  if (!cfgSheet) {
    cfgSheet = ss.insertSheet('CauHinh');
    cfgSheet.appendRow(['Key', 'Value']);
    styleHeader_(cfgSheet, 2, '#E08369');
    cfgSheet.getRange('A:B').setNumberFormat('@');
    cfgSheet.getRange(2, 1, 9, 2).setValues([
      ['bank_id', 'MB'],
      ['bank_no', 'VQRQADSEP1971'],
      ['bank_name', 'TRAN THI HOA'],
      ['store_logo', ''],
      ['store_name', 'Tạp Hoá Tiếng Hoa'],
      ['store_phone', '0396038575'],
      ['store_address', 'Thôn Quế Phú, Xã Xuân Phú, TP Đà Nẵng'],
      ['customer_web_url', ''],
      ['auto_approve_web', 'false']
    ]);
    cfgSheet.setFrozenRows(1);
  }

  var paySheet = ss.getSheetByName('ChoDuyet');
  if (!paySheet) {
    paySheet = ss.insertSheet('ChoDuyet');
    paySheet.appendRow([
      'PayID', 'TargetType', 'TargetID', 'TargetName', 'TargetCode',
      'SoTien', 'PhuongThuc', 'NoiDungCK', 'TrangThai', 'GhiChu', 'ThoiGian'
    ]);
    styleHeader_(paySheet, 11, '#D97706');
    paySheet.getRange('A:E').setNumberFormat('@');
    paySheet.getRange('F:F').setNumberFormat('#,##0');
    paySheet.getRange('G:K').setNumberFormat('@');
    paySheet.setFrozenRows(1);
  }

  ['Sheet1', 'Trang tính1'].forEach(function(defaultName) {
    var s = ss.getSheetByName(defaultName);
    if (s && ss.getSheets().length > 4 && s.getLastRow() <= 1) {
      ss.deleteSheet(s);
    }
  });

  return { khSheet: khSheet, gdSheet: gdSheet, cfgSheet: cfgSheet, paySheet: paySheet };
}

function styleHeader_(sheet, numCols, hexColor) {
  var range = sheet.getRange(1, 1, 1, numCols);
  range.setBackground(hexColor)
       .setFontColor('#FFFFFF')
       .setFontWeight('bold');
}

function formatDateCell_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]') {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(val).trim();
}

function toAsciiSlug_(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .trim()
    .replace(/\s+/g, '-');
}

function readConfigMap_(cfgSheet) {
  var cfgValues = cfgSheet.getDataRange().getValues();
  var map = {
    bank_id: 'MB',
    bank_no: 'VQRQADSEP1971',
    bank_name: 'TRAN THI HOA',
    store_logo: '',
    store_name: 'Tạp Hoá Tiếng Hoa',
    store_phone: '0396038575',
    store_address: 'Thôn Quế Phú, Xã Xuân Phú, TP Đà Nẵng',
    customer_web_url: '',
    auto_approve_web: 'false'
  };
  for (var i = 1; i < cfgValues.length; i++) {
    var k = String(cfgValues[i][0] || '').trim();
    var v = String(cfgValues[i][1] || '');
    if (k) map[k] = v;
  }
  return map;
}

/**
 * Lấy toàn bộ dữ liệu khởi tạo cho ứng dụng Google Apps Script
 */
function getInitialData() {
  var ss = getSpreadsheet_();
  var sheets = ensureSheets_(ss);
  var cfg = readConfigMap_(sheets.cfgSheet);

  var gdValues = sheets.gdSheet.getDataRange().getValues();
  var txMap = {};
  for (var j = 1; j < gdValues.length; j++) {
    var row = gdValues[j];
    if (!row[0] && !row[1]) continue;
    var custId = String(row[1]);
    if (!txMap[custId]) txMap[custId] = [];
    txMap[custId].push({
      id: String(row[0]),
      type: String(row[2] || 'thu'),
      amount: Number(row[3]) || 0,
      note: String(row[4] || ''),
      date: formatDateCell_(row[5])
    });
  }

  var khValues = sheets.khSheet.getDataRange().getValues();
  var customers = [];
  for (var kIdx = 1; kIdx < khValues.length; kIdx++) {
    var cRow = khValues[kIdx];
    if (!cRow[0] && !cRow[2]) continue;
    var cId = String(cRow[0]);
    customers.push({
      id: cId,
      code: String(cRow[1] || ''),
      name: String(cRow[2] || ''),
      phone: String(cRow[3] || ''),
      address: String(cRow[4] || ''),
      note: String(cRow[5] || ''),
      balance: Number(cRow[6]) || 0,
      avatar: String(cRow[7] || ''),
      family: String(cRow[8] || '').trim(),
      history: txMap[cId] || []
    });
  }

  customers.reverse();

  var payValues = sheets.paySheet.getDataRange().getValues();
  var pendingPayments = [];
  for (var pIdx = 1; pIdx < payValues.length; pIdx++) {
    var pRow = payValues[pIdx];
    if (!pRow[0]) continue;
    pendingPayments.push({
      id: String(pRow[0]),
      targetType: String(pRow[1] || 'customer'),
      targetId: String(pRow[2] || ''),
      targetName: String(pRow[3] || ''),
      targetCode: String(pRow[4] || ''),
      amount: Number(pRow[5]) || 0,
      method: String(pRow[6] || 'bank_transfer'),
      transferContent: String(pRow[7] || ''),
      status: String(pRow[8] || 'pending'),
      payerNote: String(pRow[9] || ''),
      createdAt: String(pRow[10] || '')
    });
  }
  pendingPayments.reverse();

  return {
    customers: customers,
    bankInfo: { id: cfg.bank_id, no: cfg.bank_no, name: cfg.bank_name },
    storeLogo: cfg.store_logo,
    storeSettings: {
      storeName: cfg.store_name,
      storePhone: cfg.store_phone,
      storeAddress: cfg.store_address,
      customerWebUrl: cfg.customer_web_url,
      autoApproveWeb: cfg.auto_approve_web === 'true'
    },
    pendingPayments: pendingPayments,
    sheetUrl: ss.getUrl()
  };
}

/**
 * ============================================================================
 * API CÔNG KHAI CHO WEBSITE KHÁCH HÀNG XEM NỢ & THANH TOÁN
 * ============================================================================
 */
function handlePublicGet_(params) {
  var action = String(params.action || '');
  if (action === 'ping') {
    var ssPing = getSpreadsheet_();
    var sheetsPing = ensureSheets_(ssPing);
    var cfgPing = readConfigMap_(sheetsPing.cfgSheet);
    return jsonOutput_({
      ok: true,
      storeName: cfgPing.store_name,
      bankId: cfgPing.bank_id
    });
  }

  if (action === 'publicLookup') {
    var q = String(params.q || '').trim();
    var typeHint = String(params.type || '').trim();
    return jsonOutput_(buildPublicLookupResponse_(q, typeHint));
  }

  return jsonOutput_({ ok: false, error: 'Action không được hỗ trợ' });
}

function buildPublicLookupResponse_(query, typeHint) {
  var data = getInitialData();
  var cleanQ = String(query || '').trim();
  var qLower = cleanQ.toLowerCase();
  var qDigits = cleanQ.replace(/\D/g, '');
  var qSlug = toAsciiSlug_(cleanQ);

  var publicStore = {
    storeName: data.storeSettings.storeName || 'Tạp Hoá Tiếng Hoa',
    storeSubtitle: (data.storeSettings.storeName || 'Tạp hoá Tiếng Hoa') + ' ©',
    storePhone: data.storeSettings.storePhone || '',
    storeAddress: data.storeSettings.storeAddress || '',
    storeLogo: data.storeLogo || '',
    bankInfo: data.bankInfo,
    autoApproveWebPayments: !!data.storeSettings.autoApproveWeb
  };

  if (!cleanQ) {
    return {
      ok: true,
      store: publicStore,
      found: false,
      type: null,
      customer: null,
      family: null,
      pendingSubmissions: []
    };
  }

  function findFamilyMatch_() {
    var famMap = {};
    data.customers.forEach(function(c) {
      var fam = (c.family || '').trim();
      if (!fam) return;
      var k = fam.toLowerCase();
      if (!famMap[k]) {
        famMap[k] = {
          name: fam,
          slug: toAsciiSlug_(fam),
          members: [],
          totalBalance: 0,
          owingCount: 0,
          txCount: 0
        };
      }
      famMap[k].members.push(c);
      famMap[k].totalBalance += Number(c.balance) || 0;
      if ((Number(c.balance) || 0) > 0) famMap[k].owingCount++;
      famMap[k].txCount += (c.history ? c.history.length : 0);
    });
    var keys = Object.keys(famMap);
    for (var i = 0; i < keys.length; i++) {
      var g = famMap[keys[i]];
      if (g.name.toLowerCase() === qLower || g.slug === qSlug || g.slug === qLower) {
        return g;
      }
    }
    return null;
  }

  function findCustomerMatch_() {
    var list = data.customers;
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].code || '').toLowerCase() === qLower) return list[i];
    }
    for (var j = 0; j < list.length; j++) {
      if (String(list[j].id || '').toLowerCase() === qLower) return list[j];
    }
    if (qDigits.length >= 6) {
      for (var k = 0; k < list.length; k++) {
        if (String(list[k].phone || '').replace(/\D/g, '') === qDigits) return list[k];
      }
    }
    for (var m = 0; m < list.length; m++) {
      if (String(list[m].name || '').toLowerCase().indexOf(qLower) !== -1) return list[m];
    }
    return null;
  }

  if (typeHint === 'family') {
    var famFirst = findFamilyMatch_();
    if (famFirst) {
      return {
        ok: true,
        store: publicStore,
        found: true,
        type: 'family',
        customer: null,
        family: famFirst,
        pendingSubmissions: data.pendingPayments.filter(function(p) {
          return p.status === 'pending' && p.targetType === 'family' &&
            (p.targetId === famFirst.slug || p.targetName.toLowerCase() === famFirst.name.toLowerCase());
        })
      };
    }
  }

  var cust = findCustomerMatch_();
  if (cust) {
    return {
      ok: true,
      store: publicStore,
      found: true,
      type: 'customer',
      customer: cust,
      family: null,
      pendingSubmissions: data.pendingPayments.filter(function(p) {
        return p.status === 'pending' && p.targetType === 'customer' && String(p.targetId) === String(cust.id);
      })
    };
  }

  var fam = findFamilyMatch_();
  if (fam) {
    return {
      ok: true,
      store: publicStore,
      found: true,
      type: 'family',
      customer: null,
      family: fam,
      pendingSubmissions: data.pendingPayments.filter(function(p) {
        return p.status === 'pending' && p.targetType === 'family' &&
          (p.targetId === fam.slug || p.targetName.toLowerCase() === fam.name.toLowerCase());
      })
    };
  }

  return {
    ok: true,
    store: publicStore,
    found: false,
    type: null,
    customer: null,
    family: null,
    pendingSubmissions: []
  };
}

function submitPublicPaymentFromWeb_(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    var cfg = readConfigMap_(sheets.cfgSheet);

    var targetType = body.targetType === 'family' ? 'family' : 'customer';
    var targetIdRaw = String(body.targetId || '').trim();
    var amount = Math.round(Number(body.amount) || 0);
    var method = String(body.method || 'bank_transfer');
    var transferContent = String(body.transferContent || '').trim();
    var payerNote = String(body.payerNote || '').trim();

    if (amount <= 0) throw new Error('Số tiền thanh toán phải lớn hơn 0');

    var lookup = buildPublicLookupResponse_(targetIdRaw, targetType);
    if (!lookup.found) throw new Error('Không tìm thấy hồ sơ công nợ để thanh toán');

    var targetId = targetType === 'family' ? lookup.family.slug : lookup.customer.id;
    var targetName = targetType === 'family' ? lookup.family.name : lookup.customer.name;
    var targetCode = targetType === 'family'
      ? ('GD-' + toAsciiSlug_(lookup.family.name).replace(/-/g, '').toUpperCase().slice(0, 8))
      : lookup.customer.code;

    var autoApprove = (cfg.auto_approve_web === 'true') || (method !== 'bank_transfer');
    var payId = 'PAY' + Date.now() + Math.floor(Math.random() * 1000);
    var nowIso = new Date().toISOString();
    var status = autoApprove ? 'approved' : 'pending';

    var rowIdx = sheets.paySheet.getLastRow() + 1;
    sheets.paySheet.getRange(rowIdx, 1, 1, 5).setNumberFormat('@');
    sheets.paySheet.getRange(rowIdx, 6).setNumberFormat('#,##0');
    sheets.paySheet.getRange(rowIdx, 7, 1, 5).setNumberFormat('@');
    sheets.paySheet.getRange(rowIdx, 1, 1, 11).setValues([[
      payId,
      targetType,
      targetId,
      targetName,
      targetCode,
      amount,
      method,
      transferContent || ('TTNO ' + targetCode),
      status,
      payerNote,
      nowIso
    ]]);

    if (autoApprove) {
      applyApprovedPaymentToSheets_(sheets, targetType, targetId, targetName, amount, method, transferContent);
    }

    SpreadsheetApp.flush();

    var refreshedLookup = buildPublicLookupResponse_(
      targetType === 'family' ? targetId : targetCode,
      targetType
    );

    return {
      ok: true,
      autoApproved: autoApprove,
      submission: {
        id: payId,
        targetType: targetType,
        targetId: targetId,
        targetName: targetName,
        targetCode: targetCode,
        amount: amount,
        method: method,
        transferContent: transferContent || ('TTNO ' + targetCode),
        status: status,
        createdAt: nowIso
      },
      lookupResult: refreshedLookup
    };
  } finally {
    lock.releaseLock();
  }
}

function applyApprovedPaymentToSheets_(sheets, targetType, targetId, targetName, amount, method, transferContent) {
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var methodLabel = method === 'bank_transfer'
    ? 'Chuyển khoản VietQR'
    : (method === 'atm_card' ? 'Thẻ ATM nội địa' : 'Thẻ Visa / Mastercard');
  var txNote = 'Khách thanh toán qua web (' + methodLabel + ')' + (transferContent ? ' · ' + transferContent : '');

  var khValues = sheets.khSheet.getDataRange().getValues();

  if (targetType === 'customer') {
    for (var i = 1; i < khValues.length; i++) {
      if (String(khValues[i][0]) === String(targetId)) {
        var curBal = Number(khValues[i][6]) || 0;
        var newBal = curBal - amount;
        appendGdRow_(sheets.gdSheet, 'TXWEB' + Date.now(), String(targetId), 'chi', amount, txNote, today);
        sheets.khSheet.getRange(i + 1, 7).setNumberFormat('#,##0').setValue(newBal);
        return;
      }
    }
    throw new Error('Không tìm thấy khách hàng để gạch nợ');
  } else {
    var members = [];
    for (var m = 1; m < khValues.length; m++) {
      var famName = String(khValues[m][8] || '').trim();
      if (famName && (toAsciiSlug_(famName) === targetId || famName.toLowerCase() === String(targetName).toLowerCase())) {
        members.push({ rowIndex: m + 1, id: String(khValues[m][0]), balance: Number(khValues[m][6]) || 0 });
      }
    }
    if (members.length === 0) throw new Error('Không tìm thấy thành viên gia đình để gạch nợ');
    members.sort(function(a, b) { return b.balance - a.balance; });

    var remaining = amount;
    for (var k = 0; k < members.length && remaining > 0; k++) {
      if (members[k].balance <= 0) continue;
      var pay = Math.min(remaining, members[k].balance);
      appendGdRow_(sheets.gdSheet, 'TXFAM' + Date.now() + k, members[k].id, 'chi', pay, txNote, today);
      sheets.khSheet.getRange(members[k].rowIndex, 7).setNumberFormat('#,##0').setValue(members[k].balance - pay);
      remaining -= pay;
    }
    if (remaining > 0) {
      appendGdRow_(sheets.gdSheet, 'TXFAM' + Date.now() + 'R', members[0].id, 'chi', remaining, txNote, today);
      var latestBal = Number(sheets.khSheet.getRange(members[0].rowIndex, 7).getValue()) || 0;
      sheets.khSheet.getRange(members[0].rowIndex, 7).setNumberFormat('#,##0').setValue(latestBal - remaining);
    }
  }
}

function appendGdRow_(gdSheet, txId, custId, type, amount, note, dateStr) {
  var r = gdSheet.getLastRow() + 1;
  gdSheet.getRange(r, 1, 1, 3).setNumberFormat('@');
  gdSheet.getRange(r, 4).setNumberFormat('#,##0');
  gdSheet.getRange(r, 5, 1, 2).setNumberFormat('@');
  gdSheet.getRange(r, 1, 1, 6).setValues([[txId, custId, type, amount, note, dateStr]]);
}

function resolvePendingPaymentApi(payId, decision) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    var values = sheets.paySheet.getDataRange().getValues();
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][0]) === String(payId)) {
        if (String(values[i][8]) !== 'pending') {
          throw new Error('Yêu cầu thanh toán đã được xử lý trước đó');
        }
        var nextStatus = decision === 'approve' ? 'approved' : 'rejected';
        if (decision === 'approve') {
          applyApprovedPaymentToSheets_(
            sheets,
            String(values[i][1]),
            String(values[i][2]),
            String(values[i][3]),
            Number(values[i][5]) || 0,
            String(values[i][6]),
            String(values[i][7])
          );
        }
        sheets.paySheet.getRange(i + 1, 9).setValue(nextStatus);
        SpreadsheetApp.flush();
        return getInitialData();
      }
    }
    throw new Error('Không tìm thấy yêu cầu thanh toán');
  } finally {
    lock.releaseLock();
  }
}

function addCustomerApi(cust) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    var khSheet = sheets.khSheet;
    var rowIdx = khSheet.getLastRow() + 1;
    khSheet.getRange(rowIdx, 1, 1, 6).setNumberFormat('@');
    khSheet.getRange(rowIdx, 7).setNumberFormat('#,##0');
    khSheet.getRange(rowIdx, 8, 1, 2).setNumberFormat('@');
    khSheet.getRange(rowIdx, 1, 1, 9).setValues([[
      String(cust.id),
      String(cust.code || ''),
      String(cust.name || ''),
      String(cust.phone || ''),
      String(cust.address || ''),
      String(cust.note || ''),
      Number(cust.balance) || 0,
      String(cust.avatar || ''),
      String(cust.family || '').trim()
    ]]);
    SpreadsheetApp.flush();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function updateCustomerApi(cust) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    var khSheet = sheets.khSheet;
    var values = khSheet.getDataRange().getValues();
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][0]) === String(cust.id)) {
        var r = i + 1;
        khSheet.getRange(r, 3, 1, 3).setNumberFormat('@');
        khSheet.getRange(r, 8, 1, 2).setNumberFormat('@');
        khSheet.getRange(r, 3).setValue(String(cust.name || ''));
        khSheet.getRange(r, 4).setValue(String(cust.phone || ''));
        khSheet.getRange(r, 5).setValue(String(cust.address || ''));
        khSheet.getRange(r, 8).setValue(String(cust.avatar || ''));
        khSheet.getRange(r, 9).setValue(String(cust.family || '').trim());
        SpreadsheetApp.flush();
        return { success: true };
      }
    }
    throw new Error('Không tìm thấy khách hàng để cập nhật');
  } finally {
    lock.releaseLock();
  }
}

function assignFamilyBatchApi(custIds, familyName) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    var khSheet = sheets.khSheet;
    var values = khSheet.getDataRange().getValues();
    var idSet = {};
    (custIds || []).forEach(function(id) { idSet[String(id)] = true; });
    var cleanFamily = String(familyName || '').trim();
    for (var i = 1; i < values.length; i++) {
      if (idSet[String(values[i][0])]) {
        khSheet.getRange(i + 1, 9).setNumberFormat('@').setValue(cleanFamily);
      }
    }
    SpreadsheetApp.flush();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function renameFamilyApi(oldFamilyName, newFamilyName) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    var khSheet = sheets.khSheet;
    var values = khSheet.getDataRange().getValues();
    var oldKey = String(oldFamilyName || '').trim().toLowerCase();
    var cleanNew = String(newFamilyName || '').trim();
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][8] || '').trim().toLowerCase() === oldKey) {
        khSheet.getRange(i + 1, 9).setNumberFormat('@').setValue(cleanNew);
      }
    }
    SpreadsheetApp.flush();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function deleteCustomerApi(custId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    var khValues = sheets.khSheet.getDataRange().getValues();
    for (var i = khValues.length - 1; i >= 1; i--) {
      if (String(khValues[i][0]) === String(custId)) sheets.khSheet.deleteRow(i + 1);
    }
    var gdValues = sheets.gdSheet.getDataRange().getValues();
    for (var j = gdValues.length - 1; j >= 1; j--) {
      if (String(gdValues[j][1]) === String(custId)) sheets.gdSheet.deleteRow(j + 1);
    }
    SpreadsheetApp.flush();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function updateCustomerBalanceCell_(khSheet, custId, newBalance) {
  var values = khSheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(custId)) {
      khSheet.getRange(i + 1, 7).setNumberFormat('#,##0').setValue(Number(newBalance) || 0);
      return true;
    }
  }
  return false;
}

function addTransactionApi(custId, tx, newBalance) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    appendGdRow_(
      sheets.gdSheet,
      String(tx.id),
      String(custId),
      String(tx.type),
      Number(tx.amount) || 0,
      String(tx.note || ''),
      String(tx.date || '')
    );
    updateCustomerBalanceCell_(sheets.khSheet, custId, newBalance);
    SpreadsheetApp.flush();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function editTransactionApi(custId, txId, newAmount, newBalance) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    var values = sheets.gdSheet.getDataRange().getValues();
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][0]) === String(txId) && String(values[i][1]) === String(custId)) {
        sheets.gdSheet.getRange(i + 1, 4).setNumberFormat('#,##0').setValue(Number(newAmount) || 0);
        updateCustomerBalanceCell_(sheets.khSheet, custId, newBalance);
        SpreadsheetApp.flush();
        return { success: true };
      }
    }
    throw new Error('Không tìm thấy giao dịch');
  } finally {
    lock.releaseLock();
  }
}

function deleteTransactionApi(custId, txId, newBalance) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    var values = sheets.gdSheet.getDataRange().getValues();
    for (var i = values.length - 1; i >= 1; i--) {
      if (String(values[i][0]) === String(txId) && String(values[i][1]) === String(custId)) {
        sheets.gdSheet.deleteRow(i + 1);
        updateCustomerBalanceCell_(sheets.khSheet, custId, newBalance);
        SpreadsheetApp.flush();
        return { success: true };
      }
    }
    throw new Error('Không tìm thấy giao dịch để xoá');
  } finally {
    lock.releaseLock();
  }
}

function setConfigKey_(cfgSheet, key, value) {
  var values = cfgSheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]).trim() === key) {
      cfgSheet.getRange(i + 1, 2).setNumberFormat('@').setValue(String(value || ''));
      return;
    }
  }
  var r = cfgSheet.getLastRow() + 1;
  cfgSheet.getRange(r, 1, 1, 2).setNumberFormat('@').setValues([[key, String(value || '')]]);
}

function saveBankSettingsApi(bankInfo, storeSettings) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    setConfigKey_(sheets.cfgSheet, 'bank_id', bankInfo.id || '');
    setConfigKey_(sheets.cfgSheet, 'bank_no', bankInfo.no || '');
    setConfigKey_(sheets.cfgSheet, 'bank_name', bankInfo.name || '');
    if (storeSettings) {
      if (storeSettings.storeName !== undefined) setConfigKey_(sheets.cfgSheet, 'store_name', storeSettings.storeName);
      if (storeSettings.storePhone !== undefined) setConfigKey_(sheets.cfgSheet, 'store_phone', storeSettings.storePhone);
      if (storeSettings.storeAddress !== undefined) setConfigKey_(sheets.cfgSheet, 'store_address', storeSettings.storeAddress);
      if (storeSettings.customerWebUrl !== undefined) setConfigKey_(sheets.cfgSheet, 'customer_web_url', storeSettings.customerWebUrl);
      if (storeSettings.autoApproveWeb !== undefined) setConfigKey_(sheets.cfgSheet, 'auto_approve_web', storeSettings.autoApproveWeb ? 'true' : 'false');
    }
    SpreadsheetApp.flush();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function saveStoreLogoApi(logoBase64) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    setConfigKey_(sheets.cfgSheet, 'store_logo', logoBase64 || '');
    SpreadsheetApp.flush();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function importAllDataApi(customersList, logoBase64) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    var khSheet = sheets.khSheet;
    var gdSheet = sheets.gdSheet;
    if (khSheet.getLastRow() > 1) khSheet.getRange(2, 1, khSheet.getLastRow() - 1, 9).clearContent();
    if (gdSheet.getLastRow() > 1) gdSheet.getRange(2, 1, gdSheet.getLastRow() - 1, 6).clearContent();

    var khRows = [];
    var gdRows = [];
    var listCopy = (customersList || []).slice().reverse();
    listCopy.forEach(function(c) {
      var cId = String(c.id || Date.now() + Math.floor(Math.random() * 1000));
      khRows.push([
        cId, String(c.code || ''), String(c.name || ''), String(c.phone || ''),
        String(c.address || ''), String(c.note || ''), Number(c.balance) || 0,
        String(c.avatar || ''), String(c.family || '').trim()
      ]);
      if (Array.isArray(c.history)) {
        c.history.forEach(function(h) {
          gdRows.push([
            String(h.id || 'TX' + Date.now() + Math.floor(Math.random() * 10000)),
            cId, String(h.type || 'thu'), Number(h.amount) || 0,
            String(h.note || ''), String(h.date || '')
          ]);
        });
      }
    });

    if (khRows.length > 0) {
      khSheet.getRange(2, 1, khRows.length, 6).setNumberFormat('@');
      khSheet.getRange(2, 7, khRows.length, 1).setNumberFormat('#,##0');
      khSheet.getRange(2, 8, khRows.length, 2).setNumberFormat('@');
      khSheet.getRange(2, 1, khRows.length, 9).setValues(khRows);
    }
    if (gdRows.length > 0) {
      gdSheet.getRange(2, 1, gdRows.length, 3).setNumberFormat('@');
      gdSheet.getRange(2, 4, gdRows.length, 1).setNumberFormat('#,##0');
      gdSheet.getRange(2, 5, gdRows.length, 2).setNumberFormat('@');
      gdSheet.getRange(2, 1, gdRows.length, 6).setValues(gdRows);
    }
    if (typeof logoBase64 === 'string' && logoBase64.length > 0) {
      setConfigKey_(sheets.cfgSheet, 'store_logo', logoBase64);
    }
    SpreadsheetApp.flush();
    return getInitialData();
  } finally {
    lock.releaseLock();
  }
}

function fetchVietQrFromServer(bankId, bankNo, amount, desc, accountName) {
  var cleanBank = String(bankId || 'MB').trim().toUpperCase();
  if (cleanBank === 'MBB') cleanBank = 'MB';
  var cleanNo = String(bankNo || '').replace(/\s+/g, '');
  var cleanAmount = Math.max(0, parseInt(amount, 10) || 0);
  var url = 'https://img.vietqr.io/image/' +
    encodeURIComponent(cleanBank) + '-' +
    encodeURIComponent(cleanNo) + '-qr_only.png?amount=' +
    cleanAmount + '&addInfo=' + encodeURIComponent(desc || '') +
    '&accountName=' + encodeURIComponent(accountName || '');
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (res.getResponseCode() === 200) {
    var blob = res.getBlob();
    var base64 = Utilities.base64Encode(blob.getBytes());
    return 'data:' + blob.getContentType() + ';base64,' + base64;
  }
  return '';
}
