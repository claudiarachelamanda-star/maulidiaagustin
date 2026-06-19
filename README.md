# Aplikasi Task Management Bengkel

Aplikasi web responsif untuk mengelola Master Bengkel, Master Inventory, transaksi sales, sinkronisasi stok, dan rekap Trading Outlet tahunan.

## Cara Pakai Cepat

1. Buka `index.html` di browser.
2. Aplikasi langsung berjalan dengan data contoh dan menyimpan perubahan di browser.
3. Untuk memakai Google Sheets, buat Spreadsheet baru lalu deploy `google-apps-script/Code.gs` sebagai Google Apps Script Web App.
4. Salin URL Web App ke menu `Pengaturan` di aplikasi, lalu klik `Hubungkan`.

## Struktur Google Sheets

Script akan membuat sheet berikut otomatis jika belum ada:

- `Master_Bengkel`
- `Master_Inventory`
- `Transaksi_Sales`

## Deploy Backend Google Apps Script

1. Buka Google Sheets.
2. Pilih `Extensions` > `Apps Script`.
3. Tempel isi file `google-apps-script/Code.gs`.
4. Klik `Deploy` > `New deployment`.
5. Pilih type `Web app`.
6. Set `Execute as` ke akun Anda dan `Who has access` sesuai kebutuhan.
7. Copy Web App URL dan masukkan di halaman `Pengaturan`.

## Fitur Utama

- CRUD Master Bengkel dan SKU.
- Validasi stok saat input order.
- Pemotongan stok otomatis saat order sukses.
- Blokir transaksi jika stok tidak cukup.
- Deduplikasi Trading Outlet per bengkel per bulan, maksimal 12 kali per tahun.
- KPI dashboard, filter Area/Sales/Tipe/Pembayaran, dan export Excel.
