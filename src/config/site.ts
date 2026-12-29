export const SITE_NAME = 'CekXML';
export const SITE_TAGLINE = 'Validator & Konverter Excel ke XML Coretax';
export const SITE_URL = 'https://cekxml.pages.dev';

export interface NavItem {
  label: string;
  href: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Validator', href: '/' },
  { label: 'Panduan Error', href: '/panduan/' },
  { label: 'Privasi', href: '/privasi/' },
  { label: 'Tentang', href: '/tentang/' },
];

export const DISCLAIMER_TEXT =
  'CekXML adalah alat bantu independen dan tidak berafiliasi dengan Direktorat Jenderal Pajak (DJP) maupun Kementerian Keuangan RI. Seluruh proses konversi berjalan 100% lokal di browser Anda. Verifikasi akhir dan pelaporan pajak tetap menjadi tanggung jawab pengguna.';
