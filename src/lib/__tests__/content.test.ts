import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GUIDES, countGuideWords } from '../../content/guides';

const EXPECTED_SLUGS = [
  'object-reference-not-set-coretax',
  'statement-canceled-odp-12040',
  'karakter-ilegal-xml-coretax',
  'format-tanggal-excel-xml-coretax',
  'nitku-id-tku-cabang-coretax',
  'pembulatan-dpp-ppn-coretax',
  'convert-excel-ke-xml-tanpa-exe',
  'skema-replace-pembetulan-spt',
];

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === '__tests__') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx|astro|js|mjs|css)$/.test(entry)) {
      results.push(full);
    }
  }
  return results;
}

describe('Konten panduan & kebersihan kode sumber', () => {
  it('memiliki tepat 8 slug panduan yang diminta', () => {
    expect(GUIDES.map((g) => g.slug)).toEqual(EXPECTED_SLUGS);
  });

  it('setiap panduan memiliki minimal 350 kata dan tanpa pembukaan klise AI', () => {
    for (const guide of GUIDES) {
      const wc = countGuideWords(guide);
      expect(wc, `${guide.slug} hanya ${wc} kata`).toBeGreaterThanOrEqual(350);
      const allText = guide.intro.join(' ');
      expect(allText).not.toMatch(/Di era digital/i);
      expect(allText).not.toMatch(/Di dunia yang serba/i);
    }
  });

  it('tidak ada pola terlarang di src/ (dangerouslySetInnerHTML, fetch, node:, require, Lorem, TODO)', () => {
    const files = walkFiles('src');
    const forbidden = [
      'dangerouslySetInnerHTML',
      'Lorem ipsum',
      'TODO',
      'fetch(',
      "from 'node:",
      'from "node:',
      'require(',
    ];

    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      for (const token of forbidden) {
        expect(content.includes(token), `${file} mengandung "${token}"`).toBe(false);
      }
    }
  });
});
