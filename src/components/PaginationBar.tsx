import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationBarProps {
  currentPage: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  itemLabel?: string;
}

const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;

function getPageNumbers(currentPage: number, totalPages: number): (number | 'ellipsis')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: (number | 'ellipsis')[] = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) {
    pages.push('ellipsis');
  }
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }
  if (end < totalPages - 1) {
    pages.push('ellipsis');
  }
  pages.push(totalPages);

  return pages;
}

export function PaginationBar({
  currentPage,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'produk',
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, totalItems);
  const pageNumbers = getPageNumbers(safePage, totalPages);

  return (
    <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
      {/* Left: Range summary + page size selector */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="tabular-nums">
          Menampilkan <strong className="font-semibold text-slate-900">{startIndex}–{endIndex}</strong> dari{' '}
          <strong className="font-semibold text-slate-900">{totalItems}</strong> {itemLabel}
        </span>
        <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
          ·
        </span>
        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
          <span>Baris per halaman:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Math.min(100, Number(e.target.value)))}
            className="text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Right: Prev / Page Numbers / Next */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Sebelumnya
        </button>

        {totalPages > 1 && (
          <div className="hidden sm:flex items-center gap-1 mx-1">
            {pageNumbers.map((p, idx) =>
              p === 'ellipsis' ? (
                <span key={`e-${idx}`} className="px-1.5 text-slate-400 select-none">
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => onPageChange(p)}
                  aria-current={p === safePage ? 'page' : undefined}
                  className={`min-w-[30px] h-[30px] px-2 text-xs font-mono tabular-nums rounded-md transition-colors ${
                    p === safePage
                      ? 'bg-teal-700 text-white font-semibold'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {p}
                </button>
              )
            )}
          </div>
        )}

        <span className="sm:hidden px-2 font-mono tabular-nums text-[11px] text-slate-600">
          {safePage}/{totalPages}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
        >
          Selanjutnya
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
