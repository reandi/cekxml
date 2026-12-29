import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileCode2,
  FlaskConical,
  Info,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { downloadXml } from '../lib/download';
import {
  buildSampleErrorXml,
  stripUtf8Bom,
  validateCoretaxXml,
} from '../lib/xmlValidator';
import { IssueTable, type IssueFilter } from './IssueTable';
import { PartnerCards } from './PartnerCards';
import { SummaryCards } from './SummaryCards';

const MAX_XML_BYTES = 10 * 1024 * 1024; // 10 MB

export function XmlValidatorTab() {
  const [xmlText, setXmlText] = useState('');
  const [activeFileName, setActiveFileName] = useState<string | null>(null);
  const [hasValidated, setHasValidated] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<IssueFilter>('all');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const validation = useMemo(() => {
    if (!hasValidated) return null;
    return validateCoretaxXml(xmlText);
  }, [hasValidated, xmlText]);

  const handleXmlFile = (file: File) => {
    setLoadError(null);
    setStatusMessage(null);

    if (!file.name.toLowerCase().endsWith('.xml')) {
      setLoadError('Format file belum didukung. Unggah file XML berekstensi .xml.');
      return;
    }

    if (file.size > MAX_XML_BYTES) {
      setLoadError('Ukuran file melebihi batas 10 MB. Pecah batch XML menjadi lebih kecil.');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      setLoadError('Gagal membaca file XML dari perangkat Anda.');
    };
    reader.onload = () => {
      const result = reader.result;
      if (!(result instanceof ArrayBuffer)) {
        setLoadError('Data file XML tidak valid.');
        return;
      }
      // Gunakan ignoreBOM: true agar byte EF BB BF (UTF-8 BOM) tetap terbaca sebagai \uFEFF dan terdeteksi
      const decoded = new TextDecoder('utf-8', { ignoreBOM: true }).decode(new Uint8Array(result));
      setXmlText(decoded);
      setActiveFileName(file.name);
      setHasValidated(true);
      setFilter('all');
      setStatusMessage(`Berhasil memvalidasi "${file.name}" secara lokal di browser.`);
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleXmlFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleXmlFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleLoadSampleXml = () => {
    setLoadError(null);
    const sample = buildSampleErrorXml();
    setXmlText(sample);
    setActiveFileName('Contoh-XML-ERP-Error.xml');
    setHasValidated(true);
    setFilter('all');
    setStatusMessage(
      'Contoh XML dengan UTF-8 BOM, tanggal non-ISO, ID TKU 21 digit, pemisah ribuan/koma, dan PPN kode 04 salah berhasil dimuat.',
    );
  };

  const handleValidatePasted = () => {
    setLoadError(null);
    setActiveFileName(activeFileName ?? 'Teks-XML-Tempelan.xml');
    setHasValidated(true);
    setFilter('all');
    setStatusMessage('Validasi teks XML selesai secara lokal di browser.');
  };

  const handleCleanBomAndDownload = () => {
    const cleaned = stripUtf8Bom(xmlText);
    setXmlText(cleaned);
    setHasValidated(true);
    const cleanName = activeFileName
      ? activeFileName.replace(/\.xml$/i, '') + '-tanpa-bom.xml'
      : 'CekXML-Bersih-Tanpa-BOM.xml';
    downloadXml(cleaned, cleanName);
    setStatusMessage('UTF-8 BOM berhasil dibersihkan dan file .xml tanpa BOM telah diunduh.');
  };

  const handleClear = () => {
    setXmlText('');
    setActiveFileName(null);
    setHasValidated(false);
    setLoadError(null);
    setStatusMessage(null);
    setFilter('all');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
          }}
          onDrop={handleDrop}
          className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors sm:p-7 ${
            isDragging
              ? 'border-emerald-500 bg-emerald-50/60'
              : 'border-slate-300 bg-slate-50/70 hover:border-navy-700 hover:bg-navy-50/40'
          }`}
        >
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-navy-900 text-white shadow-sm">
            <Upload className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-navy-900 sm:text-lg">
            Unggah atau seret file .xml dari ERP / Accurate / Software Akuntansi
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Cek UTF-8 BOM, sintaks XML, struktur TaxInvoiceBulk, NPWP 16 digit, ID TKU 22 digit, format angka, dan PPN kode 04 secara lokal.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <label
              htmlFor="cekxml-xml-input"
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-navy-800"
            >
              <FileCode2 className="h-4 w-4" aria-hidden="true" />
              <span>Pilih File .xml</span>
              <input
                ref={fileInputRef}
                id="cekxml-xml-input"
                data-testid="xml-file-input"
                type="file"
                accept=".xml,text/xml,application/xml"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={handleLoadSampleXml}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 shadow-sm transition hover:bg-amber-100"
            >
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
              <span>Muat Contoh XML (Ada Error)</span>
            </button>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            Format <code className="rounded bg-slate-200/80 px-1 py-0.5 text-slate-800">.xml</code> · Maks. 10 MB · Zero Upload
          </p>

          {activeFileName && (
            <div className="mt-3 inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
              <FileCode2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Aktif: {activeFileName}</span>
            </div>
          )}
        </div>

        {/* Opsi Paste Teks XML */}
        <div className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="cekxml-xml-textarea" className="text-sm font-semibold text-navy-900">
              Atau Paste Teks XML Langsung di Sini
            </label>
            <div className="flex items-center gap-2">
              {xmlText && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Bersihkan</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleValidatePasted}
                disabled={!xmlText.trim()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
              >
                <span>Validasi Teks XML</span>
              </button>
            </div>
          </div>
          <textarea
            id="cekxml-xml-textarea"
            data-testid="xml-textarea"
            rows={6}
            value={xmlText}
            onChange={(e) => setXmlText(e.target.value)}
            placeholder='Tempel isi file XML di sini, misalnya: <?xml version="1.0" encoding="utf-8"?><TaxInvoiceBulk>...'
            className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50/70 p-3 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-navy-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-700/20"
          />
        </div>

        {loadError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {loadError}
          </div>
        )}
      </div>

      {statusMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
          <p>{statusMessage}</p>
        </div>
      )}

      {validation && (
        <div className="space-y-5">
          {validation.hasBom && (
            <div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold text-amber-950">
                    Terdeteksi UTF-8 BOM di Awal File XML
                  </p>
                  <p className="mt-0.5 text-xs text-amber-900">
                    3 byte tersembunyi (<code>EF BB BF</code>) sering menyebabkan penolakan impor di Coretax. Bersihkan BOM dan unduh ulang file bersihnya.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCleanBomAndDownload}
                className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-700 sm:text-sm"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Bersihkan BOM &amp; Unduh Ulang .xml</span>
              </button>
            </div>
          )}

          <SummaryCards summary={validation.summary} />

          <IssueTable
            issues={validation.issues}
            filter={filter}
            onFilterChange={setFilter}
          />

          <PartnerCards />
        </div>
      )}
    </div>
  );
}
