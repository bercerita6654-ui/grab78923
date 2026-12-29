import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Columns3,
  Download,
  Upload,
  SlidersHorizontal,
  ArrowUpDown,
  AlertCircle,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
  Loader2,
  PackageCheck,
} from 'lucide-react';
import type {
  ComputedProductRow,
  OutletPricingRule,
  PriceStatus,
  ProductPhotoEntry,
  SheetParseConfig,
} from '../types/pricing';
import {
  exportRowsToCsv,
  formatPercent,
  formatRupiah,
} from '../lib/pricing';
import { normalizeSkuKey } from '../lib/sheetsApi';
import { OutletRulesPanel } from './OutletRulesPanel';
import { PaginationBar } from './PaginationBar';
import { ProductThumbnail } from './ProductThumbnail';

interface OutletTableViewProps {
  sheetTitle: string;
  rows: ComputedProductRow[];
  rule: OutletPricingRule;
  parseConfig: SheetParseConfig;
  isLoading: boolean;
  isAdmin: boolean;
  onRuleChange: (nextRule: OutletPricingRule) => void;
  onApplyRuleToAll: () => void;
  onOpenMapping: () => void;
  onOpenPushToSheet: () => void;
  onSelectRow: (row: ComputedProductRow) => void;
  onToggleGrabUploaded: (row: ComputedProductRow, nextChecked: boolean) => void;
  savingGrabRowKeys: Record<string, boolean>;
  photoMap: Record<string, ProductPhotoEntry>;
  accessToken: string | null;
  onOpenPhoto: (row: ComputedProductRow) => void;
}

type SortField =
  | 'sku'
  | 'name'
  | 'unit'
  | 'baseCost'
  | 'partaiPrice'
  | 'grosirPrice'
  | 'eceranPrice'
  | 'stock'
  | 'finalPrice'
  | 'netMarginPercent'
  | 'grabUploaded';

type FilterStatus =
  | 'all'
  | 'grab_done'
  | 'grab_pending'
  | 'action_needed'
  | 'optimal'
  | 'above_target'
  | 'override';

function StatusLabel({ status }: { status: PriceStatus }) {
  switch (status) {
    case 'underpriced':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          Margin Rendah
        </span>
      );
    case 'below_target':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 whitespace-nowrap">
          <TrendingUp className="w-3.5 h-3.5 shrink-0" />
          Perlu Naik
        </span>
      );
    case 'above_target':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 whitespace-nowrap">
          <TrendingDown className="w-3.5 h-3.5 shrink-0" />
          Di Atas Target
        </span>
      );
    case 'no_cost':
      return (
        <span className="text-xs text-slate-400 whitespace-nowrap">
          Tanpa HPP
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Optimal
        </span>
      );
  }
}

export function OutletTableView({
  sheetTitle,
  rows,
  rule,
  parseConfig,
  isLoading,
  isAdmin,
  onRuleChange,
  onApplyRuleToAll,
  onOpenMapping,
  onOpenPushToSheet,
  onSelectRow,
  onToggleGrabUploaded,
  savingGrabRowKeys,
  photoMap,
  accessToken,
  onOpenPhoto,
}: OutletTableViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [readyStockOnly, setReadyStockOnly] = useState(false);
  const [showRules, setShowRules] = useState(true);
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  // Reset category and brand filters when switching outlet sheet
  useEffect(() => {
    setCategoryFilter('all');
    setBrandFilter('all');
  }, [sheetTitle]);

  // Reset to page 1 when switching outlet or changing filters/sort
  useEffect(() => {
    setCurrentPage(1);
  }, [
    sheetTitle,
    search,
    categoryFilter,
    brandFilter,
    statusFilter,
    readyStockOnly,
    sortField,
    sortAsc,
    pageSize,
  ]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.category) set.add(r.category);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [rows]);

  const brands = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.brand) set.add(r.brand);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [rows]);

  const metrics = useMemo(() => {
    const withCost = rows.filter((r) => r.baseCost !== null && r.baseCost > 0);
    const avgMargin =
      withCost.length > 0
        ? withCost.reduce((acc, r) => acc + r.netMarginPercent, 0) / withCost.length
        : 0;
    const actionNeeded = rows.filter(
      (r) => r.status === 'underpriced' || r.status === 'below_target'
    ).length;
    const avgRecommended =
      withCost.length > 0
        ? withCost.reduce((acc, r) => acc + r.finalPrice, 0) / withCost.length
        : 0;
    const overrideCount = rows.filter((r) => r.hasOverride).length;
    const grabUploadedCount = rows.filter((r) => r.grabUploaded).length;
    const grabPercent = rows.length > 0 ? (grabUploadedCount / rows.length) * 100 : 0;
    const readyStockCount = rows.filter((r) => r.stock !== null && r.stock > 0).length;
    return {
      total: rows.length,
      avgMargin,
      actionNeeded,
      avgRecommended,
      overrideCount,
      grabUploadedCount,
      grabPercent,
      readyStockCount,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (q) {
        const hay = `${r.sku} ${r.name} ${r.category} ${r.brand}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (categoryFilter !== 'all' && r.category !== categoryFilter) {
        return false;
      }
      if (brandFilter !== 'all' && r.brand !== brandFilter) {
        return false;
      }
      if (readyStockOnly && !(r.stock !== null && r.stock > 0)) {
        return false;
      }
      if (statusFilter === 'grab_done') return r.grabUploaded;
      if (statusFilter === 'grab_pending') return !r.grabUploaded;
      if (statusFilter === 'action_needed') {
        return r.status === 'underpriced' || r.status === 'below_target';
      }
      if (statusFilter === 'optimal') return r.status === 'optimal';
      if (statusFilter === 'above_target') return r.status === 'above_target';
      if (statusFilter === 'override') return r.hasOverride;
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'sku') {
        cmp = (a.sku || '').localeCompare(b.sku || '', 'id', { numeric: true });
      } else if (sortField === 'name') {
        cmp = a.name.localeCompare(b.name, 'id');
      } else if (sortField === 'unit') {
        cmp = (a.unit || '').localeCompare(b.unit || '', 'id');
      } else if (sortField === 'grabUploaded') {
        cmp = Number(a.grabUploaded) - Number(b.grabUploaded);
      } else if (sortField === 'stock') {
        const aMissing = a.stock === null || !Number.isFinite(a.stock);
        const bMissing = b.stock === null || !Number.isFinite(b.stock);
        if (aMissing && bMissing) return 0;
        if (aMissing) return 1;
        if (bMissing) return -1;
        cmp = (a.stock as number) - (b.stock as number);
      } else {
        const va = (a[sortField] ?? -Infinity) as number;
        const vb = (b[sortField] ?? -Infinity) as number;
        cmp = va - vb;
      }
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [
    rows,
    search,
    categoryFilter,
    brandFilter,
    statusFilter,
    readyStockOnly,
    sortField,
    sortAsc,
  ]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === 'sku' || field === 'name' || field === 'unit');
    }
  };

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedRows = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safeCurrentPage, pageSize]);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setCurrentPage(clamped);
    tableContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const missingCostMapping = parseConfig.mapping.baseCost === undefined;

  return (
    <div className="space-y-5">
      {/* Unboxed KPI summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4 sm:px-5">
          <div className="text-[11px] font-medium text-slate-500">Total Produk</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {isLoading ? '—' : metrics.total}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Sheet {sheetTitle}
            {metrics.overrideCount > 0 ? ` · ${metrics.overrideCount} override` : ''}
          </div>
        </div>
        <div className="p-4 sm:px-5">
          <div className="text-[11px] font-medium text-slate-500">Upload Grab (Kolom T)</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-green-700 mt-1">
            {isLoading ? '—' : `${metrics.grabUploadedCount}/${metrics.total}`}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {isLoading
              ? '—'
              : `${formatPercent(metrics.grabPercent, 0)} · Auto-sync kolom T`}
          </div>
        </div>
        <div className="p-4 sm:px-5">
          <div className="text-[11px] font-medium text-slate-500">Rata-rata Margin Bersih</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {isLoading ? '—' : formatPercent(metrics.avgMargin)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Target {rule.mode === 'margin' ? 'margin' : 'markup'} {formatPercent(rule.targetPercent, 1)}
          </div>
        </div>
        <div className="p-4 sm:px-5">
          <div className="text-[11px] font-medium text-slate-500">Perlu Penyesuaian</div>
          <div
            className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
              metrics.actionNeeded > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {isLoading ? '—' : metrics.actionNeeded}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {metrics.actionNeeded > 0
              ? 'Margin rendah atau di bawah target'
              : 'Seluruh produk sesuai target'}
          </div>
        </div>
        <div className="p-4 sm:px-5 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">Rata-rata Harga Rekomendasi</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-teal-800 mt-1">
            {isLoading ? '—' : formatRupiah(metrics.avgRecommended)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Sesudah pembulatan & fee
          </div>
        </div>
      </div>

      {/* Warning banner if HPP column wasn't auto-detected */}
      {!isLoading && rows.length > 0 && missingCostMapping && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Kolom <strong>HPP Akhir</strong> belum terdeteksi otomatis pada sheet{' '}
              <strong>{sheetTitle}</strong>. Petakan kolom agar rekomendasi harga jual dapat dihitung.
            </span>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenMapping}
              className="font-medium text-amber-900 underline hover:no-underline whitespace-nowrap"
            >
              Atur Pemetaan Kolom
            </button>
          )}
        </div>
      )}

      {/* Collapsible outlet pricing rules (Pusat only) */}
      {isAdmin && showRules && (
        <OutletRulesPanel
          sheetTitle={sheetTitle}
          rule={rule}
          onChange={onRuleChange}
          onApplyToAll={onApplyRuleToAll}
        />
      )}

      {/* Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari produk, SKU, kategori, atau merk…"
              className="w-full text-xs bg-white border border-slate-200 rounded-lg pl-8 pr-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>

          {categories.length > 0 && (
            <select
              aria-label="Filter kategori"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="text-xs bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            >
              <option value="all">Semua Kategori</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}

          {brands.length > 0 && (
            <select
              aria-label="Filter merk"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="text-xs bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            >
              <option value="all">Semua Merk</option>
              {brands.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            aria-pressed={readyStockOnly}
            onClick={() => setReadyStockOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              readyStockOnly
                ? 'bg-violet-700 text-white border-violet-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-violet-50 hover:text-violet-800 hover:border-violet-200'
            }`}
          >
            <PackageCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Stok Ready</span>
            <span
              className={`font-mono tabular-nums text-[11px] ${
                readyStockOnly ? 'text-violet-100' : 'text-slate-400'
              }`}
            >
              {metrics.readyStockCount}
            </span>
          </button>

          <select
            aria-label="Urutkan produk"
            value={`${sortField}:${sortAsc ? 'asc' : 'desc'}`}
            onChange={(e) => {
              const [field, dir] = e.target.value.split(':');
              setSortField(field as SortField);
              setSortAsc(dir === 'asc');
            }}
            className="text-xs bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          >
            <option value="name:asc">Urut: Nama A–Z</option>
            <option value="name:desc">Urut: Nama Z–A</option>
            <option value="stock:desc">Qty: Terbanyak</option>
            <option value="stock:asc">Qty: Terkecil</option>
            <option value="sku:asc">Urut: SKU A–Z</option>
            <option value="finalPrice:desc">Harga: Tertinggi</option>
            <option value="finalPrice:asc">Harga: Terendah</option>
            <option value="netMarginPercent:desc">Margin: Tertinggi</option>
            <option value="netMarginPercent:asc">Margin: Terendah</option>
            {![
              'name:asc',
              'name:desc',
              'stock:desc',
              'stock:asc',
              'sku:asc',
              'finalPrice:desc',
              'finalPrice:asc',
              'netMarginPercent:desc',
              'netMarginPercent:asc',
            ].includes(`${sortField}:${sortAsc ? 'asc' : 'desc'}`) && (
              <option value={`${sortField}:${sortAsc ? 'asc' : 'desc'}`}>
                Urut: Kolom Terpilih
              </option>
            )}
          </select>

          {/* Segmented status filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                ['all', 'Semua'],
                ['grab_done', 'Sudah Grab'],
                ['grab_pending', 'Belum Grab'],
                ['action_needed', 'Perlu Naik'],
                ['optimal', 'Optimal'],
                ['above_target', 'Di Atas'],
                ['override', 'Override'],
              ] as [FilterStatus, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === val
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Utility actions */}
        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowRules((s) => !s)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                showRules
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Aturan
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenMapping}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Columns3 className="w-3.5 h-3.5" />
              Kolom
            </button>
          )}
          <button
            type="button"
            onClick={() => exportRowsToCsv(sheetTitle, filteredRows)}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenPushToSheet}
              disabled={rows.length === 0 || isLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              Simpan ke Sheet
            </button>
          )}
        </div>
      </div>

      {/* High-density data grid */}
      <div
        ref={tableContainerRef}
        className="bg-white border border-slate-200 rounded-xl overflow-hidden scroll-mt-20"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-slate-200 text-[11px] font-semibold">
              <tr>
                <th className="py-2.5 px-3 text-center whitespace-nowrap bg-green-100/85 text-green-900 border-r border-green-200/70 w-[88px]">
                  <button
                    type="button"
                    onClick={() => toggleSort('grabUploaded')}
                    className="inline-flex items-center justify-center gap-1 hover:text-green-950"
                    title="Checklist produk sudah di-upload ke Grab (otomatis sinkron ke kolom T)"
                  >
                    Grab · T
                    <ArrowUpDown className="w-3 h-3 text-green-600" />
                  </button>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap bg-stone-100/90 text-stone-800 border-r border-stone-200/70">
                  <button
                    type="button"
                    onClick={() => toggleSort('sku')}
                    className="inline-flex items-center gap-1 hover:text-stone-950"
                    title="Kode / SKU dari kolom ke-1 (A)"
                  >
                    SKU
                    <ArrowUpDown className="w-3 h-3 text-stone-400" />
                  </button>
                </th>
                <th className="py-2.5 px-4 whitespace-nowrap bg-slate-100/90 text-slate-700 border-r border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Nama Produk
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap bg-cyan-100/80 text-cyan-900 border-r border-cyan-200/60">
                  <button
                    type="button"
                    onClick={() => toggleSort('unit')}
                    className="inline-flex items-center gap-1 hover:text-cyan-950"
                    title="Info unit / satuan dari kolom ke-4 (D)"
                  >
                    Unit
                    <ArrowUpDown className="w-3 h-3 text-cyan-600" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap bg-slate-100 text-slate-800 border-r border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => toggleSort('baseCost')}
                    className="inline-flex items-center gap-1 hover:text-slate-950"
                  >
                    HPP Akhir
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap bg-sky-100/80 text-sky-900 border-r border-sky-200/60">
                  <button
                    type="button"
                    onClick={() => toggleSort('partaiPrice')}
                    className="inline-flex items-center gap-1 hover:text-sky-950"
                  >
                    Partai
                    <ArrowUpDown className="w-3 h-3 text-sky-500" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap bg-indigo-100/80 text-indigo-900 border-r border-indigo-200/60">
                  <button
                    type="button"
                    onClick={() => toggleSort('grosirPrice')}
                    className="inline-flex items-center gap-1 hover:text-indigo-950"
                  >
                    Grosir
                    <ArrowUpDown className="w-3 h-3 text-indigo-500" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap bg-amber-100/80 text-amber-900 border-r border-amber-200/60">
                  <button
                    type="button"
                    onClick={() => toggleSort('eceranPrice')}
                    className="inline-flex items-center gap-1 hover:text-amber-950"
                  >
                    Eceran
                    <ArrowUpDown className="w-3 h-3 text-amber-600" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap bg-violet-100/75 text-violet-900 border-r border-violet-200/60">
                  <button
                    type="button"
                    onClick={() => toggleSort('stock')}
                    className="inline-flex items-center gap-1 hover:text-violet-950"
                  >
                    Qty
                    <ArrowUpDown className="w-3 h-3 text-violet-500" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap bg-teal-100/85 text-teal-900 border-r border-teal-200/70">
                  <button
                    type="button"
                    onClick={() => toggleSort('finalPrice')}
                    className="inline-flex items-center gap-1 hover:text-teal-950"
                  >
                    Rekomendasi
                    <ArrowUpDown className="w-3 h-3 text-teal-600" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap bg-emerald-100/80 text-emerald-900 border-r border-emerald-200/60">
                  <button
                    type="button"
                    onClick={() => toggleSort('netMarginPercent')}
                    className="inline-flex items-center gap-1 hover:text-emerald-950"
                  >
                    Margin Bersih
                    <ArrowUpDown className="w-3 h-3 text-emerald-600" />
                  </button>
                </th>
                <th className="py-2.5 px-4 whitespace-nowrap bg-slate-100/85 text-slate-700">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {isLoading ? (
                <>
                  <tr>
                    <td colSpan={12} className="px-4 py-6 text-center bg-teal-50/40 border-b border-teal-100/70">
                      <div className="inline-flex items-center gap-2.5 text-teal-800">
                        <Loader2 className="w-4 h-4 animate-spin text-teal-700 shrink-0" />
                        <span className="text-xs font-medium">
                          Memuat data produk dari sheet {sheetTitle}…
                        </span>
                      </div>
                    </td>
                  </tr>
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <tr key={idx} className="h-14 animate-pulse">
                      <td className="px-3 py-2 text-center">
                        <div className="w-4 h-4 bg-slate-200/80 rounded mx-auto" />
                      </td>
                      <td className="px-3 py-2">
                        <div className="h-3.5 w-16 bg-slate-200/80 rounded" />
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 bg-slate-200/80 rounded-md shrink-0" />
                          <div className="flex-1 space-y-1.5">
                            <div className="h-3.5 bg-slate-200/80 rounded w-3/4" />
                            <div className="h-2.5 bg-slate-100 rounded w-1/2" />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="h-3.5 w-10 bg-slate-100 rounded mx-auto" />
                      </td>
                      <td className="px-3 py-2">
                        <div className="h-3.5 w-16 bg-slate-200/70 rounded ml-auto" />
                      </td>
                      <td className="px-3 py-2">
                        <div className="h-3.5 w-16 bg-slate-100 rounded ml-auto" />
                      </td>
                      <td className="px-3 py-2">
                        <div className="h-3.5 w-16 bg-slate-100 rounded ml-auto" />
                      </td>
                      <td className="px-3 py-2">
                        <div className="h-3.5 w-16 bg-slate-100 rounded ml-auto" />
                      </td>
                      <td className="px-3 py-2">
                        <div className="h-3.5 w-10 bg-slate-100 rounded ml-auto" />
                      </td>
                      <td className="px-3 py-2">
                        <div className="h-4 w-20 bg-teal-100/80 rounded ml-auto" />
                      </td>
                      <td className="px-3 py-2">
                        <div className="h-3.5 w-12 bg-slate-100 rounded ml-auto" />
                      </td>
                      <td className="px-4 py-2">
                        <div className="h-3.5 w-16 bg-slate-100 rounded" />
                      </td>
                    </tr>
                  ))}
                </>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-14 px-6 text-center">
                    <div className="text-sm font-medium text-slate-800">
                      {rows.length === 0
                        ? `Belum ada data produk terbaca dari sheet ${sheetTitle}`
                        : 'Tidak ada produk yang sesuai filter'}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                      {rows.length === 0
                        ? 'Periksa baris header atau pemetaan kolom spreadsheet jika tabel dimulai di baris berbeda.'
                        : 'Coba ubah kata kunci pencarian atau pilih filter status lainnya.'}
                    </p>
                    {isAdmin && rows.length === 0 && (
                      <button
                        type="button"
                        onClick={onOpenMapping}
                        className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
                      >
                        <Columns3 className="w-3.5 h-3.5" />
                        Sesuaikan Pemetaan Kolom
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => {
                  const isSavingGrab = Boolean(savingGrabRowKeys[row.rowKey]);
                  return (
                  <tr
                    key={row.rowKey}
                    onClick={() => onSelectRow(row)}
                    className="group cursor-pointer transition-colors"
                  >
                    <td
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isSavingGrab) {
                          onToggleGrabUploaded(row, !row.grabUploaded);
                        }
                      }}
                      className={`py-2 px-3 text-center border-r border-green-100/80 transition-colors cursor-pointer ${
                        row.grabUploaded
                          ? 'bg-green-100/70 group-hover:bg-green-100'
                          : 'bg-green-50/35 group-hover:bg-green-100/50'
                      }`}
                    >
                      <div className="inline-flex items-center justify-center gap-1.5">
                        {isSavingGrab ? (
                          <Loader2 className="w-4 h-4 animate-spin text-green-700" />
                        ) : (
                          <input
                            type="checkbox"
                            checked={row.grabUploaded}
                            onChange={(e) => {
                              e.stopPropagation();
                              onToggleGrabUploaded(row, e.target.checked);
                            }}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Tandai ${row.name} sudah upload Grab`}
                            className="w-4 h-4 rounded border-slate-300 text-green-700 accent-green-700 cursor-pointer focus:ring-green-600/30"
                          />
                        )}
                      </div>
                    </td>
                    {(() => {
                      const matchedPhoto = row.sku
                        ? photoMap[normalizeSkuKey(row.sku)] ?? null
                        : null;
                      const hasPhoto = Boolean(matchedPhoto);
                      return (
                        <>
                          <td
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenPhoto(row);
                            }}
                            title={
                              hasPhoto
                                ? 'Klik untuk melihat foto produk'
                                : 'Klik untuk cek foto produk'
                            }
                            className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-stone-700 bg-stone-50/55 group-hover:bg-stone-100/70 border-r border-stone-200/60 transition-colors cursor-pointer hover:text-teal-800 hover:underline underline-offset-2"
                          >
                            {row.sku || '—'}
                          </td>
                          <td
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenPhoto(row);
                            }}
                            title={
                              hasPhoto
                                ? 'Klik untuk melihat foto produk'
                                : 'Klik untuk cek foto produk'
                            }
                            className="py-2 px-3 min-w-[260px] max-w-[440px] bg-white group-hover:bg-slate-50 border-r border-slate-100 transition-colors cursor-pointer"
                          >
                            <div className="flex items-start gap-2.5">
                              <ProductThumbnail
                                photo={matchedPhoto}
                                accessToken={accessToken}
                                alt={row.name}
                                sizeClass="w-10 h-10"
                              />
                              <div className="min-w-0 flex-1 pt-0.5">
                                <div className="font-medium text-slate-900 whitespace-normal break-words leading-snug hover:text-teal-800 hover:underline decoration-teal-600/60 underline-offset-2">
                                  {row.name}
                                </div>
                                {(row.category || row.brand || row.hasOverride) && (
                                  <div className="text-[11px] text-slate-500 whitespace-normal break-words leading-tight mt-0.5">
                                    {[row.category, row.brand, row.hasOverride ? 'Override' : null]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </>
                      );
                    })()}
                    <td className="py-2 px-3 text-center whitespace-nowrap bg-cyan-50/45 group-hover:bg-cyan-100/55 border-r border-cyan-100/70 transition-colors">
                      <span className="text-xs font-medium text-cyan-900">
                        {row.unit || '—'}
                      </span>
                    </td>
                    <td
                      title={row.unit ? `HPP Akhir per ${row.unit}` : undefined}
                      className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap bg-slate-50/75 group-hover:bg-slate-100/80 border-r border-slate-100 transition-colors"
                    >
                      {formatRupiah(row.baseCost)}
                    </td>
                    <td
                      title={row.unit ? `Harga Partai per ${row.unit}` : undefined}
                      className="py-2 px-3 text-right font-mono tabular-nums text-sky-900 whitespace-nowrap bg-sky-50/45 group-hover:bg-sky-100/55 border-r border-sky-100/70 transition-colors"
                    >
                      {formatRupiah(row.partaiPrice)}
                    </td>
                    <td
                      title={row.unit ? `Harga Grosir per ${row.unit}` : undefined}
                      className="py-2 px-3 text-right font-mono tabular-nums text-indigo-900 whitespace-nowrap bg-indigo-50/45 group-hover:bg-indigo-100/55 border-r border-indigo-100/70 transition-colors"
                    >
                      {formatRupiah(row.grosirPrice)}
                    </td>
                    <td
                      title={row.unit ? `Harga Eceran per ${row.unit}` : undefined}
                      className="py-2 px-3 text-right font-mono tabular-nums font-medium text-amber-900 whitespace-nowrap bg-amber-50/50 group-hover:bg-amber-100/60 border-r border-amber-100/70 transition-colors"
                    >
                      {formatRupiah(row.eceranPrice)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-violet-900 whitespace-nowrap bg-violet-50/40 group-hover:bg-violet-100/50 border-r border-violet-100/70 transition-colors">
                      {row.stock !== null && Number.isFinite(row.stock)
                        ? new Intl.NumberFormat('id-ID').format(row.stock)
                        : '—'}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap bg-teal-50/60 group-hover:bg-teal-100/65 border-r border-teal-100/80 transition-colors">
                      <div className="font-mono tabular-nums font-semibold text-teal-900">
                        {row.baseCost !== null || (row.eceranPrice !== null && row.eceranPrice > 0)
                          ? formatRupiah(row.finalPrice)
                          : '—'}
                      </div>
                      {(row.unit || (row.isFlooredByEceran && !row.hasOverride)) && (
                        <div className="text-[10px] text-teal-700 font-medium leading-tight">
                          {[
                            row.unit ? `per ${row.unit}` : null,
                            row.isFlooredByEceran && !row.hasOverride ? 'Min. Eceran' : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-emerald-900 whitespace-nowrap bg-emerald-50/45 group-hover:bg-emerald-100/55 border-r border-emerald-100/70 transition-colors">
                      {row.baseCost !== null ? formatPercent(row.netMarginPercent) : '—'}
                    </td>
                    <td className="py-2 px-4 whitespace-nowrap bg-slate-50/40 group-hover:bg-slate-100/60 transition-colors">
                      <StatusLabel status={row.status} />
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {!isLoading && filteredRows.length > 0 && (
          <PaginationBar
            currentPage={safeCurrentPage}
            pageSize={pageSize}
            totalItems={filteredRows.length}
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
