import { useState } from 'react';
import { X, ExternalLink } from 'lucide-react';
import { DEFAULT_SPREADSHEET_ID, SyncIntervalOption } from '../types/pricing';
import { extractSpreadsheetId } from '../lib/sheetsApi';

interface SyncSettingsModalProps {
  spreadsheetId: string;
  autoSyncIntervalSec: SyncIntervalOption;
  onSave: (nextSpreadsheetId: string, nextInterval: SyncIntervalOption) => void;
  onClose: () => void;
}

const INTERVAL_OPTIONS: { value: SyncIntervalOption; label: string }[] = [
  { value: 0, label: 'Manual saja (tanpa auto-sync)' },
  { value: 30, label: 'Setiap 30 detik' },
  { value: 60, label: 'Setiap 1 menit' },
  { value: 300, label: 'Setiap 5 menit' },
  { value: 900, label: 'Setiap 15 menit' },
];

export function SyncSettingsModal({
  spreadsheetId,
  autoSyncIntervalSec,
  onSave,
  onClose,
}: SyncSettingsModalProps) {
  const [urlOrId, setUrlOrId] = useState(
    `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`
  );
  const [interval, setInterval] = useState<SyncIntervalOption>(autoSyncIntervalSec);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const extracted = extractSpreadsheetId(urlOrId);
    if (!extracted) {
      setError('Masukkan URL Google Sheets atau ID spreadsheet yang valid.');
      return;
    }
    setError(null);
    onSave(extracted, interval);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sync-modal-title"
        className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="sync-modal-title" className="text-base font-semibold text-slate-900">
              Pengaturan Sinkronisasi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Konfigurasi sumber Google Sheets dan frekuensi pembaruan otomatis.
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

        <div className="px-6 py-5 space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="sheet-url" className="block text-xs font-medium text-slate-800">
              URL atau ID Google Sheets
            </label>
            <input
              id="sheet-url"
              type="text"
              value={urlOrId}
              onChange={(e) => {
                setUrlOrId(e.target.value);
                setError(null);
              }}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="w-full text-xs font-mono border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
            {error && <p className="text-xs text-rose-600">{error}</p>}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setUrlOrId(
                    `https://docs.google.com/spreadsheets/d/${DEFAULT_SPREADSHEET_ID}/edit`
                  );
                  setError(null);
                }}
                className="text-[11px] font-medium text-teal-700 hover:underline"
              >
                Gunakan spreadsheet default
              </button>
              <a
                href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900"
              >
                Buka di tab baru
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sync-interval" className="block text-xs font-medium text-slate-800">
              Interval Sinkronisasi Otomatis
            </label>
            <select
              id="sync-interval"
              value={interval}
              onChange={(e) => setInterval(Number(e.target.value) as SyncIntervalOption)}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            >
              {INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Aplikasi akan otomatis menarik perubahan terbaru dari sheet Pusat, TRK, dan SDK selama tab browser aktif.
            </p>
          </div>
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
            type="submit"
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
          >
            Simpan & Sinkronkan
          </button>
        </div>
      </form>
    </div>
  );
}
