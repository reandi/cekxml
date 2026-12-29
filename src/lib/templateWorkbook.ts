import * as XLSX from 'xlsx';
import {
  DETAIL_COLUMNS,
  FAKTUR_COLUMNS,
  SHEET_DETAIL,
  SHEET_FAKTUR,
  type ColumnDef,
} from '../config/coretaxSchema';
import { getCell, type Dataset, type RawRow } from './excelReader';
import { parseNumberLoose } from './normalize';

function textCell(value: string): XLSX.CellObject {
  return { t: 's', v: value, z: '@' };
}

function numCell(value: number): XLSX.CellObject {
  return { t: 'n', v: value };
}

function makeSheet(columns: readonly ColumnDef[], rows: Array<Record<string, XLSX.CellObject>>): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};

  columns.forEach((col, c) => {
    ws[XLSX.utils.encode_cell({ r: 0, c })] = textCell(col.key);
  });

  rows.forEach((rowObj, rowIdx) => {
    const r = rowIdx + 1;
    columns.forEach((col, c) => {
      const cell = rowObj[col.key];
      if (cell) {
        ws[XLSX.utils.encode_cell({ r, c })] = cell;
      }
    });
  });

  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: rows.length, c: columns.length - 1 },
  });
  ws['!cols'] = columns.map((col) => ({ wch: col.width ?? 16 }));

  return ws;
}

function rowsToSheetCells(
  rows: RawRow[],
  columns: readonly ColumnDef[],
): Array<Record<string, XLSX.CellObject>> {
  return rows.map((row) => {
    const out: Record<string, XLSX.CellObject> = {};
    for (const col of columns) {
      const cell = getCell(row, col.key);
      if (col.type === 'number' || col.type === 'rate') {
        if (cell.kind === 'number' && cell.num !== null) {
          out[col.key] = numCell(cell.num);
        } else if (cell.text.trim() !== '') {
          const parsed = parseNumberLoose(cell.text, {
            preferDecimalDot: col.key === 'JumlahBarangJasa',
          });
          if (parsed.value !== null && !parsed.ambiguousDecimalDot) {
            out[col.key] = numCell(parsed.value);
          } else {
            out[col.key] = textCell(cell.text);
          }
        } else {
          out[col.key] = textCell('');
        }
      } else {
        // Semua kolom identitas (NPWP 16 digit, ID TKU 22 digit), tanggal, kode, dan teks wajib format Text (@)
        out[col.key] = textCell(cell.text);
      }
    }
    return out;
  });
}

export function buildWorkbookFromDataset(ds: Dataset): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const fakturCells = rowsToSheetCells(ds.faktur, FAKTUR_COLUMNS);
  const detailCells = rowsToSheetCells(ds.detail, DETAIL_COLUMNS);
  XLSX.utils.book_append_sheet(wb, makeSheet(FAKTUR_COLUMNS, fakturCells), SHEET_FAKTUR);
  XLSX.utils.book_append_sheet(wb, makeSheet(DETAIL_COLUMNS, detailCells), SHEET_DETAIL);
  return wb;
}

export function buildDefaultFixedExcelFilename(date: Date = new Date()): string {
  const y = Math.max(2027, date.getFullYear());
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `CekXML-Perbaikan-${y}${m}${d}.xlsx`;
}

export function downloadDatasetWorkbook(ds: Dataset, fileName?: string): void {
  const wb = buildWorkbookFromDataset(ds);
  XLSX.writeFile(wb, fileName ?? buildDefaultFixedExcelFilename());
}

export function buildTemplateWorkbook(): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  const fakturRows: Array<Record<string, XLSX.CellObject>> = [
    {
      Baris: textCell('1'),
      TanggalFaktur: textCell('2027-01-15'),
      JenisFaktur: textCell('Normal'),
      KodeTransaksi: textCell('04'),
      KeteranganTambahan: textCell(''),
      DokumenPendukung: textCell(''),
      Referensi: textCell('INV/2027/001'),
      CapFasilitas: textCell(''),
      IDTKUPenjual: textCell('0012345678901234000000'),
      NPWPPembeli: textCell('0987654321098765'),
      JenisIDPembeli: textCell('TIN'),
      NegaraPembeli: textCell('IDN'),
      NomorDokumenPembeli: textCell('-'),
      NamaPembeli: textCell('PT Nusantara Jaya Abadi'),
      AlamatPembeli: textCell('Jl. Jend. Sudirman Kav. 21, Jakarta Selatan'),
      EmailPembeli: textCell('pajak@nusantarajaya.co.id'),
      IDTKUPembeli: textCell('0987654321098765000000'),
    },
    {
      Baris: textCell('2'),
      TanggalFaktur: textCell('2027-01-18'),
      JenisFaktur: textCell('Normal'),
      KodeTransaksi: textCell('04'),
      KeteranganTambahan: textCell(''),
      DokumenPendukung: textCell(''),
      Referensi: textCell('INV/2027/002'),
      CapFasilitas: textCell(''),
      IDTKUPenjual: textCell('0012345678901234000000'),
      NPWPPembeli: textCell('0000000000000000'),
      JenisIDPembeli: textCell('National ID'),
      NegaraPembeli: textCell('IDN'),
      NomorDokumenPembeli: textCell('3174011508900001'),
      NamaPembeli: textCell('Budi Santoso'),
      AlamatPembeli: textCell('Jl. Diponegoro No. 45, Bandung'),
      EmailPembeli: textCell('budi.santoso@contoh.id'),
      IDTKUPembeli: textCell('000000'),
    },
  ];

  const detailRows: Array<Record<string, XLSX.CellObject>> = [
    {
      Baris: textCell('1'),
      BarangJasa: textCell('B'),
      KodeBarangJasa: textCell('000000'),
      NamaBarangJasa: textCell('Jasa Konsultasi Implementasi Sistem'),
      SatuanUkur: textCell('UM.0033'),
      HargaSatuan: numCell(10000000),
      JumlahBarangJasa: numCell(1),
      TotalDiskon: numCell(0),
      DPP: numCell(10000000),
      DPPNilaiLain: numCell(9166666.67),
      TarifPPN: numCell(12),
      PPN: numCell(1100000),
      TarifPPnBM: numCell(0),
      PPnBM: numCell(0),
    },
    {
      Baris: textCell('1'),
      BarangJasa: textCell('A'),
      KodeBarangJasa: textCell('000000'),
      NamaBarangJasa: textCell('Perangkat Router & Aksesori Jaringan'),
      SatuanUkur: textCell('UM.0018'),
      HargaSatuan: numCell(2500000),
      JumlahBarangJasa: numCell(2),
      TotalDiskon: numCell(0),
      DPP: numCell(5000000),
      DPPNilaiLain: numCell(4583333.33),
      TarifPPN: numCell(12),
      PPN: numCell(550000),
      TarifPPnBM: numCell(0),
      PPnBM: numCell(0),
    },
    {
      Baris: textCell('2'),
      BarangJasa: textCell('A'),
      KodeBarangJasa: textCell('000000'),
      NamaBarangJasa: textCell('Monitor LED 24 Inci'),
      SatuanUkur: textCell('UM.0018'),
      HargaSatuan: numCell(2000000),
      JumlahBarangJasa: numCell(3),
      TotalDiskon: numCell(0),
      DPP: numCell(6000000),
      DPPNilaiLain: numCell(5500000),
      TarifPPN: numCell(12),
      PPN: numCell(660000),
      TarifPPnBM: numCell(0),
      PPnBM: numCell(0),
    },
  ];

  XLSX.utils.book_append_sheet(wb, makeSheet(FAKTUR_COLUMNS, fakturRows), SHEET_FAKTUR);
  XLSX.utils.book_append_sheet(wb, makeSheet(DETAIL_COLUMNS, detailRows), SHEET_DETAIL);

  return wb;
}

export function buildSampleErrorWorkbook(): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  const fakturRows: Array<Record<string, XLSX.CellObject>> = [
    {
      Baris: textCell('1'),
      // Sengaja format DD/MM/YYYY agar terdeteksi E_DATE_FORMAT
      TanggalFaktur: textCell('15/01/2027'),
      JenisFaktur: textCell('Normal'),
      KodeTransaksi: textCell('04'),
      KeteranganTambahan: textCell(''),
      DokumenPendukung: textCell(''),
      Referensi: textCell('INV/2027/ERR01'),
      CapFasilitas: textCell(''),
      // Sengaja 21 digit agar terdeteksi E_ID_LENGTH
      IDTKUPenjual: textCell('001234567890123400000'),
      // Sengaja numerik notasi ilmiah E+ agar terdeteksi E_SCI_NOTATION
      NPWPPembeli: { t: 'n', v: 3175123456789010, z: '0.00E+00', w: '3.18E+15' },
      JenisIDPembeli: textCell('TIN'),
      NegaraPembeli: textCell('IDN'),
      NomorDokumenPembeli: textCell('-'),
      // Sengaja spasi berlebih
      NamaPembeli: textCell('PT  Maju   Bersama '),
      AlamatPembeli: textCell('Jl. Gatot Subroto No. 88, Jakarta'),
      EmailPembeli: textCell('ap@majubersama.co.id'),
      IDTKUPembeli: textCell('3175123456789010000000'),
    },
    {
      Baris: textCell('2'),
      // Sengaja Excel serial date (46388 = 2027-01-01)
      TanggalFaktur: numCell(46388),
      JenisFaktur: textCell('Normal'),
      KodeTransaksi: textCell('04'),
      KeteranganTambahan: textCell(''),
      DokumenPendukung: textCell(''),
      Referensi: textCell('INV/2027/ERR02'),
      CapFasilitas: textCell(''),
      IDTKUPenjual: textCell('0012345678901234000000'),
      NPWPPembeli: textCell('0812345678901234'),
      JenisIDPembeli: textCell('TIN'),
      NegaraPembeli: textCell('IDN'),
      NomorDokumenPembeli: textCell('-'),
      NamaPembeli: textCell('CV Karya & Cipta Mandiri'),
      AlamatPembeli: textCell('Jl. Pemuda No. 12, Surabaya'),
      EmailPembeli: textCell('finance@karyacipta.co.id'),
      IDTKUPembeli: textCell('0812345678901234000000'),
    },
  ];

  const detailRows: Array<Record<string, XLSX.CellObject>> = [
    {
      Baris: textCell('1'),
      BarangJasa: textCell('B'),
      KodeBarangJasa: textCell('000000'),
      // Sengaja karakter khusus XML (&, <) & karakter kontrol \u0007
      NamaBarangJasa: textCell('Jasa Audit & Pajak <Paket A>\u0007'),
      SatuanUkur: textCell('UM.0033'),
      HargaSatuan: numCell(10000000),
      JumlahBarangJasa: numCell(1),
      TotalDiskon: numCell(0),
      DPP: numCell(10000000),
      DPPNilaiLain: numCell(9166666.67),
      TarifPPN: numCell(12),
      // Sengaja PPN salah untuk kode 04 (harusnya 1100000)
      PPN: numCell(1200000),
      TarifPPnBM: numCell(0),
      PPnBM: numCell(0),
    },
    {
      Baris: textCell('2'),
      BarangJasa: textCell('A'),
      KodeBarangJasa: textCell('000000'),
      NamaBarangJasa: textCell('Kertas HVS A4 & Toner Printer'),
      SatuanUkur: textCell('UM.0018'),
      HargaSatuan: numCell(1000000),
      JumlahBarangJasa: numCell(6),
      TotalDiskon: numCell(0),
      DPP: numCell(6000000),
      DPPNilaiLain: numCell(5500000),
      TarifPPN: numCell(12),
      PPN: numCell(660000),
      TarifPPnBM: numCell(0),
      PPnBM: numCell(0),
    },
    {
      // Sengaja Baris yatim (tidak ada di sheet Faktur)
      Baris: textCell('9'),
      BarangJasa: textCell('A'),
      KodeBarangJasa: textCell('000000'),
      NamaBarangJasa: textCell('Item Yatim Tanpa Induk Faktur'),
      SatuanUkur: textCell('UM.0018'),
      HargaSatuan: numCell(500000),
      JumlahBarangJasa: numCell(1),
      TotalDiskon: numCell(0),
      DPP: numCell(500000),
      DPPNilaiLain: numCell(458333.33),
      TarifPPN: numCell(12),
      PPN: numCell(55000),
      TarifPPnBM: numCell(0),
      PPnBM: numCell(0),
    },
  ];

  XLSX.utils.book_append_sheet(wb, makeSheet(FAKTUR_COLUMNS, fakturRows), SHEET_FAKTUR);
  XLSX.utils.book_append_sheet(wb, makeSheet(DETAIL_COLUMNS, detailRows), SHEET_DETAIL);

  return wb;
}

export function downloadTemplate(fileName = 'Template-CekXML-Coretax.xlsx'): void {
  const wb = buildTemplateWorkbook();
  XLSX.writeFile(wb, fileName);
}
