import React, { useRef, useState } from 'react';
import { Download, FileSpreadsheet, FlaskConical, Upload } from 'lucide-react';

interface UploadZoneProps {
  fileName: string | null;
  errorMessage: string | null;
  onFileSelected: (file: File) => void;
  onDownloadTemplate: () => void;
  onLoadSample: () => void;
}

export function UploadZone({
  fileName,
  errorMessage,
  onFileSelected,
  onDownloadTemplate,
  onLoadSample,
}: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFileSelected(file);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative rounded-xl border-2 border-dashed p-6 text-center transition-colors sm:p-8 ${
          isDragging
            ? 'border-emerald-500 bg-emerald-50/60'
            : 'border-slate-300 bg-slate-50/70 hover:border-navy-700 hover:bg-navy-50/40'
        }`}
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-navy-900 text-white shadow-sm">
          <Upload className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-base font-semibold text-navy-900 sm:text-lg">
          Pilih atau seret file Excel Faktur Pajak (.xlsx / .xls)
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          File diproses 100% di memori browser Anda — tidak pernah dikirim ke server mana pun.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <label
            htmlFor="cekxml-file-input"
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-navy-800 focus-within:ring-2 focus-within:ring-navy-700 focus-within:ring-offset-2"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>Pilih File Excel</span>
            <input
              ref={inputRef}
              id="cekxml-file-input"
              data-testid="file-input"
              type="file"
              accept=".xlsx,.xls"
              onChange={handleInputChange}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={onDownloadTemplate}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-navy-900 shadow-sm transition hover:border-navy-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Unduh Template Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 shadow-sm transition hover:bg-amber-100"
          >
            <FlaskConical className="h-4 w-4" aria-hidden="true" />
            <span>Muat Data Contoh (Ada Error)</span>
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          Format 2 sheet: <code className="rounded bg-slate-200/80 px-1 py-0.5 text-slate-800">Faktur</code> &amp;{' '}
          <code className="rounded bg-slate-200/80 px-1 py-0.5 text-slate-800">DetailFaktur</code> · Maks. 10 MB
        </p>

        {fileName && (
          <div className="mt-4 inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
            <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Aktif: {fileName}</span>
          </div>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {errorMessage}
        </div>
      )}
    </div>
  );
}
