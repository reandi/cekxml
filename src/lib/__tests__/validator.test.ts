import { describe, expect, it } from 'vitest';
import { XMLValidator } from 'fast-xml-parser';
import * as XLSX from 'xlsx';
import {
  DETAIL_COLUMNS,
  FAKTUR_COLUMNS,
  SHEET_DETAIL,
  SHEET_FAKTUR,
} from '../../config/coretaxSchema';
import {
  parseWorkbook,
  readWorkbookFromArrayBuffer,
  type Dataset,
  type RawCell,
  type RawRow,
} from '../excelReader';
import { buildSampleErrorWorkbook, buildTemplateWorkbook } from '../templateWorkbook';
import {
  autoFixDataset,
  buildCoretaxXml,
  cleanText,
  detectIllegalChars,
  excelSerialToISO,
  formatXmlNumber,
  parseDateToISO,
  parseNumberLoose,
  validateDataset,
} from '../validator';

function txt(v: string): RawCell {
  return { text: v, num: null, kind: v === '' ? 'empty' : 'string', display: v };
}

function num(v: number, display?: string, fmt?: string): RawCell {
  return { text: display ?? String(v), num: v, kind: 'number', display: display ?? String(v), fmt };
}

function makeValidDataset(overrides?: {
  faktur?: Record<string, RawCell>;
  detail?: Record<string, RawCell>;
  extraDetails?: RawRow[];
}): Dataset {
  const fRow: RawRow = {
    __row: 2,
    cells: {
      Baris: txt('1'),
      TanggalFaktur: txt('2026-01-15'),
      JenisFaktur: txt('Normal'),
      KodeTransaksi: txt('04'),
      KeteranganTambahan: txt(''),
      DokumenPendukung: txt(''),
      Referensi: txt('INV/2026/001'),
      CapFasilitas: txt(''),
      IDTKUPenjual: txt('0012345678901234000000'),
      NPWPPembeli: txt('0987654321098765'),
      JenisIDPembeli: txt('TIN'),
      NegaraPembeli: txt('IDN'),
      NomorDokumenPembeli: txt('-'),
      NamaPembeli: txt('PT Contoh Sukses'),
      AlamatPembeli: txt('Jl. Sudirman No. 1, Jakarta'),
      EmailPembeli: txt('tax@contoh.co.id'),
      IDTKUPembeli: txt('0987654321098765000000'),
      ...(overrides?.faktur ?? {}),
    },
  };

  const dRow: RawRow = {
    __row: 2,
    cells: {
      Baris: txt('1'),
      BarangJasa: txt('B'),
      KodeBarangJasa: txt('000000'),
      NamaBarangJasa: txt('Jasa Konsultasi'),
      SatuanUkur: txt('UM.0033'),
      HargaSatuan: num(10000000),
      JumlahBarangJasa: num(1),
      TotalDiskon: num(0),
      DPP: num(10000000),
      DPPNilaiLain: num(9166666.67),
      TarifPPN: num(12),
      PPN: num(1100000),
      TarifPPnBM: num(0),
      PPnBM: num(0),
      ...(overrides?.detail ?? {}),
    },
  };

  return {
    faktur: [fRow],
    detail: [dRow, ...(overrides?.extraDetails ?? [])],
    sheetNames: [SHEET_FAKTUR, SHEET_DETAIL],
    missingSheets: [],
    missingColumns: [],
    fileName: 'test.xlsx',
  };
}

describe('CekXML validator & XML builder', () => {
  it('1. menjaga NPWP 16 digit dan ID TKU 22 digit tetap utuh saat round-trip SheetJS', () => {
    const wb = buildTemplateWorkbook();
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const readBack = readWorkbookFromArrayBuffer(buf);
    const ds = parseWorkbook(readBack, 'template.xlsx');
    expect(ds.faktur[0].cells['NPWPPembeli'].text).toBe('0987654321098765');
    expect(ds.faktur[0].cells['IDTKUPenjual'].text).toBe('0012345678901234000000');
    expect(ds.faktur[0].cells['IDTKUPembeli'].text).toBe('0987654321098765000000');
  });

  it('2. mendeteksi NPWP format notasi ilmiah (E+) sebagai E_SCI_NOTATION error kritis', () => {
    const ds = makeValidDataset({
      faktur: {
        NPWPPembeli: num(3175123456789010, '3.18E+15', '0.00E+00'),
      },
    });
    const res = validateDataset(ds);
    const sci = res.issues.find((i) => i.code === 'E_SCI_NOTATION' && i.column === 'NPWPPembeli');
    expect(sci).toBeDefined();
    expect(sci?.severity).toBe('error');
    expect(sci?.fixable).toBe(false);
  });

  it('3. mendeteksi NPWP numerik tanpa E+ sebagai E_ID_NUMERIC', () => {
    const ds = makeValidDataset({
      faktur: {
        NPWPPembeli: num(3175123456789012, '3175123456789012'),
      },
    });
    const res = validateDataset(ds);
    expect(res.issues.some((i) => i.code === 'E_ID_NUMERIC' && i.column === 'NPWPPembeli')).toBe(true);
  });

  it('4. mendeteksi ID TKU 21 digit sebagai E_ID_LENGTH', () => {
    const ds = makeValidDataset({
      faktur: {
        IDTKUPenjual: txt('001234567890123400000'),
      },
    });
    const res = validateDataset(ds);
    expect(res.issues.some((i) => i.code === 'E_ID_LENGTH' && i.column === 'IDTKUPenjual')).toBe(true);
  });

  it('5. meng-escape karakter khusus XML (&, <, >) melalui XMLBuilder', () => {
    const ds = makeValidDataset({
      faktur: {
        NamaPembeli: txt('PT A & B <Holdings>'),
      },
      detail: {
        NamaBarangJasa: txt('Pipa < 2" & Baut > 1\''),
      },
    });
    const xml = buildCoretaxXml(ds, '0012345678901234');
    expect(xml).toContain('PT A &amp; B &lt;Holdings&gt;');
    expect(xml).toContain('Pipa &lt; 2&quot; &amp; Baut &gt; 1');
    expect(XMLValidator.validate(xml)).toBe(true);
  });

  it('6. mendeteksi karakter kontrol (< 0x20) dan menghapusnya lewat autoFixDataset', () => {
    const ds = makeValidDataset({
      detail: {
        NamaBarangJasa: txt('Jasa\u0007 Konsultasi\u000b'),
      },
    });
    const before = validateDataset(ds);
    expect(before.issues.some((i) => i.code === 'E_CONTROL_CHAR')).toBe(true);

    const fixed = autoFixDataset(ds);
    expect(fixed.changes).toBeGreaterThan(0);
    const after = validateDataset(fixed.dataset);
    expect(after.issues.some((i) => i.code === 'E_CONTROL_CHAR')).toBe(false);
    expect(fixed.dataset.detail[0].cells['NamaBarangJasa'].text).toBe('Jasa Konsultasi');
  });

  it('7. mendeteksi spasi berlebih / NBSP dan merapikannya', () => {
    const report = detectIllegalChars('PT  Maju\u00a0Jaya ');
    expect(report.extraSpaces).toBe(true);
    expect(cleanText('PT  Maju\u00a0Jaya ')).toBe('PT Maju Jaya');
  });

  it('8. mengonversi Excel serial date 46023 ke 2026-01-01 (UTC tanpa geser hari)', () => {
    expect(excelSerialToISO(46023)).toBe('2026-01-01');
    expect(parseDateToISO(46023)).toBe('2026-01-01');
    expect(parseDateToISO('46023')).toBe('2026-01-01');
  });

  it('9. mengonversi DD/MM/YYYY ke YYYY-MM-DD dan menolak tanggal tidak valid', () => {
    expect(parseDateToISO('15/01/2026')).toBe('2026-01-15');
    expect(parseDateToISO('5/3/2026')).toBe('2026-03-05');
    expect(parseDateToISO('31/02/2026')).toBeNull();
    expect(parseDateToISO('bukan-tanggal')).toBeNull();

    const ds = makeValidDataset({ faktur: { TanggalFaktur: txt('31/02/2026') } });
    expect(validateDataset(ds).issues.some((i) => i.code === 'E_DATE_INVALID')).toBe(true);
  });

  it('10. mendeteksi sheet wajib hilang sebagai E_MISSING_SHEET', () => {
    const ds: Dataset = {
      faktur: [],
      detail: [],
      sheetNames: ['Sheet1'],
      missingSheets: [SHEET_FAKTUR, SHEET_DETAIL],
      missingColumns: [],
      fileName: 'salah.xlsx',
    };
    const res = validateDataset(ds);
    const missing = res.issues.filter((i) => i.code === 'E_MISSING_SHEET');
    expect(missing).toHaveLength(2);
  });

  it('11. mendeteksi detail yatim (E_ORPHAN_DETAIL), faktur tanpa detail (E_NO_DETAIL), dan Baris duplikat', () => {
    const orphan: RawRow = {
      __row: 3,
      cells: {
        ...makeValidDataset().detail[0].cells,
        Baris: txt('99'),
      },
    };
    const ds = makeValidDataset({ extraDetails: [orphan] });
    expect(validateDataset(ds).issues.some((i) => i.code === 'E_ORPHAN_DETAIL')).toBe(true);

    const dsNoDetail = makeValidDataset();
    dsNoDetail.detail = [];
    expect(validateDataset(dsNoDetail).issues.some((i) => i.code === 'E_NO_DETAIL')).toBe(true);

    const dsDup = makeValidDataset();
    dsDup.faktur.push({ ...dsDup.faktur[0], __row: 3 });
    expect(validateDataset(dsDup).issues.some((i) => i.code === 'E_DUPLICATE_BARIS')).toBe(true);
  });

  it('12. memformat angka XML tanpa pemisah ribuan dengan desimal titik maksimal 2 digit', () => {
    expect(formatXmlNumber(1234567.891)).toBe('1234567.89');
    expect(formatXmlNumber(1000)).toBe('1000.00');
    expect(formatXmlNumber(0)).toBe('0.00');
    expect(parseNumberLoose('1.234.567,89').value).toBeCloseTo(1234567.89, 2);
    expect(parseNumberLoose('1,234,567.89').value).toBeCloseTo(1234567.89, 2);
    expect(parseNumberLoose('Rp 10.000').value).toBe(10000);
  });

  it('13. memvalidasi konsistensi DPPNilaiLain (11/12) dan PPN (12%) untuk KodeTransaksi 04', () => {
    const ok = validateDataset(makeValidDataset());
    expect(ok.summary.errorCount).toBe(0);

    const badVat = makeValidDataset({ detail: { PPN: num(1200000) } });
    expect(validateDataset(badVat).issues.some((i) => i.code === 'E_VAT_04')).toBe(true);

    const badOther = makeValidDataset({ detail: { DPPNilaiLain: num(10000000) } });
    expect(validateDataset(badOther).issues.some((i) => i.code === 'E_DPP_LAIN_04')).toBe(true);
  });

  it('14. menghasilkan XML valid tanpa BOM dengan hierarki TaxInvoiceBulk lengkap', () => {
    const ds = makeValidDataset();
    const res = validateDataset(ds);
    expect(res.resolvedSellerTin).toBe('0012345678901234');

    const xml = buildCoretaxXml(ds, res.resolvedSellerTin ?? '');
    expect(xml.startsWith('\uFEFF')).toBe(false);
    expect(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>')).toBe(true);
    expect(xml).toContain('<TaxInvoiceBulk');
    expect(xml).toContain('<TIN>0012345678901234</TIN>');
    expect(xml).toContain('<ListOfTaxInvoice>');
    expect(xml).toContain('<GoodService>');
    expect(xml).toContain('<OtherTaxBase>9166666.67</OtherTaxBase>');
    expect(XMLValidator.validate(xml)).toBe(true);
  });

  it('15. mengambil TIN otomatis dari 16 digit pertama IDTKUPenjual dan mengutamakan input manual jika valid', () => {
    const ds = makeValidDataset();
    expect(validateDataset(ds).resolvedSellerTin).toBe('0012345678901234');
    expect(validateDataset(ds, { sellerTin: '9999888877776666' }).resolvedSellerTin).toBe('9999888877776666');
    expect(validateDataset(ds, { sellerTin: '12345' }).issues.some((i) => i.code === 'E_SELLER_TIN')).toBe(true);
  });

  it('16. template Excel bawaan menghasilkan 0 error dan kolom sesuai skema 2-sheet', () => {
    const wb = buildTemplateWorkbook();
    expect(wb.SheetNames).toEqual([SHEET_FAKTUR, SHEET_DETAIL]);
    const ds = parseWorkbook(wb, 'Template.xlsx');
    expect(ds.missingColumns).toHaveLength(0);
    expect(FAKTUR_COLUMNS.length).toBe(17);
    expect(DETAIL_COLUMNS.length).toBe(14);
    const res = validateDataset(ds);
    expect(res.summary.errorCount).toBe(0);
    expect(res.summary.totalFaktur).toBe(2);
    expect(res.summary.totalDetail).toBe(3);
  });

  it('17. data contoh memiliki >= 5 jenis error nyata dan autoFixDataset menurunkan jumlah error', () => {
    const wb = buildSampleErrorWorkbook();
    const ds = parseWorkbook(wb, 'Sample.xlsx');
    const before = validateDataset(ds);
    const distinctErrorCodes = new Set(
      before.issues.filter((i) => i.severity === 'error').map((i) => i.code),
    );
    expect(distinctErrorCodes.size).toBeGreaterThanOrEqual(5);

    const fixed = autoFixDataset(ds);
    const after = validateDataset(fixed.dataset);
    expect(after.summary.errorCount).toBeLessThan(before.summary.errorCount);
    expect(after.issues.some((i) => i.code === 'E_DATE_FORMAT')).toBe(false);
    expect(after.issues.some((i) => i.code === 'E_CONTROL_CHAR')).toBe(false);
    // Error notasi ilmiah E+ tetap harus terdeteksi
    expect(after.issues.some((i) => i.code === 'E_SCI_NOTATION')).toBe(true);
  });
});
