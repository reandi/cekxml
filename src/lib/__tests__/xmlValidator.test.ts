import { describe, expect, it } from 'vitest';
import { parseWorkbook } from '../excelReader';
import { buildTemplateWorkbook } from '../templateWorkbook';
import { buildCoretaxXml, validateDataset } from '../validator';
import {
  buildSampleErrorXml,
  hasUtf8Bom,
  stripUtf8Bom,
  validateCoretaxXml,
} from '../xmlValidator';

describe('Validasi File .xml (Tab 2)', () => {
  it('1. meloloskan XML valid hasil buildCoretaxXml dengan 0 error dan ringkasan akurat', () => {
    const ds = parseWorkbook(buildTemplateWorkbook(), 'Template.xlsx');
    const v = validateDataset(ds);
    const xml = buildCoretaxXml(ds, v.resolvedSellerTin ?? '');

    const res = validateCoretaxXml(xml);
    expect(res.hasBom).toBe(false);
    expect(res.syntaxValid).toBe(true);
    expect(res.summary.errorCount).toBe(0);
    expect(res.summary.totalFaktur).toBe(2);
    expect(res.summary.totalDetail).toBe(3);
    expect(res.summary.totalPPN).toBe(2310000);
    expect(res.sellerTin).toBe('0012345678901234');
  });

  it('2. mendeteksi UTF-8 BOM di awal XML dan stripUtf8Bom membersihkannya', () => {
    const ds = parseWorkbook(buildTemplateWorkbook(), 'Template.xlsx');
    const v = validateDataset(ds);
    const cleanXml = buildCoretaxXml(ds, v.resolvedSellerTin ?? '');
    const withBom = `\uFEFF${cleanXml}`;

    expect(hasUtf8Bom(withBom)).toBe(true);
    const resBom = validateCoretaxXml(withBom);
    expect(resBom.hasBom).toBe(true);
    expect(resBom.issues.some((i) => i.code === 'E_XML_BOM')).toBe(true);

    const cleaned = stripUtf8Bom(withBom);
    expect(hasUtf8Bom(cleaned)).toBe(false);
    const resClean = validateCoretaxXml(cleaned);
    expect(resClean.hasBom).toBe(false);
    expect(resClean.summary.errorCount).toBe(0);
  });

  it('3. mendeteksi XML dengan sintaks rusak (tag tidak tertutup / & mentah) beserta nomor baris', () => {
    const brokenXml = `<?xml version="1.0" encoding="utf-8"?>
<TaxInvoiceBulk>
  <TIN>0012345678901234</TIN>
  <ListOfTaxInvoice>
    <TaxInvoice>
      <BuyerName>PT A & B</BuyerName>
    </TaxInvoice>
  </ListOfTaxInvoice>`;

    const res = validateCoretaxXml(brokenXml);
    expect(res.syntaxValid).toBe(false);
    const synErr = res.issues.find((i) => i.code === 'E_XML_SYNTAX');
    expect(synErr).toBeDefined();
    expect(synErr?.excelRow).not.toBeNull();
    expect(synErr?.message).toContain('Baris');
  });

  it('4. buildSampleErrorXml mendeteksi BOM, tanggal non-ISO, SellerIDTKU 21 digit, angka koma, dan VAT kode 04 salah', () => {
    const sample = buildSampleErrorXml();
    const res = validateCoretaxXml(sample);
    const codes = new Set(res.issues.map((i) => i.code));

    expect(res.hasBom).toBe(true);
    expect(res.syntaxValid).toBe(true);
    expect(codes.has('E_XML_BOM')).toBe(true);
    expect(codes.has('E_DATE_FORMAT')).toBe(true);
    expect(codes.has('E_ID_LENGTH')).toBe(true);
    expect(codes.has('E_XML_NUMBER_FORMAT')).toBe(true);
    expect(codes.has('E_VAT_04')).toBe(true);
    expect(res.summary.totalFaktur).toBe(1);
    expect(res.summary.totalDetail).toBe(1);
  });

  it('5. menolak root selain TaxInvoiceBulk dan TIN bukan 16 digit', () => {
    const wrongRoot = validateCoretaxXml('<?xml version="1.0"?><OtherRoot><TIN>123</TIN></OtherRoot>');
    expect(wrongRoot.issues.some((i) => i.code === 'E_XML_ROOT')).toBe(true);

    const badTin = validateCoretaxXml(
      '<?xml version="1.0"?><TaxInvoiceBulk><TIN>12345</TIN><ListOfTaxInvoice></ListOfTaxInvoice></TaxInvoiceBulk>',
    );
    expect(badTin.issues.some((i) => i.code === 'E_XML_TIN')).toBe(true);
    expect(badTin.issues.some((i) => i.code === 'E_XML_STRUCTURE')).toBe(true);
  });
});
