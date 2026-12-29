import { XMLParser, XMLValidator } from 'fast-xml-parser';
import {
  BARANG_JASA,
  JENIS_ID_PEMBELI,
  KODE_TRANSAKSI,
  NON_TIN_BUYER_IDTKU,
  NON_TIN_BUYER_TIN,
} from '../config/coretaxSchema';
import {
  detectIllegalChars,
  formatRate,
  formatXmlNumber,
  isIsoDate,
  parseDateToISO,
  round2,
} from './normalize';
import type { Issue, ValidationSummary } from './validator';

export interface XmlValidationResult {
  issues: Issue[];
  summary: ValidationSummary;
  hasBom: boolean;
  syntaxValid: boolean;
  sellerTin: string | null;
}

export function hasUtf8Bom(raw: string): boolean {
  return raw.startsWith('\uFEFF');
}

export function stripUtf8Bom(raw: string): string {
  return raw.replace(/^\uFEFF+/, '');
}

function asString(val: unknown): string {
  if (val === undefined || val === null) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return '';
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

const STRICT_MONEY_RE = /^-?\d+(?:\.\d{1,2})?$/;
const STRICT_QTY_RE = /^-?\d+(?:\.\d+)?$/;
const STRICT_RATE_RE = /^\d+(?:\.\d{1,2})?$/;

export function validateCoretaxXml(rawXml: string): XmlValidationResult {
  const issues: Issue[] = [];
  let seq = 1;
  const pushIssue = (partial: Omit<Issue, 'id'>): void => {
    issues.push({ id: `xiss-${seq++}`, ...partial });
  };

  const bom = hasUtf8Bom(rawXml);
  if (bom) {
    pushIssue({
      code: 'E_XML_BOM',
      severity: 'error',
      sheet: 'Umum',
      excelRow: 1,
      baris: '-',
      column: 'UTF-8 BOM',
      value: 'EF BB BF (\\uFEFF)',
      message:
        'File XML diawali UTF-8 BOM (Byte Order Mark) yang dapat menyebabkan error "Data at the root level is invalid" saat impor ke Coretax.',
      hint: 'Klik tombol "Bersihkan BOM & Unduh Ulang .xml" di atas untuk menghapus BOM secara otomatis.',
      fixable: true,
      guideSlug: 'karakter-ilegal-xml-coretax',
    });
  }

  const content = stripUtf8Bom(rawXml);
  if (!content.trim()) {
    pushIssue({
      code: 'E_XML_EMPTY',
      severity: 'error',
      sheet: 'Umum',
      excelRow: 1,
      baris: '-',
      column: 'XML',
      value: '(kosong)',
      message: 'Isi file/teks XML kosong.',
      hint: 'Unggah file .xml atau tempel teks XML Faktur Pajak Keluaran terlebih dahulu.',
      fixable: false,
      guideSlug: 'object-reference-not-set-coretax',
    });
    return {
      issues,
      summary: {
        totalFaktur: 0,
        totalDetail: 0,
        errorCount: issues.filter((i) => i.severity === 'error').length,
        warningCount: issues.filter((i) => i.severity === 'warning').length,
        totalPPN: 0,
        totalDPP: 0,
      },
      hasBom: bom,
      syntaxValid: false,
      sellerTin: null,
    };
  }

  const syntaxCheck = XMLValidator.validate(content, {
    allowBooleanAttributes: true,
  });

  if (syntaxCheck !== true) {
    const err = syntaxCheck.err;
    const lineNum = typeof err?.line === 'number' ? err.line : null;
    const colNum = typeof err?.col === 'number' ? err.col : null;
    const rawMsg = err?.msg || 'Sintaks XML tidak valid.';
    const locStr = lineNum !== null ? `Baris ${lineNum}${colNum !== null ? `, Kolom ${colNum}` : ''}` : 'Dokumen XML';

    pushIssue({
      code: 'E_XML_SYNTAX',
      severity: 'error',
      sheet: 'Umum',
      excelRow: lineNum,
      baris: '-',
      column: 'Sintaks XML',
      value: err?.code || 'InvalidXML',
      message: `Kesalahan sintaks XML pada ${locStr}: ${rawMsg}`,
      hint: 'Periksa tag yang tidak tertutup atau karakter khusus (&, <, >) yang belum di-escape menjadi &amp;, &lt;, &gt;.',
      fixable: false,
      guideSlug: 'karakter-ilegal-xml-coretax',
    });

    return {
      issues,
      summary: {
        totalFaktur: 0,
        totalDetail: 0,
        errorCount: issues.filter((i) => i.severity === 'error').length,
        warningCount: issues.filter((i) => i.severity === 'warning').length,
        totalPPN: 0,
        totalDPP: 0,
      },
      hasBom: bom,
      syntaxValid: false,
      sellerTin: null,
    };
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false,
    trimValues: false,
    isArray: (tagName) => tagName === 'TaxInvoice' || tagName === 'GoodService',
  });

  const parsed = parser.parse(content) as Record<string, unknown>;
  const bulk = parsed?.TaxInvoiceBulk;

  if (!isRecord(bulk)) {
    pushIssue({
      code: 'E_XML_ROOT',
      severity: 'error',
      sheet: 'Umum',
      excelRow: 1,
      baris: '-',
      column: 'TaxInvoiceBulk',
      value: Object.keys(parsed ?? {}).filter((k) => k !== '?xml').join(', ') || '(tidak ada)',
      message: 'Elemen root wajib <TaxInvoiceBulk> tidak ditemukan.',
      hint: 'Pastikan file XML merupakan format Faktur Pajak Keluaran Coretax (PER-11/PJ/2025) dengan root <TaxInvoiceBulk>.',
      fixable: false,
      guideSlug: 'object-reference-not-set-coretax',
    });
    return {
      issues,
      summary: {
        totalFaktur: 0,
        totalDetail: 0,
        errorCount: issues.filter((i) => i.severity === 'error').length,
        warningCount: issues.filter((i) => i.severity === 'warning').length,
        totalPPN: 0,
        totalDPP: 0,
      },
      hasBom: bom,
      syntaxValid: true,
      sellerTin: null,
    };
  }

  const tinRaw = asString(bulk.TIN).trim();
  let sellerTin: string | null = null;
  if (!tinRaw) {
    pushIssue({
      code: 'E_XML_TIN',
      severity: 'error',
      sheet: 'Umum',
      excelRow: null,
      baris: '-',
      column: 'TIN',
      value: '(kosong)',
      message: 'Tag wajib <TIN> (NPWP 16 digit penjual) kosong atau tidak ditemukan di dalam <TaxInvoiceBulk>.',
      hint: 'Tambahkan <TIN> berisi tepat 16 digit angka NPWP penjual.',
      fixable: false,
      guideSlug: 'nitku-id-tku-cabang-coretax',
    });
  } else if (!/^\d{16}$/.test(tinRaw)) {
    pushIssue({
      code: 'E_XML_TIN',
      severity: 'error',
      sheet: 'Umum',
      excelRow: null,
      baris: '-',
      column: 'TIN',
      value: tinRaw,
      message: `Tag <TIN> harus tepat 16 digit angka (saat ini: ${tinRaw.length} karakter).`,
      hint: 'Pastikan NPWP penjual 16 digit lengkap tanpa titik, strip, atau notasi E+.',
      fixable: false,
      guideSlug: 'nitku-id-tku-cabang-coretax',
    });
  } else {
    sellerTin = tinRaw;
  }

  const listObj = bulk.ListOfTaxInvoice;
  const invoicesRaw = isRecord(listObj) ? listObj.TaxInvoice : undefined;
  const invoices: Record<string, unknown>[] = Array.isArray(invoicesRaw)
    ? invoicesRaw.filter(isRecord)
    : [];

  if (!isRecord(listObj) || invoices.length === 0) {
    pushIssue({
      code: 'E_XML_STRUCTURE',
      severity: 'error',
      sheet: 'Umum',
      excelRow: null,
      baris: '-',
      column: 'ListOfTaxInvoice',
      value: '(kosong)',
      message: 'Struktur <ListOfTaxInvoice> tidak ditemukan atau tidak memuat satu pun blok <TaxInvoice>.',
      hint: 'Pastikan minimal ada satu elemen <TaxInvoice> di dalam <ListOfTaxInvoice>.',
      fixable: false,
      guideSlug: 'object-reference-not-set-coretax',
    });
  }

  let totalDetail = 0;
  let totalDPP = 0;
  let totalPPN = 0;

  invoices.forEach((inv, idx) => {
    const invNo = idx + 1;
    const barisLabel = String(invNo);

    // Tanggal faktur
    const dateVal = asString(inv.TaxInvoiceDate).trim();
    if (!dateVal) {
      pushIssue({
        code: 'E_REQUIRED',
        severity: 'error',
        sheet: 'Faktur',
        excelRow: invNo,
        baris: barisLabel,
        column: 'TaxInvoiceDate',
        value: '',
        message: `Faktur #${invNo}: Tag <TaxInvoiceDate> wajib diisi.`,
        hint: 'Gunakan format standar ISO YYYY-MM-DD (mis. 2027-01-15).',
        fixable: false,
        guideSlug: 'format-tanggal-excel-xml-coretax',
      });
    } else if (!isIsoDate(dateVal)) {
      const guessed = parseDateToISO(dateVal);
      pushIssue({
        code: guessed ? 'E_DATE_FORMAT' : 'E_DATE_INVALID',
        severity: 'error',
        sheet: 'Faktur',
        excelRow: invNo,
        baris: barisLabel,
        column: 'TaxInvoiceDate',
        value: dateVal,
        message: guessed
          ? `Faktur #${invNo}: <TaxInvoiceDate> belum format ISO YYYY-MM-DD ("${dateVal}" seharusnya "${guessed}").`
          : `Faktur #${invNo}: <TaxInvoiceDate> "${dateVal}" bukan tanggal kalender yang valid.`,
        hint: 'Perbaiki tanggal menjadi format YYYY-MM-DD.',
        fixable: false,
        guideSlug: 'format-tanggal-excel-xml-coretax',
      });
    }

    // TaxInvoiceOpt
    const optVal = asString(inv.TaxInvoiceOpt).trim();
    if (!optVal) {
      pushIssue({
        code: 'E_REQUIRED',
        severity: 'error',
        sheet: 'Faktur',
        excelRow: invNo,
        baris: barisLabel,
        column: 'TaxInvoiceOpt',
        value: '',
        message: `Faktur #${invNo}: Tag <TaxInvoiceOpt> wajib diisi (umumnya "Normal").`,
        hint: 'Isi "Normal" atau jenis faktur sesuai ketentuan Coretax.',
        fixable: false,
        guideSlug: 'object-reference-not-set-coretax',
      });
    }

    // TrxCode
    const trxCode = asString(inv.TrxCode).trim();
    if (!trxCode) {
      pushIssue({
        code: 'E_REQUIRED',
        severity: 'error',
        sheet: 'Faktur',
        excelRow: invNo,
        baris: barisLabel,
        column: 'TrxCode',
        value: '',
        message: `Faktur #${invNo}: Tag <TrxCode> wajib diisi (01 sampai 10).`,
        hint: 'Gunakan kode transaksi dua digit (mis. 04).',
        fixable: false,
        guideSlug: 'pembulatan-dpp-ppn-coretax',
      });
    } else if (!(KODE_TRANSAKSI as readonly string[]).includes(trxCode)) {
      pushIssue({
        code: 'E_ENUM_INVALID',
        severity: 'error',
        sheet: 'Faktur',
        excelRow: invNo,
        baris: barisLabel,
        column: 'TrxCode',
        value: trxCode,
        message: `Faktur #${invNo}: <TrxCode> "${trxCode}" di luar kode valid (${KODE_TRANSAKSI.join(', ')}).`,
        hint: 'Pastikan memakai dua digit (mis. "04", bukan "4").',
        fixable: false,
        guideSlug: 'pembulatan-dpp-ppn-coretax',
      });
    }

    // SellerIDTKU
    const sellerIdtku = asString(inv.SellerIDTKU).trim();
    if (!sellerIdtku) {
      pushIssue({
        code: 'E_REQUIRED',
        severity: 'error',
        sheet: 'Faktur',
        excelRow: invNo,
        baris: barisLabel,
        column: 'SellerIDTKU',
        value: '',
        message: `Faktur #${invNo}: Tag <SellerIDTKU> wajib diisi (22 digit).`,
        hint: 'Isi NPWP 16 digit + 6 digit kode TKU/NITKU.',
        fixable: false,
        guideSlug: 'nitku-id-tku-cabang-coretax',
      });
    } else if (!/^\d{22}$/.test(sellerIdtku)) {
      pushIssue({
        code: 'E_ID_LENGTH',
        severity: 'error',
        sheet: 'Faktur',
        excelRow: invNo,
        baris: barisLabel,
        column: 'SellerIDTKU',
        value: sellerIdtku,
        message: `Faktur #${invNo}: <SellerIDTKU> harus tepat 22 digit angka (saat ini: ${sellerIdtku.length} karakter).`,
        hint: 'Pastikan 16 digit NPWP + 6 digit kode TKU tanpa spasi atau notasi E+.',
        fixable: false,
        guideSlug: 'nitku-id-tku-cabang-coretax',
      });
    } else if (sellerTin && sellerIdtku.slice(0, 16) !== sellerTin) {
      pushIssue({
        code: 'W_IDTKU_MISMATCH',
        severity: 'warning',
        sheet: 'Faktur',
        excelRow: invNo,
        baris: barisLabel,
        column: 'SellerIDTKU',
        value: sellerIdtku,
        message: `Faktur #${invNo}: 16 digit awal <SellerIDTKU> tidak cocok dengan <TIN> (${sellerTin}).`,
        hint: 'Periksa kembali NPWP penjual pada header <TIN> dan <SellerIDTKU>.',
        fixable: false,
        guideSlug: 'nitku-id-tku-cabang-coretax',
      });
    }

    // BuyerDocument, BuyerTin, BuyerIDTKU
    const buyerDoc = asString(inv.BuyerDocument).trim();
    const buyerTin = asString(inv.BuyerTin).trim();
    const buyerIdtku = asString(inv.BuyerIDTKU).trim();
    const buyerDocNum = asString(inv.BuyerDocumentNumber).trim();

    if (!buyerDoc) {
      pushIssue({
        code: 'E_REQUIRED',
        severity: 'error',
        sheet: 'Faktur',
        excelRow: invNo,
        baris: barisLabel,
        column: 'BuyerDocument',
        value: '',
        message: `Faktur #${invNo}: Tag <BuyerDocument> wajib diisi.`,
        hint: `Gunakan salah satu: ${JENIS_ID_PEMBELI.join(', ')}.`,
        fixable: false,
        guideSlug: 'nitku-id-tku-cabang-coretax',
      });
    } else if (!(JENIS_ID_PEMBELI as readonly string[]).includes(buyerDoc)) {
      pushIssue({
        code: 'E_ENUM_INVALID',
        severity: 'error',
        sheet: 'Faktur',
        excelRow: invNo,
        baris: barisLabel,
        column: 'BuyerDocument',
        value: buyerDoc,
        message: `Faktur #${invNo}: <BuyerDocument> "${buyerDoc}" tidak dikenali.`,
        hint: `Gunakan salah satu: ${JENIS_ID_PEMBELI.join(', ')}.`,
        fixable: false,
        guideSlug: 'nitku-id-tku-cabang-coretax',
      });
    }

    if (buyerDoc === 'TIN' || !buyerDoc) {
      if (!/^\d{16}$/.test(buyerTin)) {
        pushIssue({
          code: 'E_ID_LENGTH',
          severity: 'error',
          sheet: 'Faktur',
          excelRow: invNo,
          baris: barisLabel,
          column: 'BuyerTin',
          value: buyerTin,
          message: `Faktur #${invNo}: <BuyerTin> harus tepat 16 digit angka (saat ini: ${buyerTin.length} karakter).`,
          hint: 'Pastikan NPWP pembeli 16 digit utuh tanpa spasi atau notasi E+.',
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      }
      if (!/^\d{22}$/.test(buyerIdtku)) {
        pushIssue({
          code: 'E_ID_LENGTH',
          severity: 'error',
          sheet: 'Faktur',
          excelRow: invNo,
          baris: barisLabel,
          column: 'BuyerIDTKU',
          value: buyerIdtku,
          message: `Faktur #${invNo}: <BuyerIDTKU> untuk pembeli TIN harus tepat 22 digit angka (saat ini: ${buyerIdtku.length} karakter).`,
          hint: 'Isi 16 digit NPWP pembeli + 6 digit kode TKU (pusat: 000000).',
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      } else if (/^\d{16}$/.test(buyerTin) && buyerIdtku.slice(0, 16) !== buyerTin) {
        pushIssue({
          code: 'W_IDTKU_MISMATCH',
          severity: 'warning',
          sheet: 'Faktur',
          excelRow: invNo,
          baris: barisLabel,
          column: 'BuyerIDTKU',
          value: buyerIdtku,
          message: `Faktur #${invNo}: 16 digit awal <BuyerIDTKU> tidak cocok dengan <BuyerTin>.`,
          hint: 'Pastikan prefix 16 digit ID TKU sama dengan NPWP pembeli.',
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      }
    } else {
      // Non-TIN
      if (!buyerDocNum || buyerDocNum === '-') {
        pushIssue({
          code: 'E_REQUIRED',
          severity: 'error',
          sheet: 'Faktur',
          excelRow: invNo,
          baris: barisLabel,
          column: 'BuyerDocumentNumber',
          value: buyerDocNum,
          message: `Faktur #${invNo}: <BuyerDocumentNumber> wajib diisi untuk pembeli ${buyerDoc}.`,
          hint: 'Isi NIK, nomor paspor, atau nomor identitas resmi.',
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      }
      if (!/^\d{16}$/.test(buyerTin)) {
        pushIssue({
          code: 'E_ID_LENGTH',
          severity: 'error',
          sheet: 'Faktur',
          excelRow: invNo,
          baris: barisLabel,
          column: 'BuyerTin',
          value: buyerTin,
          message: `Faktur #${invNo}: <BuyerTin> harus 16 digit (${NON_TIN_BUYER_TIN} untuk non-TIN).`,
          hint: `Gunakan ${NON_TIN_BUYER_TIN} untuk pembeli non-TIN.`,
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      } else if (buyerTin !== NON_TIN_BUYER_TIN) {
        pushIssue({
          code: 'W_NON_TIN_ID',
          severity: 'warning',
          sheet: 'Faktur',
          excelRow: invNo,
          baris: barisLabel,
          column: 'BuyerTin',
          value: buyerTin,
          message: `Faktur #${invNo}: Untuk pembeli non-TIN (${buyerDoc}), <BuyerTin> umumnya diisi ${NON_TIN_BUYER_TIN}.`,
          hint: 'Verifikasi aturan pengisian pembeli non-TIN pada Coretax.',
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      }
      if (buyerIdtku !== NON_TIN_BUYER_IDTKU && !/^\d{22}$/.test(buyerIdtku)) {
        pushIssue({
          code: 'E_ID_LENGTH',
          severity: 'error',
          sheet: 'Faktur',
          excelRow: invNo,
          baris: barisLabel,
          column: 'BuyerIDTKU',
          value: buyerIdtku,
          message: `Faktur #${invNo}: <BuyerIDTKU> harus "${NON_TIN_BUYER_IDTKU}" (untuk non-TIN) atau 22 digit angka.`,
          hint: `Isi ${NON_TIN_BUYER_IDTKU} untuk pembeli non-TIN.`,
          fixable: false,
          guideSlug: 'nitku-id-tku-cabang-coretax',
        });
      }
    }

    // Field teks wajib
    for (const reqTag of ['BuyerCountry', 'BuyerName', 'BuyerAddress'] as const) {
      const raw = asString(inv[reqTag]);
      if (!raw.trim()) {
        pushIssue({
          code: 'E_REQUIRED',
          severity: 'error',
          sheet: 'Faktur',
          excelRow: invNo,
          baris: barisLabel,
          column: reqTag,
          value: '',
          message: `Faktur #${invNo}: Tag wajib <${reqTag}> kosong.`,
          hint: `Lengkapi nilai <${reqTag}> pada sistem ERP/sumber data.`,
          fixable: false,
          guideSlug: 'object-reference-not-set-coretax',
        });
      } else {
        const rep = detectIllegalChars(raw);
        if (rep.controlChars) {
          pushIssue({
            code: 'E_CONTROL_CHAR',
            severity: 'error',
            sheet: 'Faktur',
            excelRow: invNo,
            baris: barisLabel,
            column: reqTag,
            value: raw.replace(/[\u0000-\u001f\u007f]/g, '□'),
            message: `Faktur #${invNo}: Ditemukan karakter kontrol (< 0x20) pada <${reqTag}>.`,
            hint: 'Bersihkan karakter tersembunyi hasil copy-paste.',
            fixable: false,
            guideSlug: 'karakter-ilegal-xml-coretax',
          });
        } else if (rep.extraSpaces) {
          pushIssue({
            code: 'W_EXTRA_SPACE',
            severity: 'warning',
            sheet: 'Faktur',
            excelRow: invNo,
            baris: barisLabel,
            column: reqTag,
            value: raw,
            message: `Faktur #${invNo}: Terdapat spasi berlebih pada <${reqTag}>.`,
            hint: 'Rapikan spasi ganda atau spasi di awal/akhir teks.',
            fixable: false,
            guideSlug: 'karakter-ilegal-xml-coretax',
          });
        }
      }
    }

    // ListOfGoodService & GoodService
    const goodsContainer = inv.ListOfGoodService;
    const goodsRaw = isRecord(goodsContainer) ? goodsContainer.GoodService : undefined;
    const goods: Record<string, unknown>[] = Array.isArray(goodsRaw)
      ? goodsRaw.filter(isRecord)
      : [];

    if (!isRecord(goodsContainer) || goods.length === 0) {
      pushIssue({
        code: 'E_NO_DETAIL',
        severity: 'error',
        sheet: 'Faktur',
        excelRow: invNo,
        baris: barisLabel,
        column: 'ListOfGoodService',
        value: '(kosong)',
        message: `Faktur #${invNo}: Tidak memiliki satu pun item <GoodService> di dalam <ListOfGoodService>.`,
        hint: 'Setiap <TaxInvoice> wajib memuat minimal satu <GoodService>.',
        fixable: false,
        guideSlug: 'object-reference-not-set-coretax',
      });
      return;
    }

    goods.forEach((item, itemIdx) => {
      totalDetail++;
      const detailLabel = `${invNo}.${itemIdx + 1}`;
      const detailNum = totalDetail;

      const opt = asString(item.Opt).trim().toUpperCase();
      if (!opt || !(BARANG_JASA as readonly string[]).includes(opt)) {
        pushIssue({
          code: !opt ? 'E_REQUIRED' : 'E_ENUM_INVALID',
          severity: 'error',
          sheet: 'DetailFaktur',
          excelRow: detailNum,
          baris: detailLabel,
          column: 'Opt',
          value: opt,
          message: `Detail #${detailLabel}: Tag <Opt> harus "A" (Barang) atau "B" (Jasa).`,
          hint: 'Periksa mapping jenis barang/jasa di ERP Anda.',
          fixable: false,
          guideSlug: 'object-reference-not-set-coretax',
        });
      }

      for (const reqTag of ['Code', 'Name', 'Unit'] as const) {
        const raw = asString(item[reqTag]);
        if (!raw.trim()) {
          pushIssue({
            code: 'E_REQUIRED',
            severity: 'error',
            sheet: 'DetailFaktur',
            excelRow: detailNum,
            baris: detailLabel,
            column: reqTag,
            value: '',
            message: `Detail #${detailLabel}: Tag wajib <${reqTag}> kosong.`,
            hint: `Lengkapi <${reqTag}> pada item barang/jasa.`,
            fixable: false,
            guideSlug: 'object-reference-not-set-coretax',
          });
        } else if (reqTag === 'Name') {
          const rep = detectIllegalChars(raw);
          if (rep.controlChars) {
            pushIssue({
              code: 'E_CONTROL_CHAR',
              severity: 'error',
              sheet: 'DetailFaktur',
              excelRow: detailNum,
              baris: detailLabel,
              column: 'Name',
              value: raw.replace(/[\u0000-\u001f\u007f]/g, '□'),
              message: `Detail #${detailLabel}: Ditemukan karakter kontrol (< 0x20) pada <Name>.`,
              hint: 'Hapus karakter kontrol tersembunyi pada nama barang/jasa.',
              fixable: false,
              guideSlug: 'karakter-ilegal-xml-coretax',
            });
          }
        }
      }

      const checkStrictNum = (
        tag: string,
        mode: 'money' | 'qty' | 'rate',
      ): number | null => {
        const raw = asString(item[tag]).trim();
        if (!raw) {
          pushIssue({
            code: 'E_REQUIRED',
            severity: 'error',
            sheet: 'DetailFaktur',
            excelRow: detailNum,
            baris: detailLabel,
            column: tag,
            value: '',
            message: `Detail #${detailLabel}: Tag angka <${tag}> wajib diisi (isi 0 bila tidak ada).`,
            hint: 'Format angka XML tanpa pemisah ribuan dan desimal titik (.).',
            fixable: false,
            guideSlug: 'pembulatan-dpp-ppn-coretax',
          });
          return null;
        }

        const re =
          mode === 'money'
            ? STRICT_MONEY_RE
            : mode === 'qty'
              ? STRICT_QTY_RE
              : STRICT_RATE_RE;

        if (!re.test(raw)) {
          pushIssue({
            code: 'E_XML_NUMBER_FORMAT',
            severity: 'error',
            sheet: 'DetailFaktur',
            excelRow: detailNum,
            baris: detailLabel,
            column: tag,
            value: raw,
            message: `Detail #${detailLabel}: Format angka <${tag}> ("${raw}") tidak sesuai standar XML (harus tanpa pemisah ribuan, desimal titik ".", maks. 2 angka desimal).`,
            hint: 'Hapus pemisah ribuan titik/koma dan gunakan titik (.) untuk desimal.',
            fixable: false,
            guideSlug: 'pembulatan-dpp-ppn-coretax',
          });
          return null;
        }

        const num = Number(raw);
        if (!Number.isFinite(num)) return null;

        if (mode === 'qty') {
          const m = /^([1-9]\d{0,2})\.(\d{3})$/.exec(raw);
          if (m) {
            const withoutDot = `${m[1]}${m[2]}`;
            const spokenHint = withoutDot === '1500' ? 'seribu lima ratus' : withoutDot;
            pushIssue({
              code: 'W_QTY_AMBIGUOUS',
              severity: 'warning',
              sheet: 'DetailFaktur',
              excelRow: detailNum,
              baris: detailLabel,
              column: 'Qty',
              value: raw,
              message: `Format Qty '${raw}' terbaca sebagai desimal (${num}). Jika maksud Anda ${spokenHint}, tulis tanpa titik (${withoutDot}).`,
              hint: 'Pastikan nilai Qty memang desimal, bukan ribuan berpemisah titik.',
              fixable: false,
              guideSlug: 'pembulatan-dpp-ppn-coretax',
            });
          }
        }

        return num;
      };

      const price = checkStrictNum('Price', 'money');
      const qty = checkStrictNum('Qty', 'qty');
      const disc = checkStrictNum('TotalDiscount', 'money');
      const dpp = checkStrictNum('TaxBase', 'money');
      const dppLain = checkStrictNum('OtherTaxBase', 'money');
      const vatRate = checkStrictNum('VATRate', 'rate');
      const vat = checkStrictNum('VAT', 'money');
      checkStrictNum('STLGRate', 'rate');
      checkStrictNum('STLG', 'money');

      if (dpp !== null) totalDPP += dpp;
      if (vat !== null) totalPPN += vat;

      if (price !== null && qty !== null && disc !== null && dpp !== null) {
        const expDpp = round2(price * qty - disc);
        if (Math.abs(dpp - expDpp) > 1) {
          pushIssue({
            code: 'W_DPP_CALC',
            severity: 'warning',
            sheet: 'DetailFaktur',
            excelRow: detailNum,
            baris: detailLabel,
            column: 'TaxBase',
            value: formatXmlNumber(dpp),
            message: `Detail #${detailLabel}: <TaxBase> (${formatXmlNumber(dpp)}) berbeda dari Price × Qty − TotalDiscount (${formatXmlNumber(expDpp)}).`,
            hint: 'Periksa kembali perhitungan diskon dan pembulatan di ERP.',
            fixable: false,
            guideSlug: 'pembulatan-dpp-ppn-coretax',
          });
        }
      }

      if (trxCode === '04' && dpp !== null) {
        const expectedOther = round2((dpp * 11) / 12);
        if (dppLain !== null && Math.abs(dppLain - expectedOther) > 1) {
          pushIssue({
            code: 'E_DPP_LAIN_04',
            severity: 'error',
            sheet: 'DetailFaktur',
            excelRow: detailNum,
            baris: detailLabel,
            column: 'OtherTaxBase',
            value: formatXmlNumber(dppLain),
            message: `Detail #${detailLabel} (Kode 04): <OtherTaxBase> (${formatXmlNumber(dppLain)}) tidak sesuai 11/12 × TaxBase (${formatXmlNumber(expectedOther)}).`,
            hint: 'Gunakan rumus ROUND(TaxBase * 11 / 12, 2).',
            fixable: false,
            guideSlug: 'pembulatan-dpp-ppn-coretax',
          });
        }
        if (vatRate !== null && Math.abs(vatRate - 12) > 0.01) {
          pushIssue({
            code: 'E_VAT_04',
            severity: 'error',
            sheet: 'DetailFaktur',
            excelRow: detailNum,
            baris: detailLabel,
            column: 'VATRate',
            value: formatRate(vatRate),
            message: `Detail #${detailLabel} (Kode 04): <VATRate> harus 12 (saat ini: ${formatRate(vatRate)}).`,
            hint: 'Untuk skema DPP Nilai Lain kode 04, <VATRate> wajib 12.',
            fixable: false,
            guideSlug: 'pembulatan-dpp-ppn-coretax',
          });
        }
        if (vat !== null) {
          const vatBase = dppLain !== null ? dppLain : expectedOther;
          const expectedVat = round2((vatBase * 12) / 100);
          if (Math.abs(vat - expectedVat) > 1) {
            pushIssue({
              code: 'E_VAT_04',
              severity: 'error',
              sheet: 'DetailFaktur',
              excelRow: detailNum,
              baris: detailLabel,
              column: 'VAT',
              value: formatXmlNumber(vat),
              message: `Detail #${detailLabel} (Kode 04): <VAT> (${formatXmlNumber(vat)}) tidak sesuai 12% × OtherTaxBase (${formatXmlNumber(expectedVat)}).`,
              hint: 'Gunakan rumus ROUND(OtherTaxBase * 12 / 100, 2).',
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
            excelRow: detailNum,
            baris: detailLabel,
            column: 'VAT',
            value: formatXmlNumber(vat),
            message: `Detail #${detailLabel}: <VAT> (${formatXmlNumber(vat)}) berbeda dari ${formatRate(vatRate)}% × dasar pajak (${formatXmlNumber(expectedVat)}).`,
            hint: 'Periksa konsistensi pembulatan PPN per baris.',
            fixable: false,
            guideSlug: 'pembulatan-dpp-ppn-coretax',
          });
        }
      }
    });
  });

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return {
    issues,
    summary: {
      totalFaktur: invoices.length,
      totalDetail,
      errorCount,
      warningCount,
      totalPPN: round2(totalPPN),
      totalDPP: round2(totalDPP),
    },
    hasBom: bom,
    syntaxValid: true,
    sellerTin,
  };
}

export function buildSampleErrorXml(): string {
  // Sengaja diawali UTF-8 BOM (\uFEFF) serta memuat error tanggal, ID TKU 21 digit, angka koma, dan PPN kode 04
  return `\uFEFF<?xml version="1.0" encoding="utf-8"?>
<TaxInvoiceBulk xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="TaxInvoice.xsd">
  <TIN>0012345678901234</TIN>
  <ListOfTaxInvoice>
    <TaxInvoice>
      <TaxInvoiceDate>15/01/2027</TaxInvoiceDate>
      <TaxInvoiceOpt>Normal</TaxInvoiceOpt>
      <TrxCode>04</TrxCode>
      <AddInfo></AddInfo>
      <CustomDoc></CustomDoc>
      <RefDesc>INV/2027/ERP-001</RefDesc>
      <FacilityStamp></FacilityStamp>
      <SellerIDTKU>001234567890123400000</SellerIDTKU>
      <BuyerTin>0987654321098765</BuyerTin>
      <BuyerDocument>TIN</BuyerDocument>
      <BuyerCountry>IDN</BuyerCountry>
      <BuyerDocumentNumber>-</BuyerDocumentNumber>
      <BuyerName>PT Contoh Accurate &amp; Mitra</BuyerName>
      <BuyerAddress>Jl. HR Rasuna Said Kav. 10, Jakarta</BuyerAddress>
      <BuyerEmail>finance@contoh.co.id</BuyerEmail>
      <BuyerIDTKU>0987654321098765000000</BuyerIDTKU>
      <ListOfGoodService>
        <GoodService>
          <Opt>B</Opt>
          <Code>000000</Code>
          <Name>Jasa Implementasi ERP</Name>
          <Unit>UM.0033</Unit>
          <Price>10000000.00</Price>
          <Qty>1.00</Qty>
          <TotalDiscount>0.00</TotalDiscount>
          <TaxBase>10000000.00</TaxBase>
          <OtherTaxBase>9.166.666,67</OtherTaxBase>
          <VATRate>12</VATRate>
          <VAT>1200000.00</VAT>
          <STLGRate>0</STLGRate>
          <STLG>0.00</STLG>
        </GoodService>
      </ListOfGoodService>
    </TaxInvoice>
  </ListOfTaxInvoice>
</TaxInvoiceBulk>`;
}
