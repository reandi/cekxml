import * as XLSX from 'xlsx';
import {
  DETAIL_COLUMNS,
  DETAIL_KEY_MAP,
  FAKTUR_COLUMNS,
  FAKTUR_KEY_MAP,
  SHEET_DETAIL,
  SHEET_FAKTUR,
  type ColumnDef,
} from '../config/coretaxSchema';

export type RawCellKind = 'string' | 'number' | 'bool' | 'date' | 'empty' | 'error';

export interface RawCell {
  text: string;
  num: number | null;
  kind: RawCellKind;
  display: string;
  fmt?: string;
}

export interface RawRow {
  __row: number;
  cells: Record<string, RawCell>;
}

export interface MissingColumnInfo {
  sheet: string;
  column: string;
}

export interface Dataset {
  faktur: RawRow[];
  detail: RawRow[];
  sheetNames: string[];
  missingSheets: string[];
  missingColumns: MissingColumnInfo[];
  fileName: string;
}

export const EMPTY_CELL: RawCell = {
  text: '',
  num: null,
  kind: 'empty',
  display: '',
};

export function makeTextCell(text: string): RawCell {
  return {
    text,
    num: null,
    kind: text.length === 0 ? 'empty' : 'string',
    display: text,
  };
}

export function getCell(row: RawRow, key: string): RawCell {
  return row.cells[key] ?? EMPTY_CELL;
}

export function readWorkbookFromArrayBuffer(buffer: ArrayBuffer): XLSX.WorkBook {
  return XLSX.read(buffer, {
    type: 'array',
    cellText: true,
    cellDates: false,
    raw: false,
    cellNF: true,
  });
}

function findSheetName(sheetNames: string[], target: string): string | null {
  const lower = target.toLowerCase();
  return sheetNames.find((name) => name.trim().toLowerCase() === lower) ?? null;
}

function cellToRawCell(cell: XLSX.CellObject | undefined): RawCell {
  if (!cell) return { ...EMPTY_CELL };

  const fmt = typeof cell.z === 'string' ? cell.z : undefined;
  const display = typeof cell.w === 'string' ? cell.w : '';

  if (cell.t === 's') {
    const val = typeof cell.v === 'string' ? cell.v : String(cell.v ?? '');
    return {
      text: val,
      num: null,
      kind: val.length === 0 ? 'empty' : 'string',
      display: display || val,
      fmt,
    };
  }

  if (cell.t === 'n') {
    const num = typeof cell.v === 'number' ? cell.v : Number(cell.v);
    // Jaga representasi teks mentah dari cell.w agar format ilmiah (E+) terdeteksi
    let text = display || (Number.isFinite(num) ? String(num) : '');
    if (!display && fmt && /E\+/i.test(fmt) && Number.isFinite(num)) {
      text = num.toExponential(2).toUpperCase();
    }
    return {
      text,
      num: Number.isFinite(num) ? num : null,
      kind: 'number',
      display: text,
      fmt,
    };
  }

  if (cell.t === 'b') {
    const str = cell.v ? 'TRUE' : 'FALSE';
    return { text: str, num: null, kind: 'bool', display: display || str, fmt };
  }

  if (cell.t === 'd') {
    const str =
      cell.v instanceof Date
        ? `${cell.v.getUTCFullYear()}-${String(cell.v.getUTCMonth() + 1).padStart(2, '0')}-${String(cell.v.getUTCDate()).padStart(2, '0')}`
        : display || String(cell.v ?? '');
    return { text: str, num: null, kind: 'date', display: display || str, fmt };
  }

  if (cell.t === 'e') {
    const str = display || String(cell.v ?? '#ERROR!');
    return { text: str, num: null, kind: 'error', display: str, fmt };
  }

  if (cell.t === 'z') {
    return { ...EMPTY_CELL };
  }

  const fallback = display || String(cell.v ?? '');
  return {
    text: fallback,
    num: null,
    kind: fallback.length === 0 ? 'empty' : 'string',
    display: fallback,
    fmt,
  };
}

function parseSheetRows(
  ws: XLSX.WorkSheet,
  sheetLabel: string,
  expectedColumns: readonly ColumnDef[],
  keyMap: Readonly<Record<string, ColumnDef>>,
): { rows: RawRow[]; missingColumns: MissingColumnInfo[] } {
  const ref = ws['!ref'];
  if (!ref) {
    return {
      rows: [],
      missingColumns: expectedColumns.map((c) => ({ sheet: sheetLabel, column: c.key })),
    };
  }

  const range = XLSX.utils.decode_range(ref);
  const headerRowIdx = range.s.r;
  const colToKey = new Map<number, string>();
  const foundKeys = new Set<string>();

  for (let c = range.s.c; c <= range.e.c; c++) {
    const addr = XLSX.utils.encode_cell({ r: headerRowIdx, c });
    const headerCell = ws[addr] as XLSX.CellObject | undefined;
    if (!headerCell) continue;
    const rawHeader = (typeof headerCell.v === 'string' ? headerCell.v : String(headerCell.v ?? '')).trim();
    const matched = keyMap[rawHeader.toLowerCase()];
    if (matched) {
      colToKey.set(c, matched.key);
      foundKeys.add(matched.key);
    }
  }

  const missingColumns: MissingColumnInfo[] = expectedColumns
    .filter((col) => !foundKeys.has(col.key))
    .map((col) => ({ sheet: sheetLabel, column: col.key }));

  const rows: RawRow[] = [];

  for (let r = headerRowIdx + 1; r <= range.e.r; r++) {
    const cells: Record<string, RawCell> = {};
    let hasAnyValue = false;

    for (const [c, key] of colToKey.entries()) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const rawCell = cellToRawCell(ws[addr] as XLSX.CellObject | undefined);
      cells[key] = rawCell;
      if (rawCell.kind !== 'empty' && rawCell.text.trim() !== '') {
        hasAnyValue = true;
      }
    }

    if (hasAnyValue) {
      rows.push({
        __row: r + 1,
        cells,
      });
    }
  }

  return { rows, missingColumns };
}

export function parseWorkbook(wb: XLSX.WorkBook, fileName: string): Dataset {
  const sheetNames = [...wb.SheetNames];
  const missingSheets: string[] = [];
  const missingColumns: MissingColumnInfo[] = [];

  const fakturSheetName = findSheetName(sheetNames, SHEET_FAKTUR);
  const detailSheetName = findSheetName(sheetNames, SHEET_DETAIL);

  let faktur: RawRow[] = [];
  let detail: RawRow[] = [];

  if (!fakturSheetName) {
    missingSheets.push(SHEET_FAKTUR);
  } else {
    const parsed = parseSheetRows(wb.Sheets[fakturSheetName], SHEET_FAKTUR, FAKTUR_COLUMNS, FAKTUR_KEY_MAP);
    faktur = parsed.rows;
    missingColumns.push(...parsed.missingColumns);
  }

  if (!detailSheetName) {
    missingSheets.push(SHEET_DETAIL);
  } else {
    const parsed = parseSheetRows(wb.Sheets[detailSheetName], SHEET_DETAIL, DETAIL_COLUMNS, DETAIL_KEY_MAP);
    detail = parsed.rows;
    missingColumns.push(...parsed.missingColumns);
  }

  return {
    faktur,
    detail,
    sheetNames,
    missingSheets,
    missingColumns,
    fileName,
  };
}
