const SHEETS = {
  bengkel: 'Master_Bengkel',
  inventory: 'Master_Inventory',
  transactions: 'Transaksi_Sales',
};

const HEADERS = {
  bengkel: ['id', 'nama', 'dpmsCode', 'shareCode', 'salesName', 'typeOutlet', 'area', 'paymentSystem', 'createdAt', 'updatedAt'],
  inventory: ['id', 'sku', 'category', 'stockActual', 'unitConversion', 'price', 'criticalStock', 'createdAt', 'updatedAt'],
  transactions: ['id', 'date', 'bengkelId', 'bengkelName', 'inventoryId', 'sku', 'quantity', 'unitConversion', 'literTotal', 'cartonTotal', 'unitPrice', 'grossValue', 'discountRate', 'discountValue', 'totalValue', 'status', 'salesName', 'paymentSystem', 'createdAt'],
};

function doGet(e) {
  setupSheets_();
  if (e.parameter.payload) {
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const body = JSON.parse(e.parameter.payload || '{}');
      return json_(routeAction_(body), e.parameter.callback);
    } catch (err) {
      return json_({ ok: false, error: err.message }, e.parameter.callback);
    } finally {
      lock.releaseLock();
    }
  }
  const action = (e.parameter.action || 'list').toLowerCase();
  if (action === 'setup') return json_({ ok: true, message: 'Sheets ready' }, e.parameter.callback);
  if (action === 'list') return json_(listAll_(), e.parameter.callback);
  return json_({ ok: false, error: 'Unknown action' }, e.parameter.callback);
}

function doPost(e) {
  setupSheets_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    return json_(routeAction_(body));
  } catch (err) {
    return json_({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}

function routeAction_(body) {
  const action = body.action;
  if (action === 'list') return listAll_();
  if (action === 'setup') return { ok: true, message: 'Sheets ready' };
  if (action === 'createBengkel') return saveRow_('bengkel', body.record);
  if (action === 'updateBengkel') return saveRow_('bengkel', body.record);
  if (action === 'deleteBengkel') return deleteRow_('bengkel', body.id);
  if (action === 'createInventory') return saveRow_('inventory', body.record);
  if (action === 'updateInventory') return saveRow_('inventory', body.record);
  if (action === 'deleteInventory') return deleteRow_('inventory', body.id);
  if (action === 'createOrder') return createOrder_(body.record);
  return { ok: false, error: 'Unknown action' };
}

function setupSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEETS).forEach((key) => {
    let sheet = ss.getSheetByName(SHEETS[key]);
    if (!sheet) sheet = ss.insertSheet(SHEETS[key]);
    const headers = HEADERS[key];
    const current = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    if (current.join('') === '') {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    } else {
      ensureHeaders_(sheet, headers);
    }
  });
}

function ensureHeaders_(sheet, headers) {
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  const current = sheet.getRange(1, 1, 1, lastColumn).getValues()[0].filter(String);
  const missing = headers.filter((header) => current.indexOf(header) === -1);
  if (missing.length === 0) return;
  sheet.getRange(1, current.length + 1, 1, missing.length).setValues([missing]);
}

function listAll_() {
  setupSheets_();
  return {
    ok: true,
    bengkel: readRows_('bengkel'),
    inventory: readRows_('inventory').map((row) => normalizeInventory_(row)),
    transactions: readRows_('transactions').map((row) => normalizeTransaction_(row)),
  };
}

function readRows_(key) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS[key]);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = getSheetHeaders_(sheet, key);
  return values.slice(1).filter((row) => row[0]).map((row) => {
    const record = {};
    headers.forEach((header, index) => record[header] = row[index]);
    return record;
  });
}

function saveRow_(key, record) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS[key]);
  const headers = getSheetHeaders_(sheet, key);
  const now = new Date().toISOString();
  const rows = readRows_(key);
  const id = record.id || Utilities.getUuid();
  const next = Object.assign({}, record, {
    id,
    createdAt: record.createdAt || now,
    updatedAt: now,
  });
  assertUnique_(key, next, rows);
  const rowIndex = findRowIndexById_(sheet, id);
  const values = headers.map((header) => next[header] ?? '');
  if (rowIndex > 0) sheet.getRange(rowIndex, 1, 1, headers.length).setValues([values]);
  else sheet.appendRow(values);
  return Object.assign({ ok: true }, listAll_());
}

function deleteRow_(key, id) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS[key]);
  const rowIndex = findRowIndexById_(sheet, id);
  if (rowIndex > 0) sheet.deleteRow(rowIndex);
  return Object.assign({ ok: true }, listAll_());
}

function createOrder_(record) {
  const inventorySheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.inventory);
  const inventory = readRows_('inventory').map((row) => normalizeInventory_(row));
  const item = inventory.find((row) => row.id === record.inventoryId);
  if (!item) throw new Error('SKU tidak ditemukan');
  const quantity = Number(record.quantity || 0);
  if (quantity <= 0) throw new Error('Jumlah order harus lebih dari 0');
  if (item.stockActual < quantity) {
    return {
      ok: false,
      error: 'Stok Gudang Tidak Mencukupi',
      availableStock: item.stockActual,
    };
  }

  const nextStock = item.stockActual - quantity;
  const itemRow = findRowIndexById_(inventorySheet, item.id);
  const stockColumn = HEADERS.inventory.indexOf('stockActual') + 1;
  inventorySheet.getRange(itemRow, stockColumn).setValue(nextStock);

  const bengkel = readRows_('bengkel').find((row) => row.id === record.bengkelId);
  if (!bengkel) throw new Error('Bengkel tidak ditemukan');

  const now = new Date().toISOString();
  const grossValue = quantity * Number(item.price || 0);
  const discountRate = getPaymentDiscountRate_(bengkel.paymentSystem);
  const discountValue = Math.round(grossValue * discountRate);
  const transaction = {
    id: Utilities.getUuid(),
    date: record.date || now.slice(0, 10),
    bengkelId: bengkel.id,
    bengkelName: bengkel.nama,
    inventoryId: item.id,
    sku: item.sku,
    quantity,
    unitConversion: item.unitConversion,
    literTotal: quantity * Number(item.unitConversion || 0),
    cartonTotal: quantity,
    unitPrice: item.price,
    grossValue,
    discountRate,
    discountValue,
    totalValue: grossValue - discountValue,
    status: 'Disetujui/Diproses',
    salesName: bengkel.salesName,
    paymentSystem: bengkel.paymentSystem,
    createdAt: now,
  };
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.transactions);
  sheet.appendRow(getSheetHeaders_(sheet, 'transactions').map((header) => transaction[header] ?? ''));
  return Object.assign({ ok: true, message: 'Order berhasil dan stok sudah dipotong' }, listAll_());
}

function getSheetHeaders_(sheet, key) {
  const lastColumn = Math.max(sheet.getLastColumn(), HEADERS[key].length);
  const headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0].filter(String);
  return headers.length ? headers : HEADERS[key];
}

function getPaymentDiscountRate_(paymentSystem) {
  const payment = String(paymentSystem || '').trim().toLowerCase();
  return payment === 'cash' || payment === 'cod' ? 0.02 : 0;
}

function assertUnique_(key, record, rows) {
  const uniqueFields = key === 'bengkel' ? ['dpmsCode', 'shareCode'] : key === 'inventory' ? ['sku'] : [];
  uniqueFields.forEach((field) => {
    const duplicate = rows.find((row) => String(row[field]).toLowerCase() === String(record[field]).toLowerCase() && row.id !== record.id);
    if (duplicate) throw new Error(`${field} sudah digunakan`);
  });
}

function findRowIndexById_(sheet, id) {
  const values = sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), 1).getValues().flat();
  const index = values.findIndex((value) => value === id);
  return index < 0 ? -1 : index + 1;
}

function normalizeInventory_(row) {
  row.stockActual = Number(row.stockActual || 0);
  row.unitConversion = Number(row.unitConversion || 0);
  row.price = Number(row.price || 0);
  row.criticalStock = Number(row.criticalStock || 0);
  return row;
}

function normalizeTransaction_(row) {
  row.quantity = Number(row.quantity || 0);
  row.unitConversion = Number(row.unitConversion || 0);
  row.literTotal = Number(row.literTotal || 0);
  row.cartonTotal = Number(row.cartonTotal || 0);
  row.unitPrice = Number(row.unitPrice || 0);
  row.grossValue = Number(row.grossValue || row.quantity * row.unitPrice);
  row.discountRate = row.discountRate === '' || row.discountRate == null ? getPaymentDiscountRate_(row.paymentSystem) : Number(row.discountRate || 0);
  row.discountValue = row.discountValue === '' || row.discountValue == null ? Math.round(row.grossValue * row.discountRate) : Number(row.discountValue || 0);
  row.totalValue = Number(row.totalValue || row.grossValue - row.discountValue);
  return row;
}

function json_(payload, callback) {
  const body = callback
    ? `${callback}(${JSON.stringify(payload)});`
    : JSON.stringify(payload);
  return ContentService
    .createTextOutput(body)
    .setMimeType(callback ? ContentService.MimeType.JAVASCRIPT : ContentService.MimeType.JSON);
}
