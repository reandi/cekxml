import { AlertCircle, Banknote, FileText, ListChecks } from 'lucide-react';
import type { ValidationSummary } from '../lib/validator';

interface SummaryCardsProps {
  summary: ValidationSummary;
}

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function SummaryCards({ summary }: SummaryCardsProps) {
  const hasError = summary.errorCount > 0;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
      <div
        data-testid="card-faktur"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600 sm:text-sm">Total Faktur</span>
          <FileText className="h-4 w-4 shrink-0 text-navy-700" aria-hidden="true" />
        </div>
        <p className="mt-2 text-2xl font-bold tracking-tight text-navy-900 tabular-nums">
          {summary.totalFaktur}
        </p>
      </div>

      <div
        data-testid="card-detail"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600 sm:text-sm">Total Detail</span>
          <ListChecks className="h-4 w-4 shrink-0 text-navy-700" aria-hidden="true" />
        </div>
        <p className="mt-2 text-2xl font-bold tracking-tight text-navy-900 tabular-nums">
          {summary.totalDetail}
        </p>
      </div>

      <div
        data-testid="card-errors"
        className={`rounded-xl border p-4 shadow-sm ${
          hasError
            ? 'border-rose-200 bg-rose-50/70'
            : 'border-emerald-200 bg-emerald-50/70'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-xs font-medium sm:text-sm ${
              hasError ? 'text-rose-800' : 'text-emerald-800'
            }`}
          >
            Error Kritis
          </span>
          <AlertCircle
            className={`h-4 w-4 shrink-0 ${
              hasError ? 'text-rose-600' : 'text-emerald-600'
            }`}
            aria-hidden="true"
          />
        </div>
        <p
          className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${
            hasError ? 'text-rose-700' : 'text-emerald-700'
          }`}
        >
          {summary.errorCount}
        </p>
        {summary.warningCount > 0 && (
          <p className="mt-0.5 text-xs text-amber-800">{summary.warningCount} peringatan</p>
        )}
      </div>

      <div
        data-testid="card-ppn"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600 sm:text-sm">Total PPN (Rp)</span>
          <Banknote className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
        </div>
        <p className="mt-2 truncate text-lg font-bold tracking-tight text-navy-900 tabular-nums sm:text-xl">
          {idrFormatter.format(summary.totalPPN)}
        </p>
      </div>
    </div>
  );
}
