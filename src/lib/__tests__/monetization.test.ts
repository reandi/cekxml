import { describe, expect, it } from 'vitest';
import { getActivePartners, MONETIZATION } from '../../config/monetization';

describe('Konfigurasi monetisasi', () => {
  it('default menyembunyikan seluruh kartu sponsor', () => {
    expect(MONETIZATION.ENABLE_MEKARI_BANNER).toBe(false);
    expect(MONETIZATION.ENABLE_KKP_PARTNER).toBe(false);
    expect(getActivePartners()).toEqual([]);
  });

  it('tidak menampilkan kartu bila flag true tetapi URL kosong atau bukan https', () => {
    const cards = getActivePartners({
      ENABLE_MEKARI_BANNER: true,
      MEKARI_KLIKPAJAK_URL: '',
      MEKARI_JURNAL_URL: 'http://insecure.example.com',
      ENABLE_KKP_PARTNER: true,
      KKP_PARTNER_NAME: 'KKP Contoh',
      KKP_WHATSAPP_URL: '#',
    });
    expect(cards).toEqual([]);
  });

  it('menampilkan kartu bila flag true dan URL https valid', () => {
    const cards = getActivePartners({
      ENABLE_MEKARI_BANNER: true,
      MEKARI_KLIKPAJAK_URL: 'https://klikpajak.example.com/ref',
      MEKARI_JURNAL_URL: '',
      ENABLE_KKP_PARTNER: true,
      KKP_PARTNER_NAME: 'KKP Maju',
      KKP_WHATSAPP_URL: 'https://wa.me/6281234567890',
    });
    expect(cards).toHaveLength(2);
    expect(cards[0].id).toBe('mekari-klikpajak');
    expect(cards[1].title).toBe('KKP Maju');
  });
});
