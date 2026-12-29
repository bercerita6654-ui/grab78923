import { useMemo, useState } from 'react';
import { X, Wand2 } from 'lucide-react';
import type {
  ColumnMapping,
  ColumnRole,
  SheetParseConfig,
  SheetRawData,
} from '../types/pricing';
import { autoDetectColumnMapping, extractHeaders } from '../lib/sheetParser';
import { columnIndexToLetter } from '../lib/sheetsApi';

interface ColumnMappingModalProps {
  raw: SheetRawData;
  currentConfig: SheetParseConfig;
  onSave: (config: SheetParseConfig) => void;
  onClose: () => void;
}

const ROLE_LABELS: { role: ColumnRole; label: string; hint: string; required?: boolean }[] = [
  { role: 'name', label: 'Nama Produk', hint: 'Nama barang / menu / item', required: true },
  { role: 'baseCost', label: 'HPP Akhir', hint: 'Biaya pokok akhir untuk kalkulasi', required: true },
  { role: 'partaiPrice', label: 'Partai', hint: 'Harga jual partai dari sheet' },
  { role: 'grosirPrice', label: 'Grosir', hint: 'Harga jual grosir dari sheet' },
  { role: 'eceranPrice', label: 'Eceran', hint: 'Harga jual eceran dari sheet' },
  { role: 'stock', label: 'Qty', hint: 'Jumlah / stok barang dari sheet' },
  { role: 'currentPrice', label: 'Harga Jual Pembanding', hint: 'Opsional (default ikut Eceran)' },
  { role: 'extraCost', label: 'Biaya Tambahan Baris', hint: 'Ongkir / packing per baris' },
  { role: 'sku', label: 'Kode / SKU', hint: 'Mencocokkan produk antar outlet' },
  { role: 'category', label: 'Kategori', hint: 'Untuk filter berdasarkan kategori' },
  { role: 'brand', label: 'Merk / Brand', hint: 'Untuk filter berdasarkan merk' },
  { role: 'unit', label: 'Unit / Satuan', hint: 'Default kolom ke-4 (D) — satuan harga' },
  { role: 'targetMargin', label: 'Margin / Markup Khusus Baris', hint: 'Opsional bila ada di sheet (%)' },
];

export function ColumnMappingModal({
  raw,
  currentConfig,
  onSave,
  onClose,
}: ColumnMappingModalProps) {
  const [headerRowIndex, setHeaderRowIndex] = useState(currentConfig.headerRowIndex);
  const [mapping, setMapping] = useState<ColumnMapping>({ ...currentConfig.mapping });

  const maxHeaderRow = Math.min(Math.max(raw.rows.length - 1, 0), 20);
  const headers = useMemo(
    () => extractHeaders(raw, headerRowIndex),
    [raw, headerRowIndex]
  );

  const sampleRows = useMemo(
    () => raw.rows.slice(headerRowIndex + 1, headerRowIndex + 4),
    [raw, headerRowIndex]
  );

  const handleAutoDetect = () => {
    setMapping(autoDetectColumnMapping(headers));
  };

  const handleHeaderRowChange = (nextIdx: number) => {
    setHeaderRowIndex(nextIdx);
    const nextHeaders = extractHeaders(raw, nextIdx);
    setMapping(autoDetectColumnMapping(nextHeaders));
  };

  const handleSelectRole = (role: ColumnRole, value: string) => {
    setMapping((prev) => {
      const next = { ...prev };
      if (value === '') {
        delete next[role];
      } else {
        next[role] = Number(value);
      }
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mapping-modal-title"
        className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl shadow-xl flex flex-col max-h-[88vh]"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="mapping-modal-title" className="text-base font-semibold text-slate-900">
              Pemetaan Kolom · {raw.title}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sesuaikan baris header dan kolom spreadsheet agar rumus harga jual membaca angka yang tepat.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-6">
          {/* Header row selector */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <label htmlFor="header-row-input" className="text-xs font-medium text-slate-700">
                Baris Header di Sheet
              </label>
              <select
                id="header-row-input"
                value={headerRowIndex}
                onChange={(e) => handleHeaderRowChange(Number(e.target.value))}
                className="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              >
                {Array.from({ length: maxHeaderRow + 1 }).map((_, idx) => (
                  <option key={idx} value={idx}>
                    Baris {idx + 1}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleAutoDetect}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50/50 hover:bg-teal-50 transition-colors"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Deteksi Otomatis
            </button>
          </div>

          {/* Role mappings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ROLE_LABELS.map(({ role, label, hint, required }) => {
              const selectedVal = mapping[role] !== undefined ? String(mapping[role]) : '';
              return (
                <div key={role} className="space-y-1">
                  <label className="flex items-center justify-between text-xs font-medium text-slate-800">
                    <span>
                      {label}
                      {required && <span className="text-rose-600 ml-0.5">*</span>}
                    </span>
                    <span className="text-[11px] font-normal text-slate-400">{hint}</span>
                  </label>
                  <select
                    value={selectedVal}
                    onChange={(e) => handleSelectRole(role, e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  >
                    <option value="">— Tidak dipetakan —</option>
                    {headers.map((header, idx) => (
                      <option key={idx} value={idx}>
                        [{columnIndexToLetter(idx)}] {header}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>

          {/* Raw sample preview */}
          {sampleRows.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-700">
                Pratinjau Data Asli (Baris {headerRowIndex + 2}–{headerRowIndex + 1 + sampleRows.length})
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      {headers.map((h, i) => (
                        <th key={i} className="px-3 py-2 font-medium text-slate-600 whitespace-nowrap">
                          <span className="font-mono text-[10px] text-slate-400 mr-1">
                            {columnIndexToLetter(i)}
                          </span>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sampleRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50/70">
                        {headers.map((_, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-3 py-1.5 text-slate-700 whitespace-nowrap max-w-[180px] truncate font-mono text-[11px]"
                          >
                            {row[cIdx] !== null && row[cIdx] !== undefined ? String(row[cIdx]) : '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-200 bg-slate-50/60 rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              onSave({ headerRowIndex, mapping });
              onClose();
            }}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
          >
            Terapkan Pemetaan
          </button>
        </div>
      </div>
    </div>
  );
}
