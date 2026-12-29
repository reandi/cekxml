import {
  BARANG_JASA,
  DETAIL_COLUMNS,
  FAKTUR_COLUMNS,
  JENIS_ID_PEMBELI,
  KODE_TRANSAKSI,
  NON_TIN_BUYER_IDTKU,
  NON_TIN_BUYER_TIN,
  SHEET_DETAIL,
  type ColumnDef,
} from '../config/coretaxSchema';
import { getCell, makeTextCell, type Dataset, type RawCell, type RawRow } from './excelReader';
import {
  cleanText,
  detectIllegalChars,
  formatRate,
  formatXmlNumber,
  isIsoDate,
  isScientificNotation,
  onlyDigits,
  padTrxCode,
  parseDateToISO,
  parseNumberLoose,
  round2,
} from './normalize';

export type IssueSeverity = 'error' | 'warning';

export interface Issue {
  id: string;
  code: string;
  severity: IssueSeverity;
  sheet: 'Faktur' | 'DetailFaktur' | 'Umum';
  excelRow: number | null;
  baris: string;
  column: string;
  value: string;
  message: string;
  hint: string;
  fixable: boolean;
  guideSlug?: string;
}

export interface ValidationSummary {
  totalFaktur: number;
  totalDetail: number;
  errorCount: number;
  warningCount: number;
  totalPPN: number;
  totalDPP: number;
}

export interface ValidationResult {
  issues: Issue[];
  summary: ValidationSummary;
  resolvedSellerTin: string | null;
}

export interface ValidateOptions {
  sellerTin?: string;
}

function checkIdField(
  cell: RawCell,
  expectedDigits: 16 | 22,
  pushIssue: (partial: Omit<Issue, 'id'>) => void,
  sheet: 'Faktur',
  excelRow: number,
  baris: string,
  column: string,
  label: string,
): string | null {
  const rawDisplay = (cell.display || cell.text).trim();

  if (cell.kind === 'number') {
    if (isScientificNotation(rawDisplay) || (cell.fmt && /E\+/i.test(cell.fmt))) {
      pushIssue({
        code: 'E_SCI_NOTATION',
        severity: 'error',
        sheet,
        excelRow,
        baris,
        column,
        value: rawDisplay,
        message: `${label} terbaca dalam format notasi ilmiah (${rawDisplay}). Digit belakang sudah hilang/dibulatkan Excel.`,
        hint: 'Ubah format sel ke Text (@) di Excel, lalu ketik ulang seluruh digit secara manual.',
        fixable: false,
        guideSlug: 'nitku-id-tku-cabang-coretax',
      });
      return null;
    }

    pushIssue({
      code: 'E_ID_NUMERIC',
      severity: 'error',
      sheet,
      excelRow,
      baris,
      column,
      value: rawDisplay,
      message: `${label} disimpan sebagai angka (Number). Excel hanya akurat 15 digit sehingga digit ke-16 dst. rawan berubah jadi 0.`,
      hint: 'Ubah format sel ke Text (@) dan pastikan tidak ada digit yang hilang.',
      fixable: false,
      guideSlug: 'nitku-id-tku-cabang-coretax',
    });
    return null;
  }

  if (isScientificNotation(rawDisplay)) {
    pushIssue({
      code: 'E_SCI_NOTATION',
      severity: 'error',
      sheet,
      excelRow,
      baris,
      column,
      value: rawDisplay,
      message: `${label} berisi notasi ilmiah (${rawDisplay}). Digit asli tidak dapat dipulihkan otomatis.`,
      hint: 'Ubah format sel ke Text (@) di Excel lalu ketik ulang seluruh digit.',
      fixable: false,
      guideSlug: 'nitku-id-tku-cabang-coretax',
    });
    return null;
  }

  const trimmed = cell.text.trim();
  if (!/^\d+$/.test(trimmed) || trimmed.length !== expectedDigits) {
    pushIssue({
      code: 'E_ID_LENGTH',
      severity: 'error',
      sheet,
      excelRow,
      baris,
      column,
      value: trimmed,
      message: `${label} harus tepat ${expectedDigits} digit angka (saat ini: ${trimmed.length} karakter).`,
      hint: `Pastikan seluruh ${expectedDigits} digit berupa angka tanpa spasi, titik, atau strip.`,
      fixable: false,
      guideSlug: 'nitku-id-tku-cabang-coretax',
    });
    return null;
  }

  return trimmed;
}

function checkTextQuality(
  value: string,
  pushIssue: (partial: Omit<Issue, 'id'>) => void,
  sheet: 'Faktur' | 'DetailFaktur',
  excelRow: number,
  baris: string,
  column: string,
): void {
  if (!value) return;
  const report = detectIllegalChars(value);

  if (report.controlChars) {
    pushIssue({
      code: 'E_CONTROL_CHAR',
      severity: 'error',
      sheet,
      excelRow,
      baris,
      column,
      value: value.replace(/[\u0000-\u001f\u007f]/g, '□'),
      message: `Ditemukan karakter kontrol tersembunyi (< 0x20) pada ${column} yang dapat membuat XML ditolak.`,
      hint: 'Klik "Perbaiki Otomatis" untuk membersihkan karakter kontrol.',
      fixable: true,
      guideSlug: 'karakter-ilegal-xml-coretax',
    });
  }

  if (report.extraSpaces) {
    pushIssue({
      code: 'W_EXTRA_SPACE',
      severity: 'warning',
      sheet,
      excelRow,
      baris,
      column,
      value,
      message: `Ditemukan spasi berlebih, spasi awal/akhir, atau NBSP pada ${column}.`,
      hint: 'Klik "Perbaiki Otomatis" untuk merapikan spasi.',
      fixable: true,
      guideSlug: 'karakter-ilegal-xml-coretax',
    });
  }

  if (report.xmlSpecial.length > 0) {
    const shown = report.xmlSpecial.join(' ');
    pushIssue({
      code: 'W_XML_SPECIAL',
      severity: 'warning',
      sheet,
      excelRow,
      baris,
      column,
      value,
      message: `Mengandung karakter khusus XML (${shown}); akan di-escape otomatis (contoh: & → &amp;).`,
      hint: 'Aman bila memakai hasil unduhan CekXML karena dibangun oleh XMLBuilder.',
      fixable: false,
      guideSlug: 'karakter-ilegal-xml-coretax',
    });
  }
}

export function resolveSellerTin(ds: Dataset, manualInput?: string): string | null {
  const cleanedManual = onlyDigits(manualInput ?? '');
  if (cleanedManual.length === 16) return cleanedManual;

  for (const row of ds.faktur) {
    const cell = getCell(row, 'IDTKUPenjual');
    if (cell.kind === 'number') continue;
    const trimmed = cell.text.trim();
    if (/^\d{22}$/.test(trimmed)) {
      return trimmed.slice(0, 16);
    }
  }

  return null;
}

export function validateDataset(ds: Dataset, options: ValidateOptions = {}): ValidationResult {
  const issues: Issue[] = [];
  let seq = 1;
  const pushIssue = (partial: Omit<Issue, 'id'>): void => {
    issues.push({ id: `iss-${seq++}`, ...partial });
  };

  for (const sheet of ds.missingSheets) {
    pushIssue({
      code: 'E_MISSING_SHEET',
      severity: 'error',
      sheet: 'Umum',
      excelRow: null,
      baris: '-',
      column: sheet,
      value: ds.sheetNames.join(', ') || '(kosong)',
      message: `Sheet wajib "${sheet}" tidak ditemukan di file Excel.`,
      hint: 'Gunakan template 2-sheet resmi CekXML dengan nama sheet tepat "Faktur" dan "DetailFaktur".',
      fixable: false,
      guideSlug: 'object-reference-not-set-coretax',
    });
  }

  for (const miss of ds.missingColumns) {
    pushIssue({
      code: 'E_MISSING_COLUMN',
      severity: 'error',
      sheet: miss.sheet === SHEET_DETAIL ? 'DetailFaktur' : 'Faktur',
      excelRow: 1,
      baris: '-',
      column: miss.column,
      value: '(tidak ada)',
      message: `Kolom "${miss.column}" tidak ditemukan pada header sheet ${miss.sheet}.`,
      hint: 'Samakan nama kolom baris pertama dengan template CekXML (tanpa spasi berlebih).',
      fixable: false,
      guideSlug: 'object-reference-not-set-coretax',
    });
  }

  const manualDigits = onlyDigits(options.sellerTin ?? '');
  if ((options.sellerTin ?? '').trim() !== '' && manualDigits.length !== 16) {
    pushIssue({
      code: 'E_SELLER_TIN',
      severity: 'error',
      sheet: 'Umum',
      excelRow: null,
      baris: '-',
      column: 'TIN Penjual',
      value: (options.sellerTin ?? '').trim(),
      message: `Input NPWP 16 Digit Penjual (<TIN>) tidak valid (${manualDigits.length} digit).`,
      hint: 'Masukkan tepat 16 digit angka atau kosongkan agar diambil otomatis dari IDTKUPenjual.',
      fixable: false,
      guideSlug: 'nitku-id-tku-cabang-coretax',
    });
  }

  const resolvedSellerTin = resolveSellerTin(ds, options.sellerTin);
  if (!resolvedSellerTin && ds.faktur.length > 0 && manualDigits.length === 0) {
    pushIssue({
      code: 'E_SELLER_TIN',
      severity: 'error',
      sheet: 'Umum',
      excelRow: null,
      baris: '-',
      column: 'TIN Penjual',
      value: '(kosong)',
      message: 'NPWP 16 Digit Penjual (<TIN>) belum tersedia dan tidak dapat diambil dari kolom IDTKUPenjual.',
      hint: 'Isi kolom "NPWP 16 Digit Penjual" di atas atau perbaiki IDTKUPenjual menjadi 22 digit Text.',
      fixable: false,
      guideSlug: 'nitku-id-tku-cabang-coretax',
    });
  }

  const fakturBarisCount = new Map<string, number>();
  const fakturTrxCode = new Map<string, string>();
  const fakturRowsWithDetail = new Set<string>();

  for (const row of ds.faktur) {
    const baris = cleanText(getCell(row, 'Baris').text);
    const excelRow = row.__row;

    if (!baris) {
      pushIssue({
        code: 'E_REQUIRED',
        severity: 'error',
        sheet: 'Faktur',
        excelRow,
        baris: '-',
        column: 'Baris',
        value: '',
        message: 'Kolom Baris wajib diisi sebagai penghubung ke DetailFaktur.',
        hint: 'Isi dengan nomor urut unik (misalnya 1, 2, 3).',
        fixable: false,
        guideSlug: 'object-reference-not-set-coretax',
      });
    } else {
      const prev = fakturBarisCount.get(baris) ?? 0;
      fakturBarisCount.set(baris, prev + 1);
      if (prev >= 1) {
        pushIssue({
          code: 'E_DUPLICATE_BARIS',
          severity: 'error',
          sheet: 'Faktur',
          excelRow,
          baris,
          column: 'Baris',
          value: baris,
          message: `Nomor Baris "${baris}" duplikat di sheet Faktur.`,
          hint: 'Pastikan setiap faktur memiliki nilai Baris yang unik.',
          fixable: false,
          guideSlug: 'object-reference-not-set-coretax',
        });
      }
    }

    // TanggalFaktur
    const dateCell = getCell(row, 'TanggalFaktur');
    const dateRaw = dateCell.kind === 'number' && dateCell.num !== null ? dateCell.num : dateCell.text.trim();
    if (dateCell.kind === 'empty' || dateCell.text.trim() === '') {
      pushIssue({
        code: 'E_REQUIRED',
        severity: 'error',
        sheet: 'Faktur',
        excelRow,
        baris: baris || '-',
        column: 'TanggalFaktur',
        value: '',
        message: 'TanggalFaktur wajib diisi.',
        hint: 'Isi tanggal faktur dengan format YYYY-MM-DD (format Text).',
        fixable: false,
        guideSlug: 'format-tanggal-excel-xml-coretax',
      });
    } else if (dateCell.kind === 'string' && isIsoDate(dateCell.text.trim())) {
      // Valid ISO YYYY-MM-DD
    } else {
      const parsedIso = parseDateToISO(dateRaw);
      if (parsedIso) {
        pushIssue({
          code: 'E_DATE_FORMAT',
          severity: 'error',
          sheet: 'Faktur',
          excelRow,
          baris: baris || '-',
          column: 'TanggalFaktur',
          value: dateCell.display || dateCell.text,
          message: `Format TanggalFaktur belum standar ISO YYYY-MM-DD (terbaca: ${dateCell.display || dateCell.text} → ${parsedIso}).`,
          hint: 'Klik "Perbaiki Otomatis" untuk mengonversi ke YYYY-MM-DD.',
          fixable: true,
          guideSlug: 'format-tanggal-excel-xml-coretax',
        });
      } else {
        pushIssue({
          code: 'E_DATE_INVALID',
          severity: 'error',
          sheet: 'Faktur',
          excelRow,
          baris: baris || '-',
          column: 'TanggalFaktur',
          value: dateCell.display || dateCell.text,
          message: `TanggalFaktur "${dateCell.display || dateCell.text}" tidak dapat dikenali sebagai tanggal valid.`,
          hint: 'Perbaiki tanggal menjadi YYYY-MM-DD (mis. 2027-01-15).',
          fixable: false,
          guideSlug: 'format-tanggal-excel-xml-coretax',
        });
      }
    }

    // JenisFaktur
    const jenisFaktur = cleanText(getCell(row, 'JenisFaktur').text);
    if (!jenisFaktur) {
      pushIssue({
        code: 'E_REQUIRED',
        severity: 'error',
        sheet: 'Faktur',
        excelRow,
        baris: baris || '-',
        column: 'JenisFaktur',
        value: '',
        message: 'JenisFaktur wajib diisi (umumnya "Normal").',
        hint: 'Isi "Normal" atau sesuai panduan jenis faktur Coretax.',
        fixable: false,
        guideSlug: 'object-reference-not-set-coretax',
      });
    }

    // KodeTransaksi
    const trxRaw = getCell(row, 'KodeTransaksi').text.trim();
    const trxPadded = padTrxCode(trxRaw);
    if (!trxRaw) {
      pushIssue({
        code: 'E_REQUIRED',
        severity: 'error',
        sheet: 'Faktur',
        excelRow,
        baris: baris || '-',
        column: 'KodeTransaksi',
        value: '',
        message: 'KodeTransaksi wajib diisi (01 sampai 10).',
        hint: 'Isi dua digit kode transaksi, misalnya 04.',
        fixable: false,
        guideSlug: 'pembulatan-dpp-ppn-coretax',
      });
    } else if (/^\d$/.test(trxRaw) && (KODE_TRANSAKSI as readonly string[]).includes(trxPadded)) {
      pushIssue({
        code: 'W_CODE_PAD',
        severity: 'warning',
        sheet: 'Faktur',
        excelRow,
        baris: baris || '-',
        column: 'KodeTransaksi',
        value: trxRaw,
        message: `KodeTransaksi "${trxRaw}" kehilangan nol di depan (seharusnya "${trxPadded}").`,
        hint: 'Klik "Perbaiki Otomatis" atau ubah format sel ke Text.',
        fixable: true,
        guideSlug: 'object-reference-not-set-coretax',
      });
      if (baris) fakturTrxCode.set(baris, trxPadded);
    } else if (!(KODE_TRANSAKSI as readonly string[]).includes(trxRaw)) {
      pushIssue({
        code: 'E_ENUM_INVALID',
        severity: 'error',
        sheet: 'Faktur',
        excelRow,
        baris: baris || '-',
        column: 'KodeTransaksi',
        value: trxRaw,
        message: `KodeTransaksi "${trxRaw}" di luar daftar valid (${KODE_TRANSAKSI.join(', ')}).`,
        hint: 'Gunakan dua digit kode transaksi 01 sampai 10.',
        fixable: false,
        guideSlug: 'pembulatan-dpp-ppn-coretax',
      });
    } else {
      if (baris) fakturTrxCode.set(baris, trxRaw);
    }

    // IDTKUPenjual (22 digit)
    const sellerIdtkuCell = getCell(row, 'IDTKUPenjual');
    if (sellerIdtkuCell.kind === 'empty' || sellerIdtkuCell.text.trim() === '') {
      pushIssue({
        code: 'E_REQUIRED',
        severity: 'error',
        sheet: 'Faktur',
        excelRow,
        baris: baris || '-',
        column: 'IDTKUPenjual',
        value: '',
        message: 'IDTKUPenjual (22 digit) wajib diisi.',
        hint: 'Isi NPWP 16 digit + 6 digit kode TKU/NITKU (pusat: 000000).',
        fixable: false,
        guideSlug: 'nitku-id-tku-cabang-coretax',
      });
    } else {
      const validSellerIdtku = checkIdField(
        sellerIdtkuCell,
        22,
        pushIssue,
        'Faktur',
        excelRow,
        baris || '-',
        'IDTKUPenjual',
        'IDTKUPenjual',
      );
      if (validSellerIdtku && resolvedSellerTin && validSellerIdtku.slice(0, 16) !== resolvedSellerTin) {
        pushIssue({
          code: 'W_IDTKU_MISMATCH',
          severity: 'warning',
          sheet: 'Faktur',
          excelRow,
          baris: baris || '-',
          column: 'IDTKUPenjual',
          value: validSellerIdtku,
          message: `16 digit pertama IDTKUPenjual tidak sama dengan TIN Penjual (${resolvedSellerTin}).`,
          hint: 'Periksa kembali NPWP penjual atau input manual TIN di atas.',
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      }
    }

    // JenisIDPembeli & aturan NPWP/IDTKU Pembeli
    const buyerDocCell = getCell(row, 'JenisIDPembeli');
    const buyerDoc = cleanText(buyerDocCell.text);
    const isValidDoc = (JENIS_ID_PEMBELI as readonly string[]).includes(buyerDoc);
    if (!buyerDoc) {
      pushIssue({
        code: 'E_REQUIRED',
        severity: 'error',
        sheet: 'Faktur',
        excelRow,
        baris: baris || '-',
        column: 'JenisIDPembeli',
        value: '',
        message: 'JenisIDPembeli wajib diisi.',
        hint: `Pilih salah satu: ${JENIS_ID_PEMBELI.join(', ')}.`,
        fixable: false,
        guideSlug: 'nitku-id-tku-cabang-coretax',
      });
    } else if (!isValidDoc) {
      pushIssue({
        code: 'E_ENUM_INVALID',
        severity: 'error',
        sheet: 'Faktur',
        excelRow,
        baris: baris || '-',
        column: 'JenisIDPembeli',
        value: buyerDoc,
        message: `JenisIDPembeli "${buyerDoc}" tidak dikenali.`,
        hint: `Gunakan salah satu: ${JENIS_ID_PEMBELI.join(', ')}.`,
        fixable: false,
        guideSlug: 'nitku-id-tku-cabang-coretax',
      });
    }

    const buyerTinCell = getCell(row, 'NPWPPembeli');
    const buyerIdtkuCell = getCell(row, 'IDTKUPembeli');
    const buyerDocNumCell = getCell(row, 'NomorDokumenPembeli');

    if (buyerDoc === 'TIN' || !buyerDoc) {
      let validBuyerTin: string | null = null;
      if (buyerTinCell.kind === 'empty' || buyerTinCell.text.trim() === '') {
        pushIssue({
          code: 'E_REQUIRED',
          severity: 'error',
          sheet: 'Faktur',
          excelRow,
          baris: baris || '-',
          column: 'NPWPPembeli',
          value: '',
          message: 'NPWPPembeli (16 digit) wajib diisi untuk pembeli TIN.',
          hint: 'Isi 16 digit NPWP pembeli dengan format sel Text (@).',
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      } else {
        validBuyerTin = checkIdField(
          buyerTinCell,
          16,
          pushIssue,
          'Faktur',
          excelRow,
          baris || '-',
          'NPWPPembeli',
          'NPWPPembeli',
        );
      }

      if (buyerIdtkuCell.kind === 'empty' || buyerIdtkuCell.text.trim() === '') {
        pushIssue({
          code: 'E_REQUIRED',
          severity: 'error',
          sheet: 'Faktur',
          excelRow,
          baris: baris || '-',
          column: 'IDTKUPembeli',
          value: '',
          message: 'IDTKUPembeli (22 digit) wajib diisi untuk pembeli TIN.',
          hint: 'Isi NPWP 16 digit + 6 digit kode TKU/NITKU pembeli (pusat: 000000).',
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      } else {
        const validBuyerIdtku = checkIdField(
          buyerIdtkuCell,
          22,
          pushIssue,
          'Faktur',
          excelRow,
          baris || '-',
          'IDTKUPembeli',
          'IDTKUPembeli',
        );
        if (validBuyerTin && validBuyerIdtku && validBuyerIdtku.slice(0, 16) !== validBuyerTin) {
          pushIssue({
            code: 'W_IDTKU_MISMATCH',
            severity: 'warning',
            sheet: 'Faktur',
            excelRow,
            baris: baris || '-',
            column: 'IDTKUPembeli',
            value: validBuyerIdtku,
            message: '16 digit pertama IDTKUPembeli tidak cocok dengan NPWPPembeli.',
            hint: 'Pastikan prefix 16 digit IDTKUPembeli sama dengan NPWPPembeli.',
            fixable: false,
            guideSlug: 'nitku-id-tku-cabang-coretax',
          });
        }
      }
    } else if (isValidDoc) {
      // Non-TIN: National ID, Passport, Other
      if (buyerDocNumCell.kind === 'empty' || buyerDocNumCell.text.trim() === '' || buyerDocNumCell.text.trim() === '-') {
        pushIssue({
          code: 'E_REQUIRED',
          severity: 'error',
          sheet: 'Faktur',
          excelRow,
          baris: baris || '-',
          column: 'NomorDokumenPembeli',
          value: buyerDocNumCell.text,
          message: `NomorDokumenPembeli wajib diisi untuk JenisIDPembeli "${buyerDoc}".`,
          hint: 'Isi NIK, nomor paspor, atau nomor identitas resmi lainnya sebagai Text.',
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      }
      const bTinTrim = buyerTinCell.text.trim();
      if (bTinTrim !== '' && bTinTrim !== NON_TIN_BUYER_TIN) {
        pushIssue({
          code: 'W_NON_TIN_ID',
          severity: 'warning',
          sheet: 'Faktur',
          excelRow,
          baris: baris || '-',
          column: 'NPWPPembeli',
          value: bTinTrim,
          message: `Untuk pembeli non-TIN (${buyerDoc}), NPWPPembeli umumnya diisi ${NON_TIN_BUYER_TIN}.`,
          hint: 'Cek referensi terbaru Coretax untuk pengisian pembeli non-TIN.',
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      }
      const bIdtkuTrim = buyerIdtkuCell.text.trim();
      if (bIdtkuTrim !== '' && bIdtkuTrim !== NON_TIN_BUYER_IDTKU) {
        pushIssue({
          code: 'W_NON_TIN_ID',
          severity: 'warning',
          sheet: 'Faktur',
          excelRow,
          baris: baris || '-',
          column: 'IDTKUPembeli',
          value: bIdtkuTrim,
          message: `Untuk pembeli non-TIN (${buyerDoc}), IDTKUPembeli umumnya diisi ${NON_TIN_BUYER_IDTKU}.`,
          hint: 'Cek referensi terbaru Coretax untuk kode TKU pembeli non-TIN.',
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      }
    }

    // Negara, Nama, Alamat wajib
    for (const reqKey of ['NegaraPembeli', 'NamaPembeli', 'AlamatPembeli'] as const) {
      const val = getCell(row, reqKey).text;
      if (!val.trim()) {
        pushIssue({
          code: 'E_REQUIRED',
          severity: 'error',
          sheet: 'Faktur',
          excelRow,
          baris: baris || '-',
          column: reqKey,
          value: '',
          message: `Kolom ${reqKey} wajib diisi.`,
          hint: `Lengkapi ${reqKey} pada baris ${excelRow}.`,
          fixable: false,
          guideSlug: 'object-reference-not-set-coretax',
        });
      }
    }

    // Email format (opsional)
    const email = getCell(row, 'EmailPembeli').text.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      pushIssue({
        code: 'W_EMAIL_FORMAT',
        severity: 'warning',
        sheet: 'Faktur',
        excelRow,
        baris: baris || '-',
        column: 'EmailPembeli',
        value: email,
        message: `Format EmailPembeli "${email}" tampak tidak valid.`,
        hint: 'Periksa penulisan email atau kosongkan bila tidak tersedia.',
        fixable: false,
      });
    }

    // Cek karakter ilegal & spasi pada kolom teks Faktur
    for (const col of FAKTUR_COLUMNS) {
      if (col.type === 'text') {
        const val = getCell(row, col.key).text;
        checkTextQuality(val, pushIssue, 'Faktur', excelRow, baris || '-', col.key);
      }
    }
  }

  let totalPPN = 0;
  let totalDPP = 0;

  for (const row of ds.detail) {
    const baris = cleanText(getCell(row, 'Baris').text);
    const excelRow = row.__row;

    if (!baris || !fakturBarisCount.has(baris)) {
      pushIssue({
        code: 'E_ORPHAN_DETAIL',
        severity: 'error',
        sheet: 'DetailFaktur',
        excelRow,
        baris: baris || '-',
        column: 'Baris',
        value: baris,
        message: `DetailFaktur Baris "${baris || '(kosong)'}" tidak memiliki faktur induk di sheet Faktur.`,
        hint: 'Samakan nilai Baris dengan sheet Faktur atau hapus baris detail yang tidak terpakai.',
        fixable: false,
        guideSlug: 'object-reference-not-set-coretax',
      });
    } else {
      fakturRowsWithDetail.add(baris);
    }

    const opt = cleanText(getCell(row, 'BarangJasa').text).toUpperCase();
    if (!opt) {
      pushIssue({
        code: 'E_REQUIRED',
        severity: 'error',
        sheet: 'DetailFaktur',
        excelRow,
        baris: baris || '-',
        column: 'BarangJasa',
        value: '',
        message: 'Kolom BarangJasa wajib diisi (A untuk Barang, B untuk Jasa).',
        hint: 'Isi huruf A atau B.',
        fixable: false,
        guideSlug: 'object-reference-not-set-coretax',
      });
    } else if (!(BARANG_JASA as readonly string[]).includes(opt)) {
      pushIssue({
        code: 'E_ENUM_INVALID',
        severity: 'error',
        sheet: 'DetailFaktur',
        excelRow,
        baris: baris || '-',
        column: 'BarangJasa',
        value: opt,
        message: `Nilai BarangJasa "${opt}" harus A (Barang) atau B (Jasa).`,
        hint: 'Ubah menjadi A atau B.',
        fixable: false,
        guideSlug: 'object-reference-not-set-coretax',
      });
    }

    for (const reqKey of ['KodeBarangJasa', 'NamaBarangJasa', 'SatuanUkur'] as const) {
      if (!getCell(row, reqKey).text.trim()) {
        pushIssue({
          code: 'E_REQUIRED',
          severity: 'error',
          sheet: 'DetailFaktur',
          excelRow,
          baris: baris || '-',
          column: reqKey,
          value: '',
          message: `Kolom ${reqKey} wajib diisi.`,
          hint: `Lengkapi ${reqKey} pada baris ${excelRow}.`,
          fixable: false,
          guideSlug: 'object-reference-not-set-coretax',
        });
      }
    }

    for (const col of DETAIL_COLUMNS) {
      if (col.type === 'text') {
        checkTextQuality(getCell(row, col.key).text, pushIssue, 'DetailFaktur', excelRow, baris || '-', col.key);
      }
    }

    // Validasi kolom angka & rate
    const numericMap: Record<string, number | null> = {};
    for (const col of DETAIL_COLUMNS) {
      if (col.type !== 'number' && col.type !== 'rate') continue;
      const cell = getCell(row, col.key);
      if (cell.kind === 'empty' || cell.text.trim() === '') {
        numericMap[col.key] = null;
        if (col.required) {
          pushIssue({
            code: 'E_REQUIRED',
            severity: 'error',
            sheet: 'DetailFaktur',
            excelRow,
            baris: baris || '-',
            column: col.key,
            value: '',
            message: `Kolom angka ${col.key} wajib diisi (isi 0 bila tidak ada).`,
            hint: 'Isi angka tanpa pemisah ribuan, gunakan titik (.) untuk desimal.',
            fixable: false,
            guideSlug: 'pembulatan-dpp-ppn-coretax',
          });
        }
        continue;
      }

      if (cell.kind === 'number' && cell.num !== null) {
        numericMap[col.key] = cell.num;
      } else {
        const isQty = col.key === 'JumlahBarangJasa';
        const parsed = parseNumberLoose(cell.text, { preferDecimalDot: isQty });
        if (parsed.value === null) {
          numericMap[col.key] = null;
          pushIssue({
            code: 'E_NUMBER_INVALID',
            severity: 'error',
            sheet: 'DetailFaktur',
            excelRow,
            baris: baris || '-',
            column: col.key,
            value: cell.text,
            message: `Nilai "${cell.text}" pada ${col.key} bukan angka valid.`,
            hint: 'Hapus huruf atau simbol selain angka dan pemisah desimal.',
            fixable: false,
            guideSlug: 'pembulatan-dpp-ppn-coretax',
          });
        } else {
          numericMap[col.key] = parsed.value;
          if (isQty && parsed.ambiguousDecimalDot) {
            const trimmedVal = cell.text.trim();
            const withoutDot = trimmedVal.replace(/\./g, '');
            const spokenHint = withoutDot === '1500' ? 'seribu lima ratus' : withoutDot;
            pushIssue({
              code: 'W_QTY_AMBIGUOUS',
              severity: 'warning',
              sheet: 'DetailFaktur',
              excelRow,
              baris: baris || '-',
              column: col.key,
              value: trimmedVal,
              message: `Format Qty '${trimmedVal}' terbaca sebagai desimal (${parsed.value}). Jika maksud Anda ${spokenHint}, tulis tanpa titik (${withoutDot}).`,
              hint: `Biarkan bila memang desimal (${parsed.value}), atau klik Edit lalu tulis ${withoutDot} tanpa titik jika maksudnya ribuan.`,
              fixable: false,
              guideSlug: 'pembulatan-dpp-ppn-coretax',
            });
          } else if (parsed.hadSeparators) {
            pushIssue({
              code: 'W_NUMBER_TEXT',
              severity: 'warning',
              sheet: 'DetailFaktur',
              excelRow,
              baris: baris || '-',
              column: col.key,
              value: cell.text,
              message: `Angka ${col.key} disimpan sebagai teks berpemisah ("${cell.text}").`,
              hint: 'Klik "Perbaiki Otomatis" untuk menormalkan ke format angka titik.',
              fixable: true,
              guideSlug: 'pembulatan-dpp-ppn-coretax',
            });
          }
        }
      }
    }

    const price = numericMap['HargaSatuan'];
    const qty = numericMap['JumlahBarangJasa'];
    const disc = numericMap['TotalDiskon'];
    const dpp = numericMap['DPP'];
    const dppLain = numericMap['DPPNilaiLain'];
    const vatRate = numericMap['TarifPPN'];
    const vat = numericMap['PPN'];

    if (dpp !== null) totalDPP += dpp;
    if (vat !== null) totalPPN += vat;

    if (price !== null && qty !== null && disc !== null && dpp !== null) {
      const expectedDpp = round2(price * qty - disc);
      if (Math.abs(dpp - expectedDpp) > 1) {
        pushIssue({
          code: 'W_DPP_CALC',
          severity: 'warning',
          sheet: 'DetailFaktur',
          excelRow,
          baris: baris || '-',
          column: 'DPP',
          value: formatXmlNumber(dpp),
          message: `DPP (${formatXmlNumber(dpp)}) berbeda dari Harga × Jumlah − Diskon (${formatXmlNumber(expectedDpp)}).`,
          hint: 'Periksa kembali rumus diskon atau pembulatan harga satuan.',
          fixable: false,
          guideSlug: 'pembulatan-dpp-ppn-coretax',
        });
      }
    }

    const trxCode = fakturTrxCode.get(baris) ?? '';
    if (trxCode === '04' && dpp !== null) {
      const expectedOther = round2((dpp * 11) / 12);
      if (dppLain !== null && Math.abs(dppLain - expectedOther) > 1) {
        pushIssue({
          code: 'E_DPP_LAIN_04',
          severity: 'error',
          sheet: 'DetailFaktur',
          excelRow,
          baris: baris || '-',
          column: 'DPPNilaiLain',
          value: formatXmlNumber(dppLain),
          message: `Kode transaksi 04: DPPNilaiLain (${formatXmlNumber(dppLain)}) tidak sesuai 11/12 × DPP (${formatXmlNumber(expectedOther)}).`,
          hint: 'Gunakan rumus ROUND(DPP * 11 / 12, 2) sesuai skema DPP Nilai Lain.',
          fixable: false,
          guideSlug: 'pembulatan-dpp-ppn-coretax',
        });
      }

      if (vatRate !== null && Math.abs(vatRate - 12) > 0.01) {
        pushIssue({
          code: 'E_VAT_04',
          severity: 'error',
          sheet: 'DetailFaktur',
          excelRow,
          baris: baris || '-',
          column: 'TarifPPN',
          value: formatRate(vatRate),
          message: `Kode transaksi 04: TarifPPN harus 12 (saat ini: ${formatRate(vatRate)}).`,
          hint: 'Untuk skema DPP Nilai Lain kode 04, isi TarifPPN = 12.',
          fixable: false,
          guideSlug: 'pembulatan-dpp-ppn-coretax',
        });
      }

      if (dppLain !== null && vat !== null) {
        const expectedVat = round2((dppLain * 12) / 100);
        if (Math.abs(vat - expectedVat) > 1) {
          pushIssue({
            code: 'E_VAT_04',
            severity: 'error',
            sheet: 'DetailFaktur',
            excelRow,
            baris: baris || '-',
            column: 'PPN',
            value: formatXmlNumber(vat),
            message: `Kode transaksi 04: PPN (${formatXmlNumber(vat)}) tidak sesuai 12% × DPPNilaiLain (${formatXmlNumber(expectedVat)}).`,
            hint: 'Gunakan rumus ROUND(DPPNilaiLain * 12 / 100, 2).',
            fixable: false,
            guideSlug: 'pembulatan-dpp-ppn-coretax',
          });
        }
      }
    } else if (vatRate !== null && vat !== null && dpp !== null) {
      const base = dppLain !== null && dppLain > 0 ? dppLain : dpp;
      const expectedVat = round2((base * vatRate) / 100);
      if (Math.abs(vat - expectedVat) > 1) {
        pushIssue({
          code: 'W_VAT_CALC',
          severity: 'warning',
          sheet: 'DetailFaktur',
          excelRow,
          baris: baris || '-',
          column: 'PPN',
          value: formatXmlNumber(vat),
          message: `PPN (${formatXmlNumber(vat)}) berbeda dari ${formatRate(vatRate)}% × dasar pajak (${formatXmlNumber(expectedVat)}).`,
          hint: 'Pastikan pembulatan PPN per baris sudah konsisten.',
          fixable: false,
          guideSlug: 'pembulatan-dpp-ppn-coretax',
        });
      }
    }
  }

  for (const row of ds.faktur) {
    const baris = cleanText(getCell(row, 'Baris').text);
    if (baris && !fakturRowsWithDetail.has(baris)) {
      pushIssue({
        code: 'E_NO_DETAIL',
        severity: 'error',
        sheet: 'Faktur',
        excelRow: row.__row,
        baris,
        column: 'Baris',
        value: baris,
        message: `Faktur Baris "${baris}" tidak memiliki satu pun item barang/jasa di sheet DetailFaktur.`,
        hint: 'Tambahkan minimal 1 baris detail dengan nomor Baris yang sama di DetailFaktur.',
        fixable: false,
        guideSlug: 'object-reference-not-set-coretax',
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return {
    issues,
    summary: {
      totalFaktur: ds.faktur.length,
      totalDetail: ds.detail.length,
      errorCount,
      warningCount,
      totalPPN: round2(totalPPN),
      totalDPP: round2(totalDPP),
    },
    resolvedSellerTin,
  };
}

export interface AutoFixResult {
  dataset: Dataset;
  changes: number;
}

function fixRow(row: RawRow, columns: readonly ColumnDef[]): { row: RawRow; changes: number } {
  let changes = 0;
  const newCells: Record<string, RawCell> = { ...row.cells };

  for (const col of columns) {
    const cell = row.cells[col.key];
    if (!cell || cell.kind === 'empty') continue;

    if (col.type === 'text') {
      const cleaned = cleanText(cell.text);
      if (cleaned !== cell.text) {
        newCells[col.key] = makeTextCell(cleaned);
        changes++;
      }
    } else if (col.type === 'date') {
      const raw = cell.kind === 'number' && cell.num !== null ? cell.num : cell.text.trim();
      const iso = parseDateToISO(raw);
      if (iso && (cell.kind !== 'string' || cell.text.trim() !== iso)) {
        newCells[col.key] = makeTextCell(iso);
        changes++;
      }
    } else if (col.type === 'number' || col.type === 'rate') {
      if (cell.kind !== 'number') {
        const parsed = parseNumberLoose(cell.text, {
          preferDecimalDot: col.key === 'JumlahBarangJasa',
        });
        if (parsed.value !== null && parsed.hadSeparators) {
          const formatted = col.type === 'rate' ? formatRate(parsed.value) : formatXmlNumber(parsed.value);
          newCells[col.key] = {
            text: formatted,
            num: parsed.value,
            kind: 'number',
            display: formatted,
          };
          changes++;
        }
      }
    } else if (col.key === 'KodeTransaksi') {
      const trimmed = cell.text.trim();
      const padded = padTrxCode(trimmed);
      if (padded !== trimmed && (KODE_TRANSAKSI as readonly string[]).includes(padded)) {
        newCells[col.key] = makeTextCell(padded);
        changes++;
      }
    }
    // Kolom ID (id16/id22) tidak disentuh agar error E+ tetap terlihat jelas
  }

  return { row: { __row: row.__row, cells: newCells }, changes };
}

export function autoFixDataset(ds: Dataset): AutoFixResult {
  let totalChanges = 0;

  const newFaktur = ds.faktur.map((r) => {
    const res = fixRow(r, FAKTUR_COLUMNS);
    totalChanges += res.changes;
    return res.row;
  });

  const newDetail = ds.detail.map((r) => {
    const res = fixRow(r, DETAIL_COLUMNS);
    totalChanges += res.changes;
    return res.row;
  });

  return {
    dataset: {
      ...ds,
      faktur: newFaktur,
      detail: newDetail,
    },
    changes: totalChanges,
  };
}

export function updateDatasetCell(
  ds: Dataset,
  sheet: 'Faktur' | 'DetailFaktur',
  excelRow: number,
  column: string,
  nextValue: string,
): Dataset {
  const validCols = sheet === 'Faktur' ? FAKTUR_COLUMNS : DETAIL_COLUMNS;
  if (!validCols.some((c) => c.key === column)) {
    return ds;
  }

  const updateRows = (rows: RawRow[]): RawRow[] =>
    rows.map((row) => {
      if (row.__row !== excelRow) return row;
      return {
        ...row,
        cells: {
          ...row.cells,
          // Wajib disimpan sebagai tipe string agar NPWP 16 digit & ID TKU 22 digit tetap utuh 100%
          [column]: makeTextCell(nextValue),
        },
      };
    });

  if (sheet === 'Faktur') {
    return { ...ds, faktur: updateRows(ds.faktur) };
  }
  return { ...ds, detail: updateRows(ds.detail) };
}

export interface RecalculateVatResult {
  dataset: Dataset;
  updatedRows: number;
}

export function recalculateVatCode04(ds: Dataset): RecalculateVatResult {
  const fakturTrxCode = new Map<string, string>();
  for (const row of ds.faktur) {
    const baris = cleanText(getCell(row, 'Baris').text);
    const trx = padTrxCode(getCell(row, 'KodeTransaksi').text.trim());
    if (baris) fakturTrxCode.set(baris, trx);
  }

  let updatedRows = 0;

  const newDetail = ds.detail.map((row) => {
    const baris = cleanText(getCell(row, 'Baris').text);
    if (fakturTrxCode.get(baris) !== '04') return row;

    const dppCell = getCell(row, 'DPP');
    const dppVal =
      dppCell.kind === 'number' && dppCell.num !== null
        ? dppCell.num
        : parseNumberLoose(dppCell.text).value;
    if (dppVal === null) return row;

    const expectedOther = round2((dppVal * 11) / 12);
    const expectedVat = round2((expectedOther * 12) / 100);

    const curOtherCell = getCell(row, 'DPPNilaiLain');
    const curRateCell = getCell(row, 'TarifPPN');
    const curVatCell = getCell(row, 'PPN');

    const curOther =
      curOtherCell.kind === 'number' && curOtherCell.num !== null
        ? curOtherCell.num
        : parseNumberLoose(curOtherCell.text).value;
    const curRate =
      curRateCell.kind === 'number' && curRateCell.num !== null
        ? curRateCell.num
        : parseNumberLoose(curRateCell.text).value;
    const curVat =
      curVatCell.kind === 'number' && curVatCell.num !== null
        ? curVatCell.num
        : parseNumberLoose(curVatCell.text).value;

    const needsOther = curOther === null || Math.abs(curOther - expectedOther) > 1;
    const needsRate = curRate === null || Math.abs(curRate - 12) > 0.01;
    const needsVat = curVat === null || Math.abs(curVat - expectedVat) > 1;

    if (!needsOther && !needsRate && !needsVat) return row;

    updatedRows++;
    const otherStr = formatXmlNumber(expectedOther);
    const vatStr = formatXmlNumber(expectedVat);

    return {
      ...row,
      cells: {
        ...row.cells,
        DPPNilaiLain: { text: otherStr, num: expectedOther, kind: 'number' as const, display: otherStr },
        TarifPPN: { text: '12', num: 12, kind: 'number' as const, display: '12' },
        PPN: { text: vatStr, num: expectedVat, kind: 'number' as const, display: vatStr },
      },
    };
  });

  return {
    dataset: { ...ds, detail: newDetail },
    updatedRows,
  };
}

export interface RemoveOrphansResult {
  dataset: Dataset;
  removedCount: number;
}

export function removeOrphanDetails(ds: Dataset): RemoveOrphansResult {
  const validBaris = new Set<string>();
  for (const row of ds.faktur) {
    const baris = cleanText(getCell(row, 'Baris').text);
    if (baris) validBaris.add(baris);
  }

  const kept = ds.detail.filter((row) => {
    const baris = cleanText(getCell(row, 'Baris').text);
    return baris !== '' && validBaris.has(baris);
  });

  return {
    dataset: { ...ds, detail: kept },
    removedCount: ds.detail.length - kept.length,
  };
}

export {
  excelSerialToISO,
  parseDateToISO,
  formatXmlNumber,
  formatRate,
  parseNumberLoose,
  cleanText,
  detectIllegalChars,
  isScientificNotation,
} from './normalize';
export { buildCoretaxXml } from './xmlBuilder';
