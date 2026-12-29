import { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import type { OutletPricingRule, PricingMode, RoundingRule } from '../types/pricing';
import {
  DEFAULT_GRAB_ADMIN_FEE_PERCENT,
  DEFAULT_PACKING_COST_PER_ITEM,
  DEFAULT_PROMO_FEE_PERCENT,
  DEFAULT_TARGET_MARGIN_PERCENT,
  ROUNDING_OPTIONS,
  computeSinglePrice,
  formatCompactRupiah,
  formatPercent,
  formatRupiah,
} from '../lib/pricing';

interface QuickCalculatorViewProps {
  sheetTitles: string[];
  outletRules: Record<string, OutletPricingRule>;
}

export function QuickCalculatorView({
  sheetTitles,
  outletRules,
}: QuickCalculatorViewProps) {
  const [selectedOutlet, setSelectedOutlet] = useState(sheetTitles[0] || 'Pusat');
  const [baseCost, setBaseCost] = useState(15000);
  const [extraCost, setExtraCost] = useState(
    outletRules[selectedOutlet]?.extraCostPerUnit ?? DEFAULT_PACKING_COST_PER_ITEM
  );
  const [mode, setMode] = useState<PricingMode>(
    outletRules[selectedOutlet]?.mode || 'margin'
  );
  const [targetPercent, setTargetPercent] = useState(
    outletRules[selectedOutlet]?.targetPercent ?? DEFAULT_TARGET_MARGIN_PERCENT
  );
  const [adminFeePercent, setAdminFeePercent] = useState(
    outletRules[selectedOutlet]?.adminFeePercent ?? DEFAULT_GRAB_ADMIN_FEE_PERCENT
  );
  const [promoFeePercent, setPromoFeePercent] = useState(
    outletRules[selectedOutlet]?.promoFeePercent ?? DEFAULT_PROMO_FEE_PERCENT
  );
  const [taxPercent, setTaxPercent] = useState(
    outletRules[selectedOutlet]?.taxPercent ?? 0
  );
  const [rounding, setRounding] = useState<RoundingRule>(
    outletRules[selectedOutlet]?.rounding || 'ceil_500'
  );
  const [minEceranFloor, setMinEceranFloor] = useState<string>('');
  const [customSellingPrice, setCustomSellingPrice] = useState<string>('');

  const handleLoadOutletPreset = (title: string) => {
    setSelectedOutlet(title);
    const rule = outletRules[title];
    if (rule) {
      setMode(rule.mode);
      setTargetPercent(rule.targetPercent);
      setExtraCost(rule.extraCostPerUnit);
      setAdminFeePercent(rule.adminFeePercent ?? DEFAULT_GRAB_ADMIN_FEE_PERCENT);
      setPromoFeePercent(rule.promoFeePercent ?? DEFAULT_PROMO_FEE_PERCENT);
      setTaxPercent(rule.taxPercent);
      setRounding(rule.rounding);
    }
  };

  const result = useMemo(() => {
    const tempRule: OutletPricingRule = {
      mode,
      targetPercent,
      extraCostPerUnit: extraCost,
      adminFeePercent,
      promoFeePercent,
      channelFeePercent: adminFeePercent + promoFeePercent,
      taxPercent,
      rounding,
      minMarginWarning: 15,
    };
    const overrideNum =
      customSellingPrice.trim() !== '' ? Number(customSellingPrice) : undefined;
    const floorNum = minEceranFloor.trim() !== '' ? Number(minEceranFloor) : undefined;
    return computeSinglePrice(
      baseCost,
      0,
      tempRule,
      undefined,
      overrideNum !== undefined && Number.isFinite(overrideNum) && overrideNum >= 0
        ? overrideNum
        : undefined,
      floorNum !== undefined && Number.isFinite(floorNum) && floorNum > 0
        ? floorNum
        : undefined
    );
  }, [
    baseCost,
    extraCost,
    mode,
    targetPercent,
    adminFeePercent,
    promoFeePercent,
    taxPercent,
    rounding,
    minEceranFloor,
    customSellingPrice,
  ]);

  const breakdownChartData = [
    { name: 'HPP / Modal', value: Math.round(baseCost), color: '#64748b' },
    { name: 'Packing / Item', value: Math.round(extraCost), color: '#94a3b8' },
    { name: 'Admin Grab', value: Math.round(result.adminFeeAmount), color: '#d97706' },
    { name: 'Biaya Promosi', value: Math.round(result.promoFeeAmount), color: '#ea580c' },
    { name: 'Pajak / PPN', value: Math.round(result.taxAmount), color: '#475569' },
    {
      name: 'Laba Bersih',
      value: Math.round(result.netProfit),
      color: result.netProfit >= 0 ? '#0f766e' : '#be123c',
    },
  ].filter((d) => d.value !== 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Inputs */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Simulasi Harga Satuan</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Uji skenario harga jual baru tanpa mengubah data di spreadsheet.
          </p>
        </div>

        {/* Outlet preset switcher */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-medium text-slate-600">
            Muat Preset Aturan Outlet
          </label>
          <div className="flex flex-wrap gap-1.5">
            {sheetTitles.map((title) => (
              <button
                key={title}
                type="button"
                onClick={() => handleLoadOutletPreset(title)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  selectedOutlet === title
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {title}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">HPP / Modal (Rp)</label>
            <input
              type="number"
              min="0"
              step="500"
              value={baseCost}
              onChange={(e) => setBaseCost(Math.max(0, Number(e.target.value) || 0))}
              className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Biaya Packing / Item (Rp)
            </label>
            <input
              type="number"
              min="0"
              step="100"
              value={extraCost}
              onChange={(e) => setExtraCost(Math.max(0, Number(e.target.value) || 0))}
              className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-700">Metode Laba</label>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('margin')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                mode === 'margin' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Gross Margin
            </button>
            <button
              type="button"
              onClick={() => setMode('markup')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                mode === 'markup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Markup Modal
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Target (%)
            </label>
            <input
              type="number"
              step="1"
              min="0"
              value={targetPercent}
              onChange={(e) => setTargetPercent(Number(e.target.value) || 0)}
              className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-2.5 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              PPN (%)
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              value={taxPercent}
              onChange={(e) => setTaxPercent(Math.max(0, Number(e.target.value) || 0))}
              className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-2.5 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Biaya Admin Grab (%)
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="80"
              value={adminFeePercent}
              onChange={(e) => setAdminFeePercent(Math.max(0, Number(e.target.value) || 0))}
              className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-2.5 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Biaya Promosi (%)
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="80"
              value={promoFeePercent}
              onChange={(e) => setPromoFeePercent(Math.max(0, Number(e.target.value) || 0))}
              className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-2.5 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-700">Pembulatan Harga</label>
          <select
            value={rounding}
            onChange={(e) => setRounding(e.target.value as RoundingRule)}
            className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          >
            {ROUNDING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Batas Min. Eceran (Rp)
            </label>
            <input
              type="number"
              min="0"
              step="500"
              value={minEceranFloor}
              onChange={(e) => setMinEceranFloor(e.target.value)}
              placeholder="Opsional"
              className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Uji Balik Harga (Rp)
            </label>
            <input
              type="number"
              min="0"
              step="500"
              value={customSellingPrice}
              onChange={(e) => setCustomSellingPrice(e.target.value)}
              placeholder="Opsional"
              className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
        </div>
      </div>

      {/* Right: Results */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pb-5 border-b border-slate-200">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Harga Jual Disarankan</div>
            <div className="text-3xl font-bold font-mono tabular-nums text-teal-800 mt-1">
              {formatRupiah(result.finalPrice)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Laba Bersih / Unit</div>
            <div
              className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
                result.netProfit < 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {formatRupiah(result.netProfit)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Margin / Markup Aktual</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {formatPercent(result.netMarginPercent)}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
              Markup {formatPercent(result.markupPercent)}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-800">Komposisi Harga Jual</h3>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={breakdownChartData} layout="vertical" margin={{ left: 10, right: 20 }}>
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatCompactRupiah(v)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={90}
                  tick={{ fontSize: 12, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v: any) => formatRupiah(Number(v))}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={28}>
                  {breakdownChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
