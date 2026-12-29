import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { Search } from 'lucide-react';
import type { ComputedProductRow } from '../types/pricing';
import {
  buildCrossOutletComparison,
  formatCompactRupiah,
  formatPercent,
  formatRupiah,
} from '../lib/pricing';
import { PaginationBar } from './PaginationBar';

interface CompareOutletsViewProps {
  sheetTitles: string[];
  outletRows: Record<string, ComputedProductRow[]>;
  isLoading: boolean;
}

export function CompareOutletsView({
  sheetTitles,
  outletRows,
  isLoading,
}: CompareOutletsViewProps) {
  const [search, setSearch] = useState('');
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, onlyDifferences, pageSize]);

  const comparisonItems = useMemo(
    () => buildCrossOutletComparison(outletRows, sheetTitles),
    [outletRows, sheetTitles]
  );

  const chartData = useMemo(() => {
    return sheetTitles.map((title) => {
      const list = (outletRows[title] || []).filter(
        (r) => r.baseCost !== null && r.baseCost > 0
      );
      const avgCost =
        list.length > 0
          ? list.reduce((s, r) => s + r.effectiveCost, 0) / list.length
          : 0;
      const avgPrice =
        list.length > 0
          ? list.reduce((s, r) => s + r.finalPrice, 0) / list.length
          : 0;
      const avgMargin =
        list.length > 0
          ? list.reduce((s, r) => s + r.netMarginPercent, 0) / list.length
          : 0;
      return {
        outlet: title,
        'Modal Rata-rata': Math.round(avgCost),
        'Harga Jual Rekomendasi': Math.round(avgPrice),
        avgMargin: Number(avgMargin.toFixed(1)),
        count: list.length,
      };
    });
  }, [sheetTitles, outletRows]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return comparisonItems.filter((item) => {
      if (q) {
        const hay = `${item.sku} ${item.name} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (onlyDifferences && item.priceSpread <= 0) {
        return false;
      }
      return true;
    });
  }, [comparisonItems, search, onlyDifferences]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedItems = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, safeCurrentPage, pageSize]);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setCurrentPage(clamped);
    tableContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      {/* Chart summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Perbandingan Rata-rata Modal & Rekomendasi Harga
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Berdasarkan data langsung dari sheet {sheetTitles.join(', ')}.
            </p>
          </div>
          <div className="h-[260px] w-full">
            {isLoading ? (
              <div className="h-full w-full bg-slate-100 rounded-lg animate-pulse" />
            ) : chartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Belum ada data outlet untuk dibandingkan.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} barGap={8}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="outlet"
                    tick={{ fontSize: 12, fill: '#475569' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactRupiah(v)}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    width={72}
                  />
                  <Tooltip
                    formatter={(val: any) => formatRupiah(Number(val))}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="Modal Rata-rata"
                    fill="#94a3b8"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                  <Bar
                    dataKey="Harga Jual Rekomendasi"
                    fill="#0f766e"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Summary card list */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-900">Ringkasan Margin per Outlet</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Margin bersih rata-rata sesudah biaya & pajak.
          </p>
          <div className="divide-y divide-slate-100 flex-1">
            {chartData.map((d) => (
              <div key={d.outlet} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{d.outlet}</div>
                  <div className="text-[11px] text-slate-500">
                    {d.count} produk memiliki HPP
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-semibold font-mono tabular-nums text-teal-800">
                    {formatPercent(d.avgMargin)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500">
                    {formatRupiah(d['Harga Jual Rekomendasi'])}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-xs min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari produk lintas outlet…"
            className="w-full text-xs bg-white border border-slate-200 rounded-lg pl-8 pr-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={onlyDifferences}
            onChange={(e) => setOnlyDifferences(e.target.checked)}
            className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
          />
          Hanya tampilkan yang memiliki selisih harga antar outlet
        </label>
      </div>

      {/* Cross-outlet matrix table */}
      <div
        ref={tableContainerRef}
        className="bg-white border border-slate-200 rounded-xl overflow-hidden scroll-mt-20"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-600">
              <tr>
                <th className="py-2.5 px-4 whitespace-nowrap">Produk & SKU</th>
                {sheetTitles.map((title) => (
                  <th key={title} className="py-2.5 px-3 text-right whitespace-nowrap">
                    Harga {title}
                  </th>
                ))}
                <th className="py-2.5 px-4 text-right whitespace-nowrap">
                  Selisih Tertinggi–Terendah
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={sheetTitles.length + 2} className="py-12 text-center text-slate-500">
                    {comparisonItems.length === 0
                      ? 'Belum ada data produk untuk dibandingkan.'
                      : 'Tidak ada produk yang cocok dengan filter.'}
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item) => (
                  <tr key={item.matchKey} className="hover:bg-slate-50/80 h-11">
                    <td className="py-2 px-4 max-w-[260px]">
                      <div className="font-medium text-slate-900 truncate">{item.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {[item.sku, item.category].filter(Boolean).join(' · ') || 'Cocok berdasarkan nama'}
                      </div>
                    </td>
                    {sheetTitles.map((title) => {
                      const entry = item.outlets[title];
                      return (
                        <td key={title} className="py-2 px-3 text-right whitespace-nowrap">
                          {entry && entry.baseCost !== null ? (
                            <div>
                              <div className="font-mono tabular-nums font-medium text-slate-900">
                                {formatRupiah(entry.finalPrice)}
                              </div>
                              <div className="text-[10px] font-mono tabular-nums text-slate-500">
                                Margin {formatPercent(entry.netMarginPercent)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="py-2 px-4 text-right whitespace-nowrap">
                      {item.priceSpread > 0 ? (
                        <div>
                          <div className="font-mono tabular-nums font-medium text-amber-700">
                            {formatRupiah(item.priceSpread)}
                          </div>
                          <div className="text-[10px] font-mono tabular-nums text-slate-500">
                            {formatPercent(item.priceSpreadPercent)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Seragam</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!isLoading && filteredItems.length > 0 && (
          <PaginationBar
            currentPage={safeCurrentPage}
            pageSize={pageSize}
            totalItems={filteredItems.length}
            onPageChange={handlePageChange}
            onPageSizeChange={(size) => {
              setPageSize(Math.min(100, size));
              setCurrentPage(1);
            }}
            itemLabel="produk"
          />
        )}
      </div>
    </div>
  );
}
