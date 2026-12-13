/**
 * ============================================================================
 * SỔ NỢ THÔNG MINH - GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * Hỗ trợ: Khách hàng, Giao dịch, Nhóm Gia Đình, VietQR Server & Google Sheets
 * ============================================================================
 */

function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Sổ Nợ Thông Minh - Tạp Hoá Tiếng Hoa')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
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
 * Đảm bảo đủ 3 Sheet và tự động nâng cấp thêm cột GiaDinh (cột I) nếu là Sheet cũ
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
    cfgSheet.getRange(2, 1, 4, 2).setValues([
      ['bank_id', 'MB'],
      ['bank_no', 'VQRQADSEP1971'],
      ['bank_name', 'TRAN THI HOA'],
      ['store_logo', '']
    ]);
    cfgSheet.setFrozenRows(1);
  }

  ['Sheet1', 'Trang tính1'].forEach(function(defaultName) {
    var s = ss.getSheetByName(defaultName);
    if (s && ss.getSheets().length > 3 && s.getLastRow() <= 1) {
      ss.deleteSheet(s);
    }
  });

  return { khSheet: khSheet, gdSheet: gdSheet, cfgSheet: cfgSheet };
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

/**
 * Lấy toàn bộ dữ liệu khởi tạo
 */
function getInitialData() {
  var ss = getSpreadsheet_();
  var sheets = ensureSheets_(ss);

  var cfgValues = sheets.cfgSheet.getDataRange().getValues();
  var bankInfo = { id: 'MB', no: 'VQRQADSEP1971', name: 'TRAN THI HOA' };
  var storeLogo = '';

  for (var i = 1; i < cfgValues.length; i++) {
    var k = String(cfgValues[i][0] || '').trim();
    var v = String(cfgValues[i][1] || '');
    if (k === 'bank_id') bankInfo.id = v;
    else if (k === 'bank_no') bankInfo.no = v;
    else if (k === 'bank_name') bankInfo.name = v;
    else if (k === 'store_logo') storeLogo = v;
  }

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

  return {
    customers: customers,
    bankInfo: bankInfo,
    storeLogo: storeLogo,
    sheetUrl: ss.getUrl()
  };
}

/**
 * Thêm khách hàng mới
 */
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

/**
 * Cập nhật thông tin khách hàng
 */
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

/**
 * Gán hàng loạt khách hàng vào một Gia đình (hoặc gỡ khỏi gia đình)
 */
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
      var rowId = String(values[i][0]);
      if (idSet[rowId]) {
        khSheet.getRange(i + 1, 9).setNumberFormat('@').setValue(cleanFamily);
      }
    }
    SpreadsheetApp.flush();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Đổi tên Gia đình hàng loạt
 */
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
      var curFam = String(values[i][8] || '').trim().toLowerCase();
      if (curFam === oldKey) {
        khSheet.getRange(i + 1, 9).setNumberFormat('@').setValue(cleanNew);
      }
    }
    SpreadsheetApp.flush();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Xoá khách hàng & toàn bộ lịch sử giao dịch
 */
function deleteCustomerApi(custId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);

    var khSheet = sheets.khSheet;
    var khValues = khSheet.getDataRange().getValues();
    for (var i = khValues.length - 1; i >= 1; i--) {
      if (String(khValues[i][0]) === String(custId)) {
        khSheet.deleteRow(i + 1);
      }
    }

    var gdSheet = sheets.gdSheet;
    var gdValues = gdSheet.getDataRange().getValues();
    for (var j = gdValues.length - 1; j >= 1; j--) {
      if (String(gdValues[j][1]) === String(custId)) {
        gdSheet.deleteRow(j + 1);
      }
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
    var gdSheet = sheets.gdSheet;

    var rowIdx = gdSheet.getLastRow() + 1;
    gdSheet.getRange(rowIdx, 1, 1, 3).setNumberFormat('@');
    gdSheet.getRange(rowIdx, 4).setNumberFormat('#,##0');
    gdSheet.getRange(rowIdx, 5, 1, 2).setNumberFormat('@');

    gdSheet.getRange(rowIdx, 1, 1, 6).setValues([[
      String(tx.id),
      String(custId),
      String(tx.type),
      Number(tx.amount) || 0,
      String(tx.note || ''),
      String(tx.date || '')
    ]]);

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
    var gdSheet = sheets.gdSheet;
    var values = gdSheet.getDataRange().getValues();

    for (var i = 1; i < values.length; i++) {
      if (String(values[i][0]) === String(txId) && String(values[i][1]) === String(custId)) {
        gdSheet.getRange(i + 1, 4).setNumberFormat('#,##0').setValue(Number(newAmount) || 0);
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
    var gdSheet = sheets.gdSheet;
    var values = gdSheet.getDataRange().getValues();

    for (var i = values.length - 1; i >= 1; i--) {
      if (String(values[i][0]) === String(txId) && String(values[i][1]) === String(custId)) {
        gdSheet.deleteRow(i + 1);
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

function saveBankSettingsApi(bankInfo) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheets = ensureSheets_(ss);
    setConfigKey_(sheets.cfgSheet, 'bank_id', bankInfo.id || '');
    setConfigKey_(sheets.cfgSheet, 'bank_no', bankInfo.no || '');
    setConfigKey_(sheets.cfgSheet, 'bank_name', bankInfo.name || '');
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

    if (khSheet.getLastRow() > 1) {
      khSheet.getRange(2, 1, khSheet.getLastRow() - 1, 9).clearContent();
    }
    if (gdSheet.getLastRow() > 1) {
      gdSheet.getRange(2, 1, gdSheet.getLastRow() - 1, 6).clearContent();
    }

    var khRows = [];
    var gdRows = [];

    var listCopy = (customersList || []).slice().reverse();
    listCopy.forEach(function(c) {
      var cId = String(c.id || Date.now() + Math.floor(Math.random() * 1000));
      khRows.push([
        cId,
        String(c.code || ''),
        String(c.name || ''),
        String(c.phone || ''),
        String(c.address || ''),
        String(c.note || ''),
        Number(c.balance) || 0,
        String(c.avatar || ''),
        String(c.family || '').trim()
      ]);

      if (Array.isArray(c.history)) {
        c.history.forEach(function(h) {
          gdRows.push([
            String(h.id || 'TX' + Date.now() + Math.floor(Math.random() * 10000)),
            cId,
            String(h.type || 'thu'),
            Number(h.amount) || 0,
            String(h.note || ''),
            String(h.date || '')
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