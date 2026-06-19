const STORAGE_KEY = 'lubelogistics-state-v1';
const API_KEY = 'lubelogistics-api-url';

const seedState = {
  bengkel: [
    { id: 'b-001', nama: 'Bengkel Jaya', dpmsCode: 'DPMS001', shareCode: 'SC001', salesName: 'Andi', typeOutlet: 'MCO', area: 'Utara', paymentSystem: 'Cash' },
    { id: 'b-002', nama: 'Berkah Auto', dpmsCode: 'DPMS002', shareCode: 'SC002', salesName: 'Budi', typeOutlet: 'PCMO', area: 'Selatan', paymentSystem: 'Tempo' },
    { id: 'b-003', nama: 'Oto Prima Motor', dpmsCode: 'DPMS003', shareCode: 'SC003', salesName: 'Citra', typeOutlet: 'PCMO', area: 'Barat', paymentSystem: 'COD' },
  ],
  inventory: [
    { id: 'i-001', sku: 'Shell Helix HX7 10W-40', category: 'PCMO', stockActual: 56, unitConversion: 24, price: 510000, criticalStock: 12 },
    { id: 'i-002', sku: 'Castrol Power 1 4T', category: 'MCO', stockActual: 28, unitConversion: 12, price: 420000, criticalStock: 10 },
    { id: 'i-003', sku: 'Pertamina Fastron Gold', category: 'PCMO', stockActual: 8, unitConversion: 24, price: 620000, criticalStock: 10 },
  ],
  transactions: [
    { id: 't-001', date: '2026-01-12', bengkelId: 'b-001', bengkelName: 'Bengkel Jaya', inventoryId: 'i-002', sku: 'Castrol Power 1 4T', quantity: 3, unitConversion: 12, literTotal: 36, cartonTotal: 3, unitPrice: 420000, grossValue: 1260000, discountRate: 0.02, discountValue: 25200, totalValue: 1234800, status: 'Disetujui/Diproses', salesName: 'Andi', paymentSystem: 'Cash' },
    { id: 't-002', date: '2026-01-24', bengkelId: 'b-001', bengkelName: 'Bengkel Jaya', inventoryId: 'i-002', sku: 'Castrol Power 1 4T', quantity: 2, unitConversion: 12, literTotal: 24, cartonTotal: 2, unitPrice: 420000, grossValue: 840000, discountRate: 0.02, discountValue: 16800, totalValue: 823200, status: 'Disetujui/Diproses', salesName: 'Andi', paymentSystem: 'Cash' },
    { id: 't-003', date: '2026-03-08', bengkelId: 'b-002', bengkelName: 'Berkah Auto', inventoryId: 'i-001', sku: 'Shell Helix HX7 10W-40', quantity: 5, unitConversion: 24, literTotal: 120, cartonTotal: 5, unitPrice: 510000, grossValue: 2550000, discountRate: 0, discountValue: 0, totalValue: 2550000, status: 'Disetujui/Diproses', salesName: 'Budi', paymentSystem: 'Tempo' },
  ],
};

let state = loadState();
let apiUrl = localStorage.getItem(API_KEY) || '';
let currentView = 'dashboard';

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const number = new Intl.NumberFormat('id-ID');

document.addEventListener('DOMContentLoaded', () => {
  bindNavigation();
  bindForms();
  bindFilters();
  document.getElementById('quickOrderBtn').addEventListener('click', () => setView('orders'));
  document.getElementById('syncBtn').addEventListener('click', syncFromBackend);
  document.getElementById('exportBtn').addEventListener('click', exportDashboard);
  document.getElementById('globalSearch').addEventListener('input', render);
  document.querySelector('[name="apiUrl"]').value = apiUrl;
  document.querySelector('[name="date"]').valueAsDate = new Date();
  render();
  if (apiUrl) syncFromBackend();
});

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  const nextState = saved ? JSON.parse(saved) : structuredClone(seedState);
  return {
    bengkel: nextState.bengkel || [],
    inventory: (nextState.inventory || []).map(normalizeInventory),
    transactions: (nextState.transactions || []).map(normalizeTransaction),
  };
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function bindNavigation() {
  document.querySelectorAll('.nav-item').forEach((button) => {
    button.addEventListener('click', () => setView(button.dataset.view));
  });
}

function setView(view) {
  currentView = view;
  document.querySelectorAll('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.view === view));
  document.querySelectorAll('.view').forEach((item) => item.classList.toggle('active', item.id === `${view}View`));
  const titles = {
    dashboard: 'Dashboard Operasional',
    bengkel: 'Master Data Bengkel',
    inventory: 'Master SKU & Gudang',
    orders: 'Sales Order',
    settings: 'Pengaturan Integrasi',
  };
  document.getElementById('pageTitle').textContent = titles[view];
  render();
}

function bindForms() {
  document.getElementById('bengkelForm').addEventListener('submit', handleBengkelSubmit);
  document.getElementById('inventoryForm').addEventListener('submit', handleInventorySubmit);
  document.getElementById('orderForm').addEventListener('submit', handleOrderSubmit);
  document.getElementById('orderForm').addEventListener('input', updateOrderPreview);
  document.getElementById('settingsForm').addEventListener('submit', handleSettingsSubmit);
  document.getElementById('disconnectBtn').addEventListener('click', () => {
    apiUrl = '';
    localStorage.removeItem(API_KEY);
    render();
    toast('Mode lokal aktif');
  });
  document.querySelectorAll('[data-reset]').forEach((button) => {
    button.addEventListener('click', () => {
      document.getElementById(button.dataset.reset).reset();
      document.querySelector(`#${button.dataset.reset} [name="id"]`).value = '';
    });
  });
}

function bindFilters() {
  ['filterArea', 'filterSales', 'filterType', 'filterPayment'].forEach((id) => document.getElementById(id).addEventListener('change', render));
}

async function handleBengkelSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const record = Object.fromEntries(new FormData(form));
  const duplicate = state.bengkel.find((item) => item.id !== record.id && (same(item.dpmsCode, record.dpmsCode) || same(item.shareCode, record.shareCode)));
  if (duplicate) return toast('DPMS Code atau Share Code sudah digunakan');
  record.id = record.id || crypto.randomUUID();
  await saveThroughBackend(record.id && state.bengkel.some((item) => item.id === record.id) ? 'updateBengkel' : 'createBengkel', record, () => {
    upsert(state.bengkel, record);
  });
  form.reset();
  form.elements.id.value = '';
  render();
  toast('Master bengkel tersimpan');
}

async function handleInventorySubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const record = Object.fromEntries(new FormData(form));
  record.id = record.id || crypto.randomUUID();
  record.stockActual = Number(record.stockActual);
  record.unitConversion = Number(record.unitConversion);
  record.price = Number(record.price);
  record.criticalStock = Number(record.criticalStock);
  const duplicate = state.inventory.find((item) => item.id !== record.id && same(item.sku, record.sku));
  if (duplicate) return toast('Nama SKU sudah digunakan');
  await saveThroughBackend(state.inventory.some((item) => item.id === record.id) ? 'updateInventory' : 'createInventory', record, () => {
    upsert(state.inventory, record);
  });
  form.reset();
  form.elements.id.value = '';
  render();
  toast('Master SKU tersimpan');
}

async function handleOrderSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = Object.fromEntries(new FormData(form));
  payload.quantity = Number(payload.quantity);
  const item = state.inventory.find((row) => row.id === payload.inventoryId);
  const bengkel = state.bengkel.find((row) => row.id === payload.bengkelId);
  if (!item || !bengkel) return toast('Lengkapi bengkel dan SKU');
  if (payload.quantity > item.stockActual) {
    showStockError(item.stockActual);
    return toast('Error Alert: Stok Gudang Tidak Mencukupi');
  }
  const totals = calculateOrderTotals(item, bengkel, payload.quantity);
  const transaction = {
    id: crypto.randomUUID(),
    date: payload.date,
    bengkelId: bengkel.id,
    bengkelName: bengkel.nama,
    inventoryId: item.id,
    sku: item.sku,
    quantity: payload.quantity,
    unitConversion: item.unitConversion,
    literTotal: payload.quantity * item.unitConversion,
    cartonTotal: payload.quantity,
    unitPrice: item.price,
    grossValue: totals.grossValue,
    discountRate: totals.discountRate,
    discountValue: totals.discountValue,
    totalValue: totals.totalValue,
    status: 'Disetujui/Diproses',
    salesName: bengkel.salesName,
    paymentSystem: bengkel.paymentSystem,
  };
  await saveThroughBackend('createOrder', payload, () => {
    item.stockActual -= payload.quantity;
    state.transactions.unshift(transaction);
  });
  form.reset();
  form.date.valueAsDate = new Date();
  document.getElementById('stockAlert').hidden = true;
  render();
  toast('Order sukses, stok gudang sudah dipotong');
}

function handleSettingsSubmit(event) {
  event.preventDefault();
  apiUrl = new FormData(event.currentTarget).get('apiUrl').trim();
  if (!apiUrl) return toast('Isi URL Google Apps Script terlebih dahulu');
  localStorage.setItem(API_KEY, apiUrl);
  syncFromBackend();
}

async function saveThroughBackend(action, record, localMutation) {
  if (!apiUrl) {
    localMutation();
    persist();
    return;
  }
  const result = await postBackend({ action, record, id: record.id });
  if (!result.ok) throw new Error(result.error || 'Gagal menyimpan ke Google Sheets');
  applyRemoteState(result);
  persist();
}

async function syncFromBackend() {
  if (!apiUrl) return toast('Belum ada URL Google Apps Script, aplikasi memakai mode lokal');
  try {
    const result = await jsonpBackend({ action: 'list' });
    if (!result.ok) throw new Error(result.error || 'Gagal membaca Google Sheets');
    applyRemoteState(result);
    persist();
    render();
    toast('Data tersinkron dari Google Sheets');
  } catch (error) {
    toast(`Sinkronisasi gagal: ${error.message}`);
  }
}

async function postBackend(body) {
  try {
    return await jsonpBackend(body);
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

function jsonpBackend(body) {
  return new Promise((resolve, reject) => {
    const callback = `llCallback_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const script = document.createElement('script');
    const separator = apiUrl.includes('?') ? '&' : '?';
    script.src = `${apiUrl}${separator}callback=${callback}&payload=${encodeURIComponent(JSON.stringify(body))}`;
    script.onerror = () => {
      cleanup();
      reject(new Error('Tidak bisa menghubungi Google Apps Script'));
    };
    window[callback] = (payload) => {
      cleanup();
      resolve(payload);
    };
    function cleanup() {
      delete window[callback];
      script.remove();
    }
    document.body.appendChild(script);
  });
}

function applyRemoteState(result) {
  state = {
    bengkel: result.bengkel || [],
    inventory: (result.inventory || []).map(normalizeInventory),
    transactions: (result.transactions || []).map(normalizeTransaction),
  };
}

function render() {
  renderBackendStatus();
  renderFilterOptions();
  renderKpis();
  renderSummary();
  renderBengkel();
  renderInventory();
  renderOrderOptions();
  renderTransactions();
  updateOrderPreview();
}

function renderBackendStatus() {
  document.getElementById('backendStatus').textContent = apiUrl ? 'Google Sheets aktif' : 'Mode lokal';
}

function renderKpis() {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const stockTotal = state.inventory.reduce((sum, row) => sum + Number(row.stockActual), 0);
  const lowStock = state.inventory.filter((row) => Number(row.stockActual) <= Number(row.criticalStock)).length;
  const monthValue = state.transactions.filter((row) => row.date?.slice(0, 7) === currentMonth).reduce((sum, row) => sum + Number(row.totalValue), 0);
  const activeOutlets = new Set(state.transactions.map((row) => row.bengkelId)).size;
  const cards = [
    ['Total Outlet Aktif', number.format(activeOutlets)],
    ['Total Stok Gudang', number.format(stockTotal)],
    ['Value Bulan Ini', rupiah.format(monthValue)],
    ['Alert Stok Kritis', number.format(lowStock)],
  ];
  document.getElementById('kpiGrid').innerHTML = cards.map(([label, value]) => `<article class="kpi-card"><span>${label}</span><strong>${value}</strong></article>`).join('');
}

function renderFilterOptions() {
  fillSelect('filterArea', unique(state.bengkel.map((row) => row.area)), 'Semua Area');
  fillSelect('filterSales', unique(state.bengkel.map((row) => row.salesName)), 'Semua Sales');
}

function renderSummary() {
  const rows = tradingSummary().filter(matchesFilters).filter(matchesSearch);
  document.getElementById('summaryRows').innerHTML = rows.map((row) => `
    <tr>
      <td><strong>${escapeHtml(row.nama)}</strong></td>
      <td>${escapeHtml(row.dpmsCode)}</td>
      <td>${escapeHtml(row.area)}</td>
      <td>${escapeHtml(row.salesName)}</td>
      <td><span class="pill">${row.typeOutlet}</span></td>
      <td>${row.paymentSystem}</td>
      <td><strong>${row.trading}/12</strong></td>
      <td>${number.format(row.liter)} L</td>
      <td>${number.format(row.carton)} Ktn</td>
      <td>${rupiah.format(row.value)}</td>
      <td class="row-actions"><button class="small-button" data-edit-bengkel="${row.id}">Edit</button><button class="small-button delete" data-delete-bengkel="${row.id}">Del</button></td>
    </tr>
  `).join('') || emptyRow(11);
  bindRowActions();
}

function tradingSummary() {
  const year = String(new Date().getFullYear());
  return state.bengkel.map((bengkel) => {
    const trx = state.transactions.filter((row) => row.bengkelId === bengkel.id && String(row.date).startsWith(year) && row.status === 'Disetujui/Diproses');
    const months = new Set(trx.map((row) => String(row.date).slice(0, 7)));
    return {
      ...bengkel,
      trading: Math.min(months.size, 12),
      liter: trx.reduce((sum, row) => sum + Number(row.literTotal), 0),
      carton: trx.reduce((sum, row) => sum + Number(row.cartonTotal || row.quantity), 0),
      value: trx.reduce((sum, row) => sum + Number(row.totalValue), 0),
    };
  });
}

function renderBengkel() {
  document.getElementById('bengkelRows').innerHTML = state.bengkel.filter(matchesSearch).map((row) => `
    <tr><td><strong>${escapeHtml(row.nama)}</strong></td><td>${row.dpmsCode}</td><td>${row.shareCode}</td><td>${row.salesName}</td><td>${row.typeOutlet}</td><td>${row.area}</td><td>${row.paymentSystem}</td><td class="row-actions"><button class="small-button" data-edit-bengkel="${row.id}">Edit</button><button class="small-button delete" data-delete-bengkel="${row.id}">Del</button></td></tr>
  `).join('') || emptyRow(8);
  bindRowActions();
}

function renderInventory() {
  document.getElementById('inventoryRows').innerHTML = state.inventory.filter(matchesSearch).map((row) => {
    const critical = row.stockActual <= row.criticalStock;
    return `<tr><td><strong>${escapeHtml(row.sku)}</strong></td><td>${row.category}</td><td>${number.format(row.stockActual)}</td><td>${number.format(row.unitConversion)}</td><td>${rupiah.format(row.price)}</td><td><span class="pill ${critical ? 'error' : 'success'}">${critical ? 'Kritis' : 'Aman'}</span></td><td class="row-actions"><button class="small-button" data-edit-inventory="${row.id}">Edit</button><button class="small-button delete" data-delete-inventory="${row.id}">Del</button></td></tr>`;
  }).join('') || emptyRow(7);
  bindRowActions();
}

function renderOrderOptions() {
  fillSelect('orderForm [name="bengkelId"]', state.bengkel.map((row) => [row.id, `${row.nama} - ${row.area}`]), 'Pilih Bengkel');
  fillSelect('orderForm [name="inventoryId"]', state.inventory.map((row) => [row.id, `${row.sku} (${row.stockActual} ktn)`]), 'Pilih SKU');
}

function renderTransactions() {
  document.getElementById('transactionRows').innerHTML = state.transactions.filter(matchesSearch).map((row) => `
    <tr><td>${row.date}</td><td>${escapeHtml(row.bengkelName)}</td><td>${escapeHtml(row.sku)}</td><td>${escapeHtml(row.paymentSystem)}</td><td>${number.format(row.quantity)}</td><td>${number.format(row.literTotal)} L</td><td>${rupiah.format(row.grossValue)}</td><td>${formatDiscount(row)}</td><td>${rupiah.format(row.totalValue)}</td><td><span class="pill success">${row.status}</span></td></tr>
  `).join('') || emptyRow(10);
}

function updateOrderPreview() {
  const form = document.getElementById('orderForm');
  const item = state.inventory.find((row) => row.id === form.inventoryId.value);
  const bengkel = state.bengkel.find((row) => row.id === form.bengkelId.value);
  const qty = Number(form.quantity.value || 0);
  const totals = calculateOrderTotals(item, bengkel, qty);
  document.getElementById('selectedStock').textContent = number.format(item?.stockActual || 0);
  document.getElementById('orderPayment').textContent = bengkel ? `${bengkel.paymentSystem} (${formatPercent(totals.discountRate)} disc)` : '-';
  document.getElementById('orderUnitPrice').textContent = rupiah.format(item?.price || 0);
  document.getElementById('orderLiter').textContent = `${number.format((item?.unitConversion || 0) * qty)} L`;
  document.getElementById('orderGross').textContent = rupiah.format(totals.grossValue);
  document.getElementById('orderDiscount').textContent = rupiah.format(totals.discountValue);
  document.getElementById('orderValue').textContent = rupiah.format(totals.totalValue);
  if (item && qty > item.stockActual) showStockError(item.stockActual);
  else document.getElementById('stockAlert').hidden = true;
}

function calculateOrderTotals(item, bengkel, quantity) {
  const grossValue = Number(item?.price || 0) * Number(quantity || 0);
  const discountRate = getPaymentDiscountRate(bengkel?.paymentSystem);
  const discountValue = Math.round(grossValue * discountRate);
  return {
    grossValue,
    discountRate,
    discountValue,
    totalValue: grossValue - discountValue,
  };
}

function getPaymentDiscountRate(paymentSystem) {
  const payment = String(paymentSystem || '').trim().toLowerCase();
  return payment === 'cash' || payment === 'cod' ? 0.02 : 0;
}

function showStockError(stock) {
  document.getElementById('stockAlert').hidden = false;
  document.getElementById('stockAlertText').textContent = `Sisa stok tersedia saat ini hanya ${number.format(stock)} karton. Kurangi kuantitas order untuk melanjutkan.`;
}

function bindRowActions() {
  document.querySelectorAll('[data-edit-bengkel]').forEach((button) => button.onclick = () => editRecord('bengkelForm', state.bengkel.find((row) => row.id === button.dataset.editBengkel), 'bengkel'));
  document.querySelectorAll('[data-edit-inventory]').forEach((button) => button.onclick = () => editRecord('inventoryForm', state.inventory.find((row) => row.id === button.dataset.editInventory), 'inventory'));
  document.querySelectorAll('[data-delete-bengkel]').forEach((button) => button.onclick = () => deleteRecord('bengkel', button.dataset.deleteBengkel));
  document.querySelectorAll('[data-delete-inventory]').forEach((button) => button.onclick = () => deleteRecord('inventory', button.dataset.deleteInventory));
}

function editRecord(formId, record, view) {
  setView(view);
  const form = document.getElementById(formId);
  Object.entries(record).forEach(([key, value]) => {
    if (form.elements[key]) form.elements[key].value = value;
  });
}

async function deleteRecord(type, id) {
  if (!confirm('Apakah Anda yakin ingin menghapus data ini?')) return;
  const action = type === 'bengkel' ? 'deleteBengkel' : 'deleteInventory';
  await saveThroughBackend(action, { id }, () => {
    state[type] = state[type].filter((row) => row.id !== id);
  });
  render();
  toast('Data berhasil dihapus');
}

function exportDashboard() {
  const data = tradingSummary().map((row) => ({
    'Nama Bengkel': row.nama,
    'DPMS Code': row.dpmsCode,
    Area: row.area,
    Sales: row.salesName,
    Tipe: row.typeOutlet,
    Bayar: row.paymentSystem,
    'Trading/Thn': `${row.trading}/12`,
    'Vol Liter': row.liter,
    'Vol Karton': row.carton,
    'Total Value': row.value,
  }));
  if (window.XLSX) {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(workbook, sheet, 'Trading Summary');
    XLSX.writeFile(workbook, `trading-summary-${new Date().toISOString().slice(0, 10)}.xlsx`);
  } else {
    const csv = [Object.keys(data[0] || {}).join(','), ...data.map((row) => Object.values(row).map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','))].join('\n');
    downloadBlob(csv, 'trading-summary.csv', 'text/csv');
  }
}

function fillSelect(selectorOrId, values, firstLabel) {
  const select = selectorOrId.includes(' ') ? document.querySelector(`#${selectorOrId}`) : document.getElementById(selectorOrId);
  const current = select.value;
  const entries = values.map((value) => Array.isArray(value) ? value : [value, value]);
  select.innerHTML = `<option value="">${firstLabel}</option>` + entries.map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`).join('');
  if (entries.some(([value]) => value === current)) select.value = current;
}

function matchesFilters(row) {
  return (!filterArea.value || row.area === filterArea.value)
    && (!filterSales.value || row.salesName === filterSales.value)
    && (!filterType.value || row.typeOutlet === filterType.value)
    && (!filterPayment.value || row.paymentSystem === filterPayment.value);
}

function matchesSearch(row) {
  const query = document.getElementById('globalSearch').value.trim().toLowerCase();
  if (!query) return true;
  return Object.values(row).join(' ').toLowerCase().includes(query);
}

function upsert(list, record) {
  const index = list.findIndex((row) => row.id === record.id);
  if (index >= 0) list[index] = record;
  else list.unshift(record);
}

function unique(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b)));
}

function normalizeInventory(row) {
  return { ...row, stockActual: Number(row.stockActual || 0), unitConversion: Number(row.unitConversion || 0), price: Number(row.price || 0), criticalStock: Number(row.criticalStock || 0) };
}

function normalizeTransaction(row) {
  const quantity = Number(row.quantity || 0);
  const unitPrice = Number(row.unitPrice || 0);
  const grossValue = Number(row.grossValue || quantity * unitPrice);
  const hasDiscountFields = row.discountRate !== '' && row.discountRate != null && row.discountValue !== '' && row.discountValue != null;
  const discountRate = hasDiscountFields ? Number(row.discountRate || 0) : getPaymentDiscountRate(row.paymentSystem);
  const discountValue = hasDiscountFields ? Number(row.discountValue || 0) : Math.round(grossValue * discountRate);
  const totalValue = hasDiscountFields ? Number(row.totalValue || grossValue - discountValue) : grossValue - discountValue;
  return { ...row, quantity, literTotal: Number(row.literTotal || 0), cartonTotal: Number(row.cartonTotal || 0), unitPrice, grossValue, discountRate, discountValue, totalValue };
}

function formatDiscount(row) {
  return `${rupiah.format(row.discountValue)} (${formatPercent(row.discountRate)})`;
}

function formatPercent(value) {
  return `${number.format(Number(value || 0) * 100)}%`;
}

function same(a, b) {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
}

function emptyRow(colspan) {
  return `<tr><td colspan="${colspan}">Tidak ada data.</td></tr>`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function downloadBlob(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function toast(message) {
  const node = document.getElementById('toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('show'), 3200);
}
