import { useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  Info,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { downloadXml } from '../lib/download';
import { getCell, parseWorkbook, readWorkbookFromArrayBuffer, type Dataset } from '../lib/excelReader';
import {
  buildSampleErrorWorkbook,
  downloadDatasetWorkbook,
  downloadTemplate,
} from '../lib/templateWorkbook';
import {
  autoFixDataset,
  buildCoretaxXml,
  recalculateVatCode04,
  removeOrphanDetails,
  updateDatasetCell,
  validateDataset,
} from '../lib/validator';
import { IssueTable, type IssueFilter } from './IssueTable';
import { PartnerCards } from './PartnerCards';
import { SummaryCards } from './SummaryCards';
import { UploadZone } from './UploadZone';
import { XmlValidatorTab } from './XmlValidatorTab';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

type ActiveTab = 'excel' | 'xml';

export function ValidatorApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('excel');
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [sellerTinInput, setSellerTinInput] = useState('');
  const [filter, setFilter] = useState<IssueFilter>('all');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [xmlPreview, setXmlPreview] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [allowForceDownload, setAllowForceDownload] = useState(false);

  const validation = useMemo(() => {
    if (!dataset) return null;
    return validateDataset(dataset, { sellerTin: sellerTinInput });
  }, [dataset, sellerTinInput]);

  const fixableCount = useMemo(() => {
    if (!validation) return 0;
    return validation.issues.filter((i) => i.fixable).length;
  }, [validation]);

  const hasVat04Errors = useMemo(() => {
    if (!validation) return false;
    return validation.issues.some((i) => i.code === 'E_DPP_LAIN_04' || i.code === 'E_VAT_04');
  }, [validation]);

  const hasOrphanErrors = useMemo(() => {
    if (!validation) return false;
    return validation.issues.some((i) => i.code === 'E_ORPHAN_DETAIL');
  }, [validation]);

  const handleFileSelected = (file: File) => {
    setLoadError(null);
    setStatusMessage(null);
    setXmlPreview(null);
    setCopied(false);
    setAllowForceDownload(false);

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      setLoadError('Format file belum didukung. Unggah file Excel berekstensi .xlsx atau .xls.');
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setLoadError('Ukuran file melebihi batas 10 MB. Pecah file menjadi beberapa batch yang lebih kecil.');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      setLoadError('Gagal membaca file dari perangkat Anda. Coba pilih ulang file tersebut.');
    };
    reader.onload = () => {
      try {
        const result = reader.result;
        if (!(result instanceof ArrayBuffer)) {
          setLoadError('Data file tidak valid.');
          return;
        }
        const wb = readWorkbookFromArrayBuffer(result);
        const parsed = parseWorkbook(wb, file.name);
        setDataset(parsed);
        setFilter('all');
        setStatusMessage(`Berhasil membaca "${file.name}" secara lokal di browser.`);
      } catch {
        setLoadError('File Excel tidak dapat diurai. Pastikan file tidak rusak dan tidak diproteksi kata sandi.');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDownloadTemplate = () => {
    downloadTemplate('Template-CekXML-Coretax.xlsx');
    setStatusMessage('Template Excel 2-sheet berhasil dibuat dan diunduh langsung di browser.');
  };

  const handleLoadSample = () => {
    setLoadError(null);
    setXmlPreview(null);
    setCopied(false);
    setAllowForceDownload(false);
    const wb = buildSampleErrorWorkbook();
    const parsed = parseWorkbook(wb, 'Data-Contoh-Error.xlsx');
    setDataset(parsed);
    setFilter('all');
    setStatusMessage(
      'Data contoh berhasil dimuat dengan beberapa jenis error nyata (format ilmiah E+, ID TKU kurang digit, tanggal non-ISO, karakter kontrol, spasi berlebih, detail yatim, dan PPN kode 04).',
    );
  };

  const handleAutoFix = () => {
    if (!dataset) return;
    const { dataset: fixed, changes } = autoFixDataset(dataset);
    setDataset(fixed);
    setXmlPreview(null);
    setCopied(false);
    if (changes > 0) {
      setStatusMessage(
        `Perbaikan otomatis selesai: ${changes} sel dirapikan (karakter kontrol, spasi berlebih, format tanggal & angka). Error struktural/NPWP E+ tetap perlu diperbaiki di Excel atau lewat tombol Edit.`,
      );
    } else {
      setStatusMessage('Tidak ada karakter kontrol, spasi berlebih, atau format tanggal yang perlu diperbaiki lagi.');
    }
  };

  const handleRecalculateVat04 = () => {
    if (!dataset) return;
    const { dataset: updated, updatedRows } = recalculateVatCode04(dataset);
    setDataset(updated);
    setXmlPreview(null);
    setCopied(false);
    if (updatedRows > 0) {
      setStatusMessage(
        `Hitung ulang PPN kode 04 selesai: ${updatedRows} baris diperbarui (DPPNilaiLain = 11/12 × DPP, TarifPPN = 12, PPN = 12% × DPPNilaiLain).`,
      );
    } else {
      setStatusMessage('Seluruh baris kode transaksi 04 sudah memiliki DPP Nilai Lain dan PPN yang konsisten.');
    }
  };

  const handleRemoveOrphans = () => {
    if (!dataset) return;
    const { dataset: cleaned, removedCount } = removeOrphanDetails(dataset);
    setDataset(cleaned);
    setXmlPreview(null);
    setCopied(false);
    if (removedCount > 0) {
      setStatusMessage(`${removedCount} baris DetailFaktur yatim (tanpa faktur induk) berhasil dihapus.`);
    } else {
      setStatusMessage('Tidak ada baris yatim yang perlu dihapus.');
    }
  };

  const handleEditCell = (
    sheet: 'Faktur' | 'DetailFaktur',
    excelRow: number,
    column: string,
    nextValue: string,
  ) => {
    if (!dataset) return;
    const updated = updateDatasetCell(dataset, sheet, excelRow, column, nextValue);
    setDataset(updated);
    setXmlPreview(null);
    setCopied(false);
    setStatusMessage(
      `Nilai ${sheet} baris ${excelRow} kolom ${column} disimpan sebagai teks dan divalidasi ulang secara real-time.`,
    );
  };

  const getRawCellValue = (
    sheet: 'Faktur' | 'DetailFaktur',
    excelRow: number,
    column: string,
  ): string | undefined => {
    if (!dataset) return undefined;
    const rows = sheet === 'Faktur' ? dataset.faktur : dataset.detail;
    const found = rows.find((r) => r.__row === excelRow);
    if (!found) return undefined;
    return getCell(found, column).text;
  };

  const handleDownloadFixedExcel = () => {
    if (!dataset) return;
    downloadDatasetWorkbook(dataset);
    setStatusMessage('File Excel perbaikan 2-sheet (.xlsx) dengan format Text pada NPWP & ID TKU berhasil diunduh.');
  };

  const handlePreviewXml = () => {
    if (!dataset || !validation) return;
    const tin = validation.resolvedSellerTin ?? '';
    const xml = buildCoretaxXml(dataset, tin);
    setXmlPreview(xml);
    setCopied(false);
  };

  const handleDownloadXml = () => {
    if (!dataset || !validation) return;
    const hasCriticalErrors = validation.summary.errorCount > 0;
    if (hasCriticalErrors && !allowForceDownload) return;
    const tin = validation.resolvedSellerTin ?? '';
    const xml = buildCoretaxXml(dataset, tin);
    downloadXml(xml);
    setStatusMessage(
      hasCriticalErrors
        ? 'File XML uji coba (masih ada error kritis) berhasil diunduh dalam UTF-8 tanpa BOM.'
        : 'File XML (UTF-8 tanpa BOM) berhasil dibuat dan diunduh.',
    );
  };

  const handleCopyXml = async () => {
    if (!xmlPreview) return;
    try {
      await navigator.clipboard.writeText(xmlPreview);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = xmlPreview;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const autoTinPlaceholder =
    validation?.resolvedSellerTin && !sellerTinInput.trim()
      ? `Otomatis dari IDTKUPenjual: ${validation.resolvedSellerTin}`
      : 'Contoh: 0012345678901234 (opsional)';

  const hasErrors = (validation?.summary.errorCount ?? 0) > 0;
  const canDownloadXml = !hasErrors || allowForceDownload;

  return (
    <div className="space-y-5">
      {/* Navigasi 2 Tab Utama */}
      <div
        role="tablist"
        aria-label="Mode alat CekXML"
        className="inline-flex w-full flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          data-testid="tab-excel"
          aria-selected={activeTab === 'excel'}
          onClick={() => setActiveTab('excel')}
          className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition sm:flex-none ${
            activeTab === 'excel'
              ? 'bg-navy-900 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900'
          }`}
        >
          <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Konversi Excel → XML</span>
        </button>

        <button
          type="button"
          role="tab"
          data-testid="tab-xml"
          aria-selected={activeTab === 'xml'}
          onClick={() => setActiveTab('xml')}
          className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition sm:flex-none ${
            activeTab === 'xml'
              ? 'bg-navy-900 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900'
          }`}
        >
          <FileCode2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Validasi File .xml</span>
        </button>
      </div>

      {activeTab === 'xml' ? (
        <XmlValidatorTab />
      ) : (
        <div className="space-y-5">
          <UploadZone
            fileName={dataset?.fileName ?? null}
            errorMessage={loadError}
            onFileSelected={handleFileSelected}
            onDownloadTemplate={handleDownloadTemplate}
            onLoadSample={handleLoadSample}
          />

          {statusMessage && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
              <p>{statusMessage}</p>
            </div>
          )}

          {dataset && validation && (
            <div className="space-y-5">
              {/* Input Opsional TIN Penjual */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex sm:items-end sm:justify-between sm:gap-4">
                <div className="flex-1">
                  <label
                    htmlFor="seller-tin-input"
                    className="block text-sm font-semibold text-navy-900"
                  >
                    NPWP 16 Digit Penjual (<code className="text-xs">&lt;TIN&gt;</code>)
                  </label>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Opsional. Jika dikosongkan dan <code className="text-[11px]">IDTKUPenjual</code> 22 digit valid, otomatis diisi dari 16 digit pertamanya.
                  </p>
                </div>
                <div className="mt-2 sm:mt-0 sm:w-80">
                  <input
                    id="seller-tin-input"
                    data-testid="seller-tin-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={22}
                    value={sellerTinInput}
                    onChange={(e) => setSellerTinInput(e.target.value)}
                    placeholder={autoTinPlaceholder}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-navy-900 placeholder:font-sans placeholder:text-xs placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-700/20"
                  />
                </div>
              </div>

              <SummaryCards summary={validation.summary} />

              {/* Bar Aksi Validasi, Perbaikan Cepat & Ekspor */}
              <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-start lg:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoFix}
                    disabled={fixableCount === 0}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                  >
                    <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Perbaiki Otomatis (Karakter, Spasi &amp; Tanggal)
                      {fixableCount > 0 ? ` · ${fixableCount}` : ''}
                    </span>
                  </button>

                  {hasVat04Errors && (
                    <button
                      type="button"
                      onClick={handleRecalculateVat04}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-950 transition hover:bg-sky-100 sm:text-sm"
                    >
                      <Calculator className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Hitung Ulang PPN Kode 04</span>
                    </button>
                  )}

                  {hasOrphanErrors && (
                    <button
                      type="button"
                      onClick={handleRemoveOrphans}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-900 transition hover:bg-rose-100 sm:text-sm"
                    >
                      <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Hapus Baris Yatim</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleDownloadFixedExcel}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 transition hover:border-navy-700 hover:bg-slate-50 sm:text-sm"
                  >
                    <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Unduh Excel Perbaikan (.xlsx)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePreviewXml}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-navy-800 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 transition hover:bg-navy-50 sm:text-sm"
                  >
                    <Code2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Preview XML</span>
                  </button>
                </div>

                <div className="flex flex-col items-start gap-2 lg:max-w-xs lg:items-end">
                  <button
                    type="button"
                    onClick={handleDownloadXml}
                    disabled={!canDownloadXml}
                    className={`inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 lg:w-auto ${
                      hasErrors && allowForceDownload
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-emerald-700 hover:bg-emerald-800'
                    }`}
                  >
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Unduh File .xml (UTF-8 tanpa BOM)</span>
                  </button>

                  {hasErrors && (
                    <div className="space-y-1.5 text-left lg:text-right">
                      <p className="text-xs font-medium text-rose-700">
                        Perbaiki {validation.summary.errorCount} error kritis terlebih dahulu sebelum mengunduh.
                      </p>
                      <label className="inline-flex cursor-pointer items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-2 text-left text-xs text-amber-950">
                        <input
                          type="checkbox"
                          data-testid="force-download-checkbox"
                          checked={allowForceDownload}
                          onChange={(e) => setAllowForceDownload(e.target.checked)}
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-amber-600"
                        />
                        <span>
                          Saya paham masih ada error kritis dan tetap ingin mengunduh file .xml untuk uji coba
                        </span>
                      </label>
                    </div>
                  )}
                </div>
              </div>

              {/* Preview XML */}
              {xmlPreview !== null && (
                <div className="overflow-hidden rounded-2xl border border-slate-300 bg-navy-950 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/80 bg-navy-900 px-4 py-3 text-white">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Code2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      <span>Preview XML Coretax (UTF-8 tanpa BOM)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyXml}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                            <span>Tersalin!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setXmlPreview(null)}
                        aria-label="Tutup preview XML"
                        className="inline-flex cursor-pointer items-center justify-center rounded-md bg-white/10 p-1.5 text-slate-200 transition hover:bg-white/20"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {hasErrors && (
                    <div className="border-b border-amber-500/40 bg-amber-950/70 px-4 py-2 text-xs text-amber-100">
                      Peringatan: masih terdapat {validation.summary.errorCount} error kritis. Preview ini hanya untuk inspeksi — selesaikan semua error sebelum impor ke Coretax.
                    </div>
                  )}

                  <pre
                    data-testid="xml-preview"
                    className="max-h-[420px] overflow-auto p-4 font-mono text-xs leading-relaxed text-emerald-100"
                  >
                    {xmlPreview}
                  </pre>
                </div>
              )}

              <IssueTable
                issues={validation.issues}
                filter={filter}
                onFilterChange={setFilter}
                onEditCell={handleEditCell}
                getRawCellValue={getRawCellValue}
              />

              <PartnerCards />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
