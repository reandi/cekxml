export function excelSerialToISO(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) return null;
  const wholeDays = Math.floor(serial);
  // Excel epoch 1899-12-30 UTC (mengakomodasi bug tahun kabisat 1900 pada Excel)
  const epochMs = Date.UTC(1899, 11, 30);
  const dt = new Date(epochMs + wholeDays * 86400000);
  if (Number.isNaN(dt.getTime())) return null;
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isValidYMD(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2199) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function isIsoDate(raw: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!m) return false;
  return isValidYMD(Number(m[1]), Number(m[2]), Number(m[3]));
}

export function parseDateToISO(raw: string | number): string | null {
  if (typeof raw === 'number') {
    if (raw >= 20000 && raw <= 80000) return excelSerialToISO(raw);
    return null;
  }
  const s = raw.trim();
  if (!s) return null;

  // Serial Excel berupa string digit 5 angka (mis. "46023")
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n >= 20000 && n <= 80000) return excelSerialToISO(n);
  }

  // YYYY-MM-DD atau YYYY/MM/DD
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (!isValidYMD(y, mo, d)) return null;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  // DD/MM/YYYY, D/M/YYYY, DD-MM-YYYY, DD.MM.YYYY
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    const y = Number(m[3]);
    if (!isValidYMD(y, mo, d)) return null;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  return null;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatXmlNumber(n: number): string {
  if (!Number.isFinite(n)) return '0.00';
  const rounded = round2(n);
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  return normalized.toFixed(2);
}

export function formatRate(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const rounded = round2(n);
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  return String(normalized);
}

export interface ParsedNumber {
  value: number | null;
  hadSeparators: boolean;
  ambiguousDecimalDot: boolean;
}

export interface ParseNumberOptions {
  preferDecimalDot?: boolean;
}

export function parseNumberLoose(
  raw: string | number,
  options: ParseNumberOptions = {},
): ParsedNumber {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { value: null, hadSeparators: false, ambiguousDecimalDot: false };
    }
    return { value: raw, hadSeparators: false, ambiguousDecimalDot: false };
  }

  let s = raw.replace(/\u00a0/g, ' ').trim();
  if (!s) return { value: null, hadSeparators: false, ambiguousDecimalDot: false };

  let hadSeparators = false;
  let ambiguousDecimalDot = false;

  // Bersihkan prefiks mata uang dan spasi
  if (/^(rp|idr)\.?/i.test(s)) {
    s = s.replace(/^(rp|idr)\.?\s*/i, '');
    hadSeparators = true;
  }
  if (/\s/.test(s)) {
    s = s.replace(/\s+/g, '');
    hadSeparators = true;
  }

  // Izinkan angka negatif dan tanda persen di akhir (untuk rate)
  let sign = 1;
  if (s.startsWith('-')) {
    sign = -1;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }
  if (s.endsWith('%')) {
    s = s.slice(0, -1);
    hadSeparators = true;
  }

  if (!s || !/^[\d.,]+$/.test(s)) {
    return { value: null, hadSeparators, ambiguousDecimalDot };
  }

  const commaCount = (s.match(/,/g) ?? []).length;
  const dotCount = (s.match(/\./g) ?? []).length;

  let normalized = s;

  if (commaCount > 0 && dotCount > 0) {
    hadSeparators = true;
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot) {
      // Format Indonesia: 1.234.567,89
      normalized = s.replace(/\./g, '').replace(',', '.');
    } else {
      // Format EN: 1,234,567.89
      normalized = s.replace(/,/g, '');
    }
  } else if (commaCount > 1) {
    // 1,234,567 (ribuan EN)
    hadSeparators = true;
    normalized = s.replace(/,/g, '');
  } else if (dotCount > 1) {
    // 1.234.567 (ribuan ID)
    hadSeparators = true;
    normalized = s.replace(/\./g, '');
  } else if (commaCount === 1) {
    hadSeparators = true;
    const [intPart, fracPart] = s.split(',');
    if (fracPart.length === 3 && intPart.length >= 1 && intPart.length <= 3) {
      normalized = `${intPart}${fracPart}`;
    } else {
      // Desimal koma: 123,45
      normalized = `${intPart}.${fracPart}`;
    }
  } else if (dotCount === 1) {
    const [intPart, fracPart] = s.split('.');
    if (fracPart.length === 3 && intPart.length >= 1 && intPart.length <= 3 && !intPart.startsWith('0')) {
      if (options.preferDecimalDot) {
        // Pada Qty (mis. "1.500" / "2.250"), perlakukan sebagai desimal dan beri peringatan ambigu
        normalized = s;
        ambiguousDecimalDot = true;
      } else {
        normalized = `${intPart}${fracPart}`;
        hadSeparators = true;
      }
    } else {
      normalized = s;
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return { value: null, hadSeparators, ambiguousDecimalDot };
  return { value: sign * num, hadSeparators, ambiguousDecimalDot };
}

export function cleanText(s: string): string {
  // Hapus seluruh karakter kontrol < 0x20 dan DEL (0x7F), ganti NBSP dengan spasi
  let out = s.replace(/[\u0000-\u001f\u007f]/g, ' ');
  out = out.replace(/\u00a0/g, ' ');
  out = out.replace(/\s+/g, ' ').trim();
  return out;
}

export interface IllegalCharsReport {
  controlChars: boolean;
  xmlSpecial: string[];
  extraSpaces: boolean;
}

const XML_SPECIAL_LIST = ['&', '<', '>', '"', "'"] as const;

export function detectIllegalChars(s: string): IllegalCharsReport {
  const controlChars = /[\u0000-\u001f\u007f]/.test(s);
  const xmlSpecial: string[] = [];
  for (const ch of XML_SPECIAL_LIST) {
    if (s.includes(ch)) xmlSpecial.push(ch);
  }
  const hasNbsp = s.includes('\u00a0');
  const hasLeadingOrTrailing = s !== s.trim();
  const hasDoubleSpace = / {2,}/.test(s);
  const extraSpaces = hasNbsp || hasLeadingOrTrailing || hasDoubleSpace;
  return { controlChars, xmlSpecial, extraSpaces };
}

export function isScientificNotation(s: string): boolean {
  return /^\d+(\.\d+)?E[+-]?\d+$/i.test(s.trim());
}

export function onlyDigits(s: string): string {
  return s.replace(/\D/g, '');
}

export function padTrxCode(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d$/.test(trimmed)) return `0${trimmed}`;
  return trimmed;
}
