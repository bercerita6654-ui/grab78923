import { useEffect, useState } from 'react';
import { X, RotateCcw, Loader2, Image as ImageIcon } from 'lucide-react';
import type {
  ComputedProductRow,
  ItemOverride,
  ProductPhotoEntry,
} from '../types/pricing';
import { formatPercent, formatRupiah } from '../lib/pricing';
import { columnIndexToLetter } from '../lib/sheetsApi';
import { ProductThumbnail } from './ProductThumbnail';

interface ProductDetailDrawerProps {
  row: ComputedProductRow;
  headers: string[];
  onSaveOverride: (rowKey: string, override: ItemOverride | null) => void;
  onToggleGrabUploaded?: (row: ComputedProductRow, nextChecked: boolean) => void;
  isSavingGrab?: boolean;
  hasPhoto?: boolean;
  photo?: ProductPhotoEntry | null;
  accessToken?: string | null;
  onOpenPhoto?: (row: ComputedProductRow) => void;
  onClose: () => void;
}

export function ProductDetailDrawer({
  row,
  headers,
  onSaveOverride,
  onToggleGrabUploaded,
  isSavingGrab = false,
  hasPhoto = false,
  photo = null,
  accessToken = null,
  onOpenPhoto,
  onClose,
}: ProductDetailDrawerProps) {
  const [overrideMode, setOverrideMode] = useState<'price' | 'percent'>(
    row.override?.mode || 'price'
  );
  const [overrideValue, setOverrideValue] = useState<string>(
    row.override
      ? String(row.override.value)
      : row.recommendedPrice > 0
      ? String(Math.round(row.recommendedPrice))
      : ''
  );

  useEffect(() => {
    setOverrideMode(row.override?.mode || 'price');
    setOverrideValue(
      row.override
        ? String(row.override.value)
        : row.recommendedPrice > 0
        ? String(Math.round(row.recommendedPrice))
        : ''
    );
  }, [row.rowKey, row.override, row.recommendedPrice]);

  const handleApplyOverride = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(overrideValue.replace(/[^\d.-]/g, ''));
    if (!Number.isFinite(numeric) || numeric < 0) return;
    onSaveOverride(row.rowKey, { mode: overrideMode, value: numeric });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md bg-white border-l border-slate-200 h-full flex flex-col shadow-xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div className="flex items-start gap-3 min-w-0">
            {onOpenPhoto && (
              <button
                type="button"
                onClick={() => onOpenPhoto(row)}
                aria-label="Lihat foto produk"
                className="shrink-0 mt-0.5 cursor-pointer"
              >
                <ProductThumbnail
                  photo={photo}
                  accessToken={accessToken}
                  alt={row.name}
                  sizeClass="w-14 h-14"
                />
              </button>
            )}
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500 font-mono">
                {row.sheetTitle} · Baris {row.sheetRowNumber}
                {row.sku ? ` · ${row.sku}` : ''}
              </div>
              <h2 className="text-base font-semibold text-slate-900 mt-0.5 break-words leading-snug">
                {row.name}
              </h2>
              {(row.category || row.brand || row.unit) && (
                <div className="text-xs text-slate-500 mt-0.5">
                  {[row.category, row.brand, row.unit].filter(Boolean).join(' · ')}
                </div>
              )}
              {onOpenPhoto && (
                <button
                  type="button"
                  onClick={() => onOpenPhoto(row)}
                  className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-700 hover:text-teal-800 hover:underline"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  {hasPhoto ? 'Perbesar Foto' : 'Cek Foto Produk'}
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Primary Price Summary */}
          <div className="grid grid-cols-2 gap-4 pb-5 border-b border-slate-100">
            <div>
              <div className="text-[11px] text-slate-500">
                Harga Jual Final{row.unit ? ` / ${row.unit}` : ''}
              </div>
              <div className="text-xl font-semibold font-mono tabular-nums text-teal-800 mt-0.5">
                {formatRupiah(row.finalPrice)}
              </div>
              {row.unit && (
                <div className="text-[11px] text-cyan-800 mt-0.5">
                  Satuan: <strong className="font-medium">{row.unit}</strong>
                </div>
              )}
              {row.hasOverride && (
                <div className="text-[11px] text-amber-700 mt-0.5">
                  Override manual aktif
                </div>
              )}
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Laba & Margin Bersih</div>
              <div
                className={`text-xl font-semibold font-mono tabular-nums mt-0.5 ${
                  row.netProfit < 0 ? 'text-rose-700' : 'text-slate-900'
                }`}
              >
                {formatPercent(row.netMarginPercent)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-600 mt-0.5">
                {formatRupiah(row.netProfit)} / unit
              </div>
            </div>
          </div>

          {/* Grab Upload Checklist (Column T) */}
          {onToggleGrabUploaded && (
            <label
              className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg border cursor-pointer transition-colors ${
                row.grabUploaded
                  ? 'bg-green-50 border-green-200 text-green-900'
                  : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100/70'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold">
                  Sudah di-upload di Grab
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Otomatis terchecklist di sheet {row.sheetTitle} kolom T (sel T{row.sheetRowNumber})
                </div>
              </div>
              <div className="shrink-0 flex items-center">
                {isSavingGrab ? (
                  <Loader2 className="w-4 h-4 animate-spin text-green-700" />
                ) : (
                  <input
                    type="checkbox"
                    checked={row.grabUploaded}
                    onChange={(e) => onToggleGrabUploaded(row, e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-green-700 accent-green-700 cursor-pointer"
                  />
                )}
              </div>
            </label>
          )}

          {/* Sheet Tier Prices Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 pb-5 border-b border-slate-100 text-xs">
            <div>
              <div className="text-[11px] text-slate-500">Unit (Kolom D)</div>
              <div className="font-medium text-cyan-900 mt-0.5">
                {row.unit || '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">HPP Akhir</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {formatRupiah(row.baseCost)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Partai</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {formatRupiah(row.partaiPrice)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Grosir</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {formatRupiah(row.grosirPrice)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Eceran</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {formatRupiah(row.eceranPrice)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Qty</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {row.stock !== null && Number.isFinite(row.stock)
                  ? new Intl.NumberFormat('id-ID').format(row.stock)
                  : '—'}
              </div>
            </div>
          </div>

          {/* Calculation Breakdown */}
          <div className="space-y-2.5 pb-5 border-b border-slate-100">
            <h3 className="text-xs font-semibold text-slate-900">Rincian Perhitungan</h3>
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">HPP Akhir</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatRupiah(row.baseCost)}
                </span>
              </div>
              {row.rowExtraCost > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Biaya Tambahan Baris</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    + {formatRupiah(row.rowExtraCost)}
                  </span>
                </div>
              )}
              {row.outletExtraCost > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Biaya Packing per Item</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    + {formatRupiah(row.outletExtraCost)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 font-medium">
                <span className="text-slate-800">Modal Efektif</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatRupiah(row.effectiveCost)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-600">
                  Target {row.formulaModeUsed === 'markup' ? 'Markup' : 'Gross Margin'} ({formatPercent(row.targetPercentUsed, 1)})
                </span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatRupiah(row.priceBeforeFees)}
                </span>
              </div>
              {row.isFlooredByEceran && (
                <div className="flex items-center justify-between text-amber-800 bg-amber-50 rounded px-2 py-1">
                  <span>Batas Min. Bersih (Eceran)</span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatRupiah(row.requiredNetBeforeFee)}
                  </span>
                </div>
              )}
              {row.adminFeeAmount > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">
                    Biaya Admin Grab ({formatPercent(row.adminFeePercentUsed, 1)})
                  </span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {formatRupiah(row.adminFeeAmount)}
                  </span>
                </div>
              )}
              {row.promoFeeAmount > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">
                    Biaya Promosi ({formatPercent(row.promoFeePercentUsed, 1)})
                  </span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {formatRupiah(row.promoFeeAmount)}
                  </span>
                </div>
              )}
              {row.taxAmount > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Komponen Pajak / PPN</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {formatRupiah(row.taxAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                <span className="text-slate-600">Rekomendasi Rumus (dibulatkan)</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {formatRupiah(row.recommendedPrice)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Harga Jual Saat Ini di Sheet</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatRupiah(row.currentPrice)}
                </span>
              </div>
              {row.deltaVsCurrent !== null && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Selisih vs Saat Ini</span>
                  <span
                    className={`font-mono tabular-nums font-medium ${
                      row.deltaVsCurrent > 0
                        ? 'text-emerald-700'
                        : row.deltaVsCurrent < 0
                        ? 'text-rose-700'
                        : 'text-slate-700'
                    }`}
                  >
                    {row.deltaVsCurrent > 0 ? '+' : ''}
                    {formatRupiah(row.deltaVsCurrent)} ({formatPercent(row.deltaPercent)})
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Override form */}
          <form onSubmit={handleApplyOverride} className="space-y-3 pb-5 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">Override Harga Produk</h3>
              {row.hasOverride && (
                <button
                  type="button"
                  onClick={() => onSaveOverride(row.rowKey, null)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
                >
                  <RotateCcw className="w-3 h-3" />
                  Kembali ke rumus
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setOverrideMode('price');
                  setOverrideValue(String(Math.round(row.finalPrice)));
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  overrideMode === 'price'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Harga Tetap (Rp)
              </button>
              <button
                type="button"
                onClick={() => {
                  setOverrideMode('percent');
                  setOverrideValue(String(row.targetPercentUsed));
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  overrideMode === 'percent'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Target Khusus (%)
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="any"
                min="0"
                value={overrideValue}
                onChange={(e) => setOverrideValue(e.target.value)}
                placeholder={overrideMode === 'price' ? 'Contoh: 25000' : 'Contoh: 35'}
                className="flex-1 text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap"
              >
                Simpan Override
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Override tersimpan di perangkat ini dan ikut digunakan saat Anda memperbarui harga ke Google Sheets.
            </p>
          </form>

          {/* Raw Google Sheet Columns */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-900">
              Data Asli Baris Spreadsheet
            </h3>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {headers.map((h, idx) => {
                const cellVal = row.rawCells[idx];
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-4 px-3 py-2 text-xs"
                  >
                    <span className="text-slate-500 truncate">
                      <span className="font-mono text-[10px] text-slate-400 mr-1.5">
                        {columnIndexToLetter(idx)}
                      </span>
                      {h}
                    </span>
                    <span className="font-mono text-slate-800 text-right truncate max-w-[180px]">
                      {cellVal !== null && cellVal !== undefined && String(cellVal) !== ''
                        ? String(cellVal)
                        : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
