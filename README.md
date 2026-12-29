# CekXML — Validator & Konverter Excel ke XML Faktur Pajak Keluaran Coretax

Aplikasi web statis + PWA berbahasa Indonesia untuk memvalidasi file Excel 2-sheet (`Faktur` & `DetailFaktur`) dan mengonversinya menjadi file XML Faktur Pajak Keluaran sesuai struktur umum Coretax (**PER-11/PJ/2025**).

- **100% Client-Side (Zero Upload):** Seluruh proses baca Excel, validasi NPWP/ID TKU, perbaikan karakter, pembuatan template `.xlsx`, dan ekspor `.xml` (UTF-8 tanpa BOM) berjalan lokal di memori browser Anda.
- **Tanpa Backend / Database / Login:** Biaya server Rp0, cocok di-host gratis di Cloudflare Pages.
- **PWA Offline-First:** Dapat digunakan kembali tanpa koneksi internet setelah kunjungan pertama.

## Fitur Utama

1. **Tab 1 — Konversi Excel → XML:** Validasi 2-sheet `Faktur` & `DetailFaktur` dengan pengecekan relasi `Baris`, edit nilai inline langsung di tabel error, tombol cepat **Hitung Ulang PPN Kode 04**, **Hapus Baris Yatim**, dan **Unduh Excel Perbaikan (`.xlsx`)**.
2. **Tab 2 — Validasi File `.xml`:** Cek file `.xml` keluaran ERP/Accurate (upload atau paste) terhadap UTF-8 BOM + pembersih BOM otomatis, sintaks XML, struktur `TaxInvoiceBulk`, NPWP 16 digit, ID TKU 22 digit, format angka titik, dan PPN kode 04.
3. Deteksi anti-potong digit NPWP 16 digit & ID TKU 22 digit (termasuk format ilmiah `E+`) serta penanganan aman angka desimal 3 digit pada `Qty` (`W_QTY_AMBIGUOUS`).
4. Deteksi & pembersihan otomatis karakter kontrol (`< 0x20`), spasi berlebih, NBSP, serta escaping karakter XML (`&`, `<`, `>`, `"`, `'`) memakai `XMLBuilder` dari `fast-xml-parser`.
5. Konversi otomatis *Excel serial date* (mis. `46388` → `2027-01-01`) dan `DD/MM/YYYY` ke ISO `YYYY-MM-DD`.
6. Pemeriksaan konsistensi `DPPNilaiLain` (`11/12 × DPP`) dan `PPN` (`12%`) untuk `KodeTransaksi` `04`.
7. Input opsional NPWP 16 Digit Penjual (`<TIN>`), otomatis terisi dari 16 digit pertama `IDTKUPenjual` jika valid, plus opsi darurat tetap unduh XML untuk uji coba.
8. 8 halaman panduan praktis mengatasi error impor XML Coretax.

## Menjalankan Secara Lokal

Prasyarat: **Node.js >= 22.23.4**

```bash
npm install
npm run dev       # Server pengembangan lokal
npm test          # Jalankan seluruh unit test Vitest
npx astro check   # Cek tipe TypeScript & Astro
npm run build     # Build produksi statis ke folder dist/
npm run preview   # Preview hasil build produksi
```

## Mengaktifkan Banner Sponsor / Partner Opsional

Seluruh link monetisasi terpusat di satu file: `src/config/monetization.ts`.

- Secara default semua flag bernilai `false` dan URL kosong, sehingga kartu rekomendasi **disembunyikan sepenuhnya** (tidak ada link rusak).
- Untuk mengaktifkan: ubah flag menjadi `true` dan isi URL lengkap diawali `https://`, lalu jalankan ulang `npm run build` / push ke GitHub agar Cloudflare Pages membangun ulang otomatis.

```ts
export const ENABLE_MEKARI_BANNER = true;
export const MEKARI_KLIKPAJAK_URL = 'https://contoh-link-afiliasi.id';
export const MEKARI_JURNAL_URL = 'https://contoh-link-jurnal.id';

export const ENABLE_KKP_PARTNER = true;
export const KKP_PARTNER_NAME = 'KKP Nama Partner';
export const KKP_WHATSAPP_URL = 'https://wa.me/6281234567890';
```

## Deploy ke Cloudflare Pages (Gratis)

1. Push repositori ini ke akun GitHub Anda.
2. Buka dashboard Cloudflare → **Workers & Pages** → **Create** → tab **Pages** → **Connect to Git**.
3. Pilih repositori GitHub `cekxml`.
4. Gunakan pengaturan build berikut:
   - **Framework preset:** `Astro`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Environment variable:** `NODE_VERSION` = `22.23.5`
5. Klik **Save and Deploy**. Situs akan langsung aktif di alamat `https://<nama-proyek>.pages.dev`.

> **Catatan Domain:** Jika nama subdomain Cloudflare Pages Anda bukan `cekxml.pages.dev`, perbarui nilai `site` di `astro.config.mjs`, `SITE_URL` di `src/config/site.ts`, dan URL `Sitemap:` di `public/robots.txt`.

## Struktur Proyek

```text
src/
  components/       Komponen UI Astro & React (ValidatorApp, UploadZone, SummaryCards, IssueTable)
  config/           coretaxSchema.ts, monetization.ts, site.ts
  content/          guides.ts (8 artikel panduan error Coretax)
  layouts/          BaseLayout.astro
  lib/              normalize.ts, excelReader.ts, validator.ts, xmlBuilder.ts, templateWorkbook.ts, download.ts
    __tests__/      Unit test Vitest
  pages/            /, /panduan, /panduan/[slug], /privasi, /tentang, /404, /sitemap.xml
  styles/           global.css (Tailwind CSS v4)
public/             manifest.webmanifest, sw.js, _headers, robots.txt, ikon SVG & PNG
```

## Disclaimer

CekXML adalah alat bantu independen dan tidak berafiliasi dengan Direktorat Jenderal Pajak (DJP) maupun Kementerian Keuangan RI. Seluruh proses konversi berjalan 100% lokal di browser Anda. Verifikasi akhir dan pelaporan pajak tetap menjadi tanggung jawab pengguna.
