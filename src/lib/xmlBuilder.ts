import { XMLBuilder } from 'fast-xml-parser';
import {
  DETAIL_COLUMNS,
  FAKTUR_COLUMNS,
  NON_TIN_BUYER_IDTKU,
  NON_TIN_BUYER_TIN,
  XML_ROOT_ATTRS,
} from '../config/coretaxSchema';
import { getCell, type Dataset, type RawRow } from './excelReader';
import {
  cleanText,
  formatRate,
  formatXmlNumber,
  onlyDigits,
  padTrxCode,
  parseDateToISO,
  parseNumberLoose,
} from './normalize';

function formatFieldValue(rawText: string, rawNum: number | null, key: string, type: string): string {
  if (type === 'date') {
    const iso = rawNum !== null ? parseDateToISO(rawNum) : parseDateToISO(rawText);
    return iso ?? cleanText(rawText);
  }

  if (type === 'number') {
    if (rawNum !== null) return formatXmlNumber(rawNum);
    const parsed = parseNumberLoose(rawText, { preferDecimalDot: key === 'JumlahBarangJasa' });
    return parsed.value !== null ? formatXmlNumber(parsed.value) : '0.00';
  }

  if (type === 'rate') {
    if (rawNum !== null) return formatRate(rawNum);
    const parsed = parseNumberLoose(rawText);
    return parsed.value !== null ? formatRate(parsed.value) : '0';
  }

  if (type === 'id16' || type === 'id22') {
    const digits = onlyDigits(rawText);
    return digits || cleanText(rawText);
  }

  if (key === 'KodeTransaksi') {
    return padTrxCode(cleanText(rawText));
  }

  if (key === 'JenisFaktur') {
    const cleaned = cleanText(rawText);
    return cleaned || 'Normal';
  }

  if (key === 'NegaraPembeli') {
    return cleanText(rawText).toUpperCase();
  }

  return cleanText(rawText);
}

function buildGoodServiceObject(row: RawRow): Record<string, string> {
  const obj: Record<string, string> = {};
  for (const col of DETAIL_COLUMNS) {
    if (!col.xmlTag) continue;
    const cell = getCell(row, col.key);
    obj[col.xmlTag] = formatFieldValue(cell.text, cell.num, col.key, col.type);
  }
  return obj;
}

function buildTaxInvoiceObject(row: RawRow, detailRows: RawRow[]): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  const buyerDoc = cleanText(getCell(row, 'JenisIDPembeli').text);
  const isNonTin = buyerDoc !== '' && buyerDoc.toLowerCase() !== 'tin';

  for (const col of FAKTUR_COLUMNS) {
    if (!col.xmlTag) continue;
    const cell = getCell(row, col.key);
    let value = formatFieldValue(cell.text, cell.num, col.key, col.type);

    if (isNonTin && col.key === 'NPWPPembeli' && !value) {
      value = NON_TIN_BUYER_TIN;
    }
    if (isNonTin && col.key === 'IDTKUPembeli' && !value) {
      value = NON_TIN_BUYER_IDTKU;
    }

    obj[col.xmlTag] = value;
  }

  obj['ListOfGoodService'] = {
    GoodService: detailRows.map((d) => buildGoodServiceObject(d)),
  };

  return obj;
}

export function buildCoretaxXml(ds: Dataset, sellerTin: string): string {
  const normalizedTin = onlyDigits(sellerTin);

  const detailsByBaris = new Map<string, RawRow[]>();
  for (const row of ds.detail) {
    const baris = cleanText(getCell(row, 'Baris').text);
    const list = detailsByBaris.get(baris) ?? [];
    list.push(row);
    detailsByBaris.set(baris, list);
  }

  const taxInvoices = ds.faktur.map((fRow) => {
    const baris = cleanText(getCell(fRow, 'Baris').text);
    const matchingDetails = detailsByBaris.get(baris) ?? [];
    return buildTaxInvoiceObject(fRow, matchingDetails);
  });

  const payload = {
    '?xml': {
      '@_version': '1.0',
      '@_encoding': 'utf-8',
    },
    TaxInvoiceBulk: {
      ...XML_ROOT_ATTRS,
      TIN: normalizedTin,
      ListOfTaxInvoice: {
        TaxInvoice: taxInvoices,
      },
    },
  };

  const builder = new XMLBuilder({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    format: true,
    indentBy: '  ',
    suppressEmptyNode: false,
    processEntities: true,
  });

  const built = builder.build(payload);
  // Pastikan bebas BOM di awal string
  return built.replace(/^\uFEFF/, '');
}
