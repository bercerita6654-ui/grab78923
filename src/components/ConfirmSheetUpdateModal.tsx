import { useMemo, useState } from 'react';
import { X, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ComputedProductRow, SheetParseConfig } from '../types/pricing';
import { columnIndexToLetter } from '../lib/sheetsApi';
import { formatRupiah } from '../lib/pricing';

interface ConfirmSheetUpdateModalProps {
  spreadsheetTitle: string;
  sheetTitle: string;
  headers: string[];
  parseConfig: SheetParseConfig;
  rows: ComputedProductRow[];
  isUpdating: boolean;
  onConfirm: (targetColIndex: number, isNewColumn: boolean, newHeaderName: string) => void;
  onClose: () => void;
}

export function ConfirmSheetUpdateModal({
  spreadsheetTitle,
  sheetTitle,
  headers,
  parseConfig,
  rows,
  isUpdating,
  onConfirm,
  onClose,
}: ConfirmSheetUpdateModalProps) {
  const defaultExistingCol = parseConfig.mapping.currentPrice;
  const newColIdx = headers.length;
  const [targetSelection, setTargetSelection] = useState<string>(
    defaultExistingCol !== undefined ? String(defaultExistingCol) : 'new'
  );
  const [newHeaderName, setNewHeaderName] = useState('Rekomendasi Harga Jual');

  const isNewColumn = targetSelection === 'new';
  const targetColIndex = isNewColumn ? newColIdx : Number(targetSelection);
  const validRows = useMemo(
    () => rows.filter((r) => r.finalPrice > 0),
    [rows]
  );

  const previewRows = validRows.slice(0, 8);
  const targetHeaderLabel = isNewColumn
    ? newHeaderName.trim() || 'Rekomendasi Harga Jual'
    : headers[targetColIndex] || `Kolom ${columnIndexToLetter(targetColIndex)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-update-title"
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl flex flex-col max-h-[88vh]"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <div>
              <h2 id="confirm-update-title" className="text-base font-semibold text-slate-900">
                Konfirmasi Pembaruan Google Sheets
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {spreadsheetTitle} · Sheet <strong className="text-slate-800">{sheetTitle}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isUpdating}
            aria-label="Tutup"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-5">
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-900 leading-relaxed">
            Tindakan ini akan menulis langsung <strong>{validRows.length} nilai harga jual</strong> ke kolom{' '}
            <strong className="font-mono">{columnIndexToLetter(targetColIndex)}</strong> ({targetHeaderLabel}) pada sheet{' '}
            <strong>{sheetTitle}</strong>. Pastikan pilihan kolom sudah benar sebelum melanjutkan.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="target-col-select" className="block text-xs font-medium text-slate-800">
                Kolom Tujuan
              </label>
              <select
                id="target-col-select"
                value={targetSelection}
                onChange={(e) => setTargetSelection(e.target.value)}
                disabled={isUpdating}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              >
                <option value="new">
                  + Buat kolom baru di [{columnIndexToLetter(newColIdx)}]
                </option>
                {headers.map((h, idx) => (
                  <option key={idx} value={idx}>
                    Timpa kolom [{columnIndexToLetter(idx)}] {h}
                  </option>
                ))}
              </select>
            </div>

            {isNewColumn && (
              <div className="space-y-1.5">
                <label htmlFor="new-header-name" className="block text-xs font-medium text-slate-800">
                  Nama Header Kolom Baru
                </label>
                <input
                  id="new-header-name"
                  type="text"
                  value={newHeaderName}
                  onChange={(e) => setNewHeaderName(e.target.value)}
                  disabled={isUpdating}
                  placeholder="Rekomendasi Harga Jual"
                  className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
            )}
          </div>

          {/* Preview table */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-700">
              Pratinjau Perubahan ({previewRows.length} dari {validRows.length} produk)
            </div>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 font-medium text-slate-600">Sel</th>
                    <th className="px-3 py-2 font-medium text-slate-600">Produk</th>
                    <th className="px-3 py-2 font-medium text-slate-600 text-right">Nilai Lama</th>
                    <th className="px-3 py-2 font-medium text-slate-600 text-right">Nilai Baru</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewRows.map((r) => {
                    const oldVal = isNewColumn ? '—' : r.rawCells[targetColIndex] ?? '—';
                    return (
                      <tr key={r.rowKey}>
                        <td className="px-3 py-1.5 font-mono text-[11px] text-slate-500">
                          {columnIndexToLetter(targetColIndex)}
                          {r.sheetRowNumber}
                        </td>
                        <td className="px-3 py-1.5 text-slate-800 max-w-[200px] truncate">
                          {r.name}
                        </td>
                        <td className="px-3 py-1.5 font-mono tabular-nums text-right text-slate-500">
                          {typeof oldVal === 'number' ? formatRupiah(oldVal) : String(oldVal)}
                        </td>
                        <td className="px-3 py-1.5 font-mono tabular-nums text-right font-semibold text-teal-800">
                          {formatRupiah(r.finalPrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-200 bg-slate-50/60 rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            disabled={isUpdating}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => onConfirm(targetColIndex, isNewColumn, targetHeaderLabel)}
            disabled={isUpdating || validRows.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {isUpdating ? 'Menyimpan…' : `Konfirmasi & Perbarui ${validRows.length} Baris`}
          </button>
        </div>
      </div>
    </div>
  );
}
