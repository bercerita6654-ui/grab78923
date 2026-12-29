import type { OutletPricingRule, PricingMode, RoundingRule } from '../types/pricing';
import { ROUNDING_OPTIONS, formatPercent, formatRupiah } from '../lib/pricing';

interface OutletRulesPanelProps {
  sheetTitle: string;
  rule: OutletPricingRule;
  onChange: (nextRule: OutletPricingRule) => void;
  onApplyToAll?: () => void;
}

export function OutletRulesPanel({
  sheetTitle,
  rule,
  onChange,
  onApplyToAll,
}: OutletRulesPanelProps) {
  const update = <K extends keyof OutletPricingRule>(
    key: K,
    value: OutletPricingRule[K]
  ) => {
    const next = { ...rule, [key]: value };
    next.channelFeePercent =
      Math.max(0, next.adminFeePercent ?? 0) + Math.max(0, next.promoFeePercent ?? 0);
    onChange(next);
  };

  const totalFeePercent = (rule.adminFeePercent ?? 0) + (rule.promoFeePercent ?? 0);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Aturan Harga · Outlet {sheetTitle}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Fee {formatPercent(totalFeePercent, 1)} (Admin Grab {formatPercent(rule.adminFeePercent, 1)} + Promosi {formatPercent(rule.promoFeePercent, 1)}) · Packing {formatRupiah(rule.extraCostPerUnit)} / item · Hasil bersih setelah potong fee ≥ Eceran
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* Mode segmented control */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['margin', 'markup'] as PricingMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => update('mode', mode)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  rule.mode === mode
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'margin' ? 'Gross Margin' : 'Markup Modal'}
              </button>
            ))}
          </div>
          {onApplyToAll && (
            <button
              type="button"
              onClick={onApplyToAll}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 hover:underline whitespace-nowrap"
            >
              Terapkan ke semua outlet
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-2 border-t border-slate-100">
        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-slate-600">
            Target {rule.mode === 'margin' ? 'Margin' : 'Markup'} (%)
          </label>
          <input
            type="number"
            step="0.5"
            min="0"
            max={rule.mode === 'margin' ? 95 : 500}
            value={rule.targetPercent}
            onChange={(e) => update('targetPercent', Number(e.target.value) || 0)}
            className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-slate-600">
            Admin Grab (%)
          </label>
          <input
            type="number"
            step="0.5"
            min="0"
            max="80"
            value={rule.adminFeePercent}
            onChange={(e) => update('adminFeePercent', Math.max(0, Number(e.target.value) || 0))}
            className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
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
            value={rule.promoFeePercent}
            onChange={(e) => update('promoFeePercent', Math.max(0, Number(e.target.value) || 0))}
            className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-slate-600">
            Packing / Item (Rp)
          </label>
          <input
            type="number"
            step="100"
            min="0"
            value={rule.extraCostPerUnit}
            onChange={(e) => update('extraCostPerUnit', Math.max(0, Number(e.target.value) || 0))}
            className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-slate-600">
            Pajak / PPN (%)
          </label>
          <input
            type="number"
            step="0.5"
            min="0"
            max="50"
            value={rule.taxPercent}
            onChange={(e) => update('taxPercent', Math.max(0, Number(e.target.value) || 0))}
            className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-slate-600">
            Batas Waspada (%)
          </label>
          <input
            type="number"
            step="1"
            min="0"
            max="90"
            value={rule.minMarginWarning}
            onChange={(e) => update('minMarginWarning', Math.max(0, Number(e.target.value) || 0))}
            className="w-full text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>

        <div className="space-y-1 col-span-2 sm:col-span-2 lg:col-span-1">
          <label className="block text-[11px] font-medium text-slate-600">
            Pembulatan
          </label>
          <select
            value={rule.rounding}
            onChange={(e) => update('rounding', e.target.value as RoundingRule)}
            className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          >
            {ROUNDING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
