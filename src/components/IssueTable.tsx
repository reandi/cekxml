import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Pencil,
  X,
  XCircle,
} from 'lucide-react';
import { DETAIL_COLUMNS, FAKTUR_COLUMNS } from '../config/coretaxSchema';
import type { Issue } from '../lib/validator';

export type IssueFilter = 'all' | 'error' | 'warning';

const FAKTUR_COL_SET = new Set(FAKTUR_COLUMNS.map((c) => c.key));
const DETAIL_COL_SET = new Set(DETAIL_COLUMNS.map((c) => c.key));

interface IssueTableProps {
  issues: Issue[];
  filter: IssueFilter;
  onFilterChange: (next: IssueFilter) => void;
  onEditCell?: (
    sheet: 'Faktur' | 'DetailFaktur',
    excelRow: number,
    column: string,
    nextValue: string,
  ) => void;
  getRawCellValue?: (
    sheet: 'Faktur' | 'DetailFaktur',
    excelRow: number,
    column: string,
  ) => string | undefined;
}

function isEditableCell(issue: Issue): issue is Issue & { sheet: 'Faktur' | 'DetailFaktur'; excelRow: number } {
  if (issue.excelRow === null || issue.excelRow < 2) return false;
  if (issue.code === 'E_MISSING_COLUMN') return false;
  if (issue.sheet === 'Faktur') return FAKTUR_COL_SET.has(issue.column);
  if (issue.sheet === 'DetailFaktur') return DETAIL_COL_SET.has(issue.column);
  return false;
}

export function IssueTable({
  issues,
  filter,
  onFilterChange,
  onEditCell,
  getRawCellValue,
}: IssueTableProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftValue, setDraftValue] = useState('');

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  const filtered = issues.filter((issue) => {
    if (filter === 'error') return issue.severity === 'error';
    if (filter === 'warning') return issue.severity === 'warning';
    return true;
  });

  const startEdit = (issue: Issue) => {
    if (!isEditableCell(issue)) return;
    const raw = getRawCellValue?.(issue.sheet, issue.excelRow, issue.column);
    setEditingId(issue.id);
    setDraftValue(raw !== undefined ? raw : issue.value);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraftValue('');
  };

  const commitEdit = (issue: Issue) => {
    if (!onEditCell || !isEditableCell(issue)) return;
    onEditCell(issue.sheet, issue.excelRow, issue.column, draftValue);
    setEditingId(null);
    setDraftValue('');
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-base font-semibold text-navy-900">
          Inspeksi Validasi ({filtered.length})
        </h3>
        <div
          role="tablist"
          aria-label="Filter hasil validasi"
          className="inline-flex flex-wrap gap-1.5 rounded-lg bg-slate-100 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => onFilterChange('all')}
            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              filter === 'all'
                ? 'bg-white text-navy-900 shadow-sm'
                : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            Semua ({issues.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'error'}
            onClick={() => onFilterChange('error')}
            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              filter === 'error'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-rose-700 hover:bg-rose-50'
            }`}
          >
            Hanya Error ({errorCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'warning'}
            onClick={() => onFilterChange('warning')}
            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              filter === 'warning'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-amber-800 hover:bg-amber-50'
            }`}
          >
            Peringatan ({warningCount})
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-600" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-navy-900">
            {issues.length === 0
              ? 'Tidak ada masalah ditemukan! Data siap digunakan.'
              : 'Tidak ada item untuk filter yang dipilih.'}
          </p>
        </div>
      ) : (
        <div className="max-w-full overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">Status</th>
                <th className="px-3 py-3">Sheet</th>
                <th className="px-3 py-3">Baris</th>
                <th className="px-3 py-3">Kolom</th>
                <th className="px-3 py-3">Nilai</th>
                <th className="px-4 py-3">Pesan &amp; Saran</th>
                <th className="px-3 py-3">Panduan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((issue) => {
                const isError = issue.severity === 'error';
                const canEdit = Boolean(onEditCell) && isEditableCell(issue);
                const isEditing = editingId === issue.id;

                return (
                  <tr
                    key={issue.id}
                    data-issue-code={issue.code}
                    data-issue-column={issue.column}
                    className={isError ? 'bg-rose-50/30' : 'bg-amber-50/20'}
                  >
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                          isError
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {isError ? (
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {isError ? 'Error' : 'Peringatan'}
                      </span>
                      <div className="mt-1 font-mono text-[11px] text-slate-500">
                        {issue.code}
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top whitespace-nowrap font-medium text-slate-700">
                      {issue.sheet}
                    </td>
                    <td className="px-3 py-3 align-top whitespace-nowrap tabular-nums text-slate-700">
                      {issue.excelRow ?? '-'}
                    </td>
                    <td className="px-3 py-3 align-top whitespace-nowrap font-mono text-xs text-navy-900">
                      {issue.column}
                    </td>
                    <td className="max-w-[240px] px-3 py-3 align-top">
                      {isEditing ? (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            data-testid="inline-edit-input"
                            aria-label={`Edit nilai ${issue.column} baris ${issue.excelRow}`}
                            value={draftValue}
                            onChange={(e) => setDraftValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitEdit(issue);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                cancelEdit();
                              }
                            }}
                            autoFocus
                            className="w-full min-w-[180px] rounded-md border border-navy-700 bg-white px-2 py-1 font-mono text-xs text-navy-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-navy-700/20"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => commitEdit(issue)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-emerald-800"
                            >
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>Simpan</span>
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                              <span>Batal</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col items-start gap-1.5">
                          <code className="block max-w-full break-all rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">
                            {issue.value || '(kosong)'}
                          </code>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => startEdit(issue)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-navy-700/30 bg-navy-50 px-2 py-0.5 text-[11px] font-semibold text-navy-900 transition hover:border-navy-700 hover:bg-navy-100"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="max-w-[320px] px-4 py-3 align-top">
                      <p className="font-medium text-slate-900">{issue.message}</p>
                      <p className="mt-0.5 text-xs text-slate-600">{issue.hint}</p>
                    </td>
                    <td className="px-3 py-3 align-top whitespace-nowrap">
                      {issue.guideSlug ? (
                        <a
                          href={`/panduan/${issue.guideSlug}/`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-navy-800 hover:border-navy-700 hover:bg-navy-50"
                        >
                          <BookOpen className="h-3 w-3" aria-hidden="true" />
                          <span>Panduan</span>
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
