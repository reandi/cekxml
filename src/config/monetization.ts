/**
 * Konfigurasi monetisasi / partner opsional CekXML.
 *
 * Jika flag bernilai `false` atau URL kosong/bukan `https://`,
 * kartu rekomendasi disembunyikan sepenuhnya (tanpa tautan rusak).
 * Ubah nilai di bawah lalu build ulang untuk mengaktifkan banner sponsor.
 */
export const ENABLE_MEKARI_BANNER = false;
export const MEKARI_KLIKPAJAK_URL = '';
export const MEKARI_JURNAL_URL = '';

export const ENABLE_KKP_PARTNER = false;
export const KKP_PARTNER_NAME = 'Partner Konsultan Pajak';
export const KKP_WHATSAPP_URL = '';

export const MONETIZATION = {
  ENABLE_MEKARI_BANNER,
  MEKARI_KLIKPAJAK_URL,
  MEKARI_JURNAL_URL,
  ENABLE_KKP_PARTNER,
  KKP_PARTNER_NAME,
  KKP_WHATSAPP_URL,
} as const;

export type MonetizationConfig = {
  ENABLE_MEKARI_BANNER: boolean;
  MEKARI_KLIKPAJAK_URL: string;
  MEKARI_JURNAL_URL: string;
  ENABLE_KKP_PARTNER: boolean;
  KKP_PARTNER_NAME: string;
  KKP_WHATSAPP_URL: string;
};

export interface PartnerCard {
  id: 'mekari-klikpajak' | 'mekari-jurnal' | 'kkp-partner';
  title: string;
  description: string;
  ctaLabel: string;
  url: string;
  badge: string;
}

function isValidHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('https://')) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && parsed.hostname.includes('.');
  } catch {
    return false;
  }
}

export function getActivePartners(cfg: MonetizationConfig = MONETIZATION): PartnerCard[] {
  const cards: PartnerCard[] = [];

  if (cfg.ENABLE_MEKARI_BANNER && isValidHttpsUrl(cfg.MEKARI_KLIKPAJAK_URL)) {
    cards.push({
      id: 'mekari-klikpajak',
      title: 'Mekari Klikpajak',
      description: 'Kelola e-Faktur, e-Bupot, dan pelaporan SPT langsung dari satu dashboard pajak perusahaan.',
      ctaLabel: 'Pelajari Klikpajak',
      url: cfg.MEKARI_KLIKPAJAK_URL.trim(),
      badge: 'Rekomendasi Partner',
    });
  }

  if (cfg.ENABLE_MEKARI_BANNER && isValidHttpsUrl(cfg.MEKARI_JURNAL_URL)) {
    cards.push({
      id: 'mekari-jurnal',
      title: 'Mekari Jurnal',
      description: 'Otomatisasi pembukuan, rekonsiliasi faktur, dan laporan keuangan usaha Anda.',
      ctaLabel: 'Pelajari Jurnal',
      url: cfg.MEKARI_JURNAL_URL.trim(),
      badge: 'Rekomendasi Partner',
    });
  }

  if (cfg.ENABLE_KKP_PARTNER && isValidHttpsUrl(cfg.KKP_WHATSAPP_URL)) {
    const partnerName = cfg.KKP_PARTNER_NAME.trim() || 'Partner Konsultan Pajak';
    cards.push({
      id: 'kkp-partner',
      title: partnerName,
      description: 'Butuh pendampingan rekonsiliasi PPN, pembetulan SPT, atau impor faktur dalam jumlah besar?',
      ctaLabel: 'Hubungi via WhatsApp',
      url: cfg.KKP_WHATSAPP_URL.trim(),
      badge: 'Konsultan Partner',
    });
  }

  return cards;
}
