import type {
  ComputedProductRow,
  CrossOutletItem,
  ItemOverride,
  OutletPricingRule,
  ParsedProductRow,
  PriceStatus,
  RoundingRule,
} from '../types/pricing';

export const ROUNDING_OPTIONS: { value: RoundingRule; label: string }[] = [
  { value: 'none', label: 'Tanpa pembulatan' },
  { value: 'ceil_100', label: 'Bulatkan ke atas Rp 100' },
  { value: 'ceil_500', label: 'Bulatkan ke atas Rp 500' },
  { value: 'ceil_1000', label: 'Bulatkan ke atas Rp 1.000' },
  { value: 'nearest_100', label: 'Terdekat Rp 100' },
  { value: 'nearest_500', label: 'Terdekat Rp 500' },
  { value: 'nearest_1000', label: 'Terdekat Rp 1.000' },
  { value: 'nearest_5000', label: 'Terdekat Rp 5.000' },
  { value: 'psych_900', label: 'Psikologis akhiran ...900' },
  { value: 'psych_500', label: 'Psikologis akhiran ...500' },
];

export const DEFAULT_GRAB_ADMIN_FEE_PERCENT = 8;
export const DEFAULT_PROMO_FEE_PERCENT = 5;
export const DEFAULT_PACKING_COST_PER_ITEM = 1000;
export const DEFAULT_TARGET_MARGIN_PERCENT = 20;

export function getDefaultRuleForOutlet(_sheetTitle: string): OutletPricingRule {
  return {
    mode: 'margin',
    targetPercent: DEFAULT_TARGET_MARGIN_PERCENT,
    extraCostPerUnit: DEFAULT_PACKING_COST_PER_ITEM,
    adminFeePercent: DEFAULT_GRAB_ADMIN_FEE_PERCENT,
    promoFeePercent: DEFAULT_PROMO_FEE_PERCENT,
    channelFeePercent: DEFAULT_GRAB_ADMIN_FEE_PERCENT + DEFAULT_PROMO_FEE_PERCENT,
    taxPercent: 0,
    rounding: 'ceil_500',
    minMarginWarning: 15,
  };
}

export function applyRounding(value: number, rule: RoundingRule): number {
  if (!Number.isFinite(value) || value <= 0) return 0;

  switch (rule) {
    case 'none':
      return Math.round(value);
    case 'nearest_100':
      return Math.round(value / 100) * 100;
    case 'nearest_500':
      return Math.round(value / 500) * 500;
    case 'nearest_1000':
      return Math.round(value / 1000) * 1000;
    case 'nearest_5000':
      return Math.round(value / 5000) * 5000;
    case 'ceil_100':
      return Math.ceil(value / 100) * 100;
    case 'ceil_500':
      return Math.ceil(value / 500) * 500;
    case 'ceil_1000':
      return Math.ceil(value / 1000) * 1000;
    case 'psych_900': {
      const base = Math.floor(value / 1000) * 1000;
      const candidate = base + 900;
      return candidate >= value ? candidate : base + 1900;
    }
    case 'psych_500': {
      const base = Math.floor(value / 1000) * 1000;
      const candidate = base + 500;
      return candidate >= value ? candidate : base + 1500;
    }
    default:
      return Math.round(value);
  }
}

function getRoundingStep(rule: RoundingRule): number {
  switch (rule) {
    case 'nearest_100':
    case 'ceil_100':
      return 100;
    case 'nearest_500':
    case 'ceil_500':
      return 500;
    case 'nearest_1000':
    case 'ceil_1000':
      return 1000;
    case 'nearest_5000':
      return 5000;
    default:
      return 1;
  }
}

export function computeSinglePrice(
  baseCost: number,
  rowExtraCost: number,
  rule: OutletPricingRule,
  overridePercent?: number,
  overrideFinalPrice?: number,
  minNetFloor?: number | null
) {
  const outletExtraCost = Math.max(0, rule.extraCostPerUnit);
  const effectiveCost = Math.max(0, baseCost + rowExtraCost + outletExtraCost);
  const targetPercentUsed = overridePercent ?? rule.targetPercent;
  const formulaModeUsed = rule.mode;

  let priceBeforeFees = effectiveCost;
  if (formulaModeUsed === 'markup') {
    priceBeforeFees = effectiveCost * (1 + targetPercentUsed / 100);
  } else {
    const safeMargin = Math.min(Math.max(targetPercentUsed, -99), 95);
    priceBeforeFees = effectiveCost / (1 - safeMargin / 100);
  }

  // Enforce minimum net floor (Eceran): after deducting Grab Admin, Promosi, and tax,
  // net proceeds must not drop below Eceran price.
  const floorValue =
    typeof minNetFloor === 'number' && Number.isFinite(minNetFloor) && minNetFloor > 0
      ? minNetFloor
      : 0;
  const isFlooredByEceran = floorValue > 0 && floorValue > priceBeforeFees;
  const requiredNetBeforeFee = Math.max(priceBeforeFees, floorValue);

  const adminFeePercentUsed = Math.max(0, rule.adminFeePercent ?? 0);
  const promoFeePercentUsed = Math.max(0, rule.promoFeePercent ?? 0);
  const combinedFeePercent =
    rule.adminFeePercent !== undefined || rule.promoFeePercent !== undefined
      ? adminFeePercentUsed + promoFeePercentUsed
      : Math.max(0, rule.channelFeePercent ?? 0);
  const safeFee = Math.min(combinedFeePercent, 90);
  const priceWithFee = requiredNetBeforeFee / (1 - safeFee / 100);

  const safeTax = Math.max(rule.taxPercent, 0);
  const rawRecommendedPrice = priceWithFee * (1 + safeTax / 100);
  let recommendedPrice = applyRounding(rawRecommendedPrice, rule.rounding);

  // Guard against rounding down below the Eceran net floor
  if (floorValue > 0) {
    const netCheckExclTax =
      safeTax > 0 ? recommendedPrice / (1 + safeTax / 100) : recommendedPrice;
    const netCheck = netCheckExclTax * (1 - safeFee / 100);
    if (netCheck < floorValue - 0.01) {
      const step = getRoundingStep(rule.rounding);
      recommendedPrice =
        step > 1
          ? Math.ceil(rawRecommendedPrice / step) * step
          : Math.ceil(rawRecommendedPrice);
    }
  }

  const finalPrice =
    overrideFinalPrice !== undefined && overrideFinalPrice >= 0
      ? Math.round(overrideFinalPrice)
      : recommendedPrice;

  const priceExcludingTax = safeTax > 0 ? finalPrice / (1 + safeTax / 100) : finalPrice;
  const taxAmount = finalPrice - priceExcludingTax;
  const adminFeeAmount = priceExcludingTax * (adminFeePercentUsed / 100);
  const promoFeeAmount = priceExcludingTax * (promoFeePercentUsed / 100);
  const channelFeeAmount = priceExcludingTax * (safeFee / 100);
  const netRevenue = priceExcludingTax - channelFeeAmount;
  const netProfit = netRevenue - effectiveCost;
  const netMarginPercent = netRevenue > 0 ? (netProfit / netRevenue) * 100 : 0;
  const markupPercent = effectiveCost > 0 ? (netProfit / effectiveCost) * 100 : 0;

  return {
    effectiveCost,
    outletExtraCost,
    targetPercentUsed,
    formulaModeUsed,
    priceBeforeFees,
    requiredNetBeforeFee,
    isFlooredByEceran,
    priceWithFee,
    rawRecommendedPrice,
    recommendedPrice,
    finalPrice,
    taxAmount,
    adminFeeAmount,
    promoFeeAmount,
    adminFeePercentUsed,
    promoFeePercentUsed,
    channelFeeAmount,
    netRevenue,
    netProfit,
    netMarginPercent,
    markupPercent,
  };
}

export function computeProductRow(
  row: ParsedProductRow,
  rule: OutletPricingRule,
  override?: ItemOverride
): ComputedProductRow {
  const hasCost = row.baseCost !== null && row.baseCost > 0;
  const baseCost = row.baseCost ?? 0;

  const percentOverride =
    override?.mode === 'percent'
      ? override.value
      : row.rowTargetMargin !== null && row.rowTargetMargin > 0
      ? row.rowTargetMargin
      : undefined;

  const priceOverride = override?.mode === 'price' ? override.value : undefined;

  const calc = computeSinglePrice(
    baseCost,
    row.rowExtraCost,
    rule,
    percentOverride,
    priceOverride,
    row.eceranPrice
  );

  const deltaVsCurrent =
    row.currentPrice !== null ? calc.finalPrice - row.currentPrice : null;
  const deltaPercent =
    row.currentPrice !== null && row.currentPrice > 0
      ? ((calc.finalPrice - row.currentPrice) / row.currentPrice) * 100
      : null;

  let status: PriceStatus = 'optimal';
  if (!hasCost) {
    status = 'no_cost';
  } else if (row.currentPrice !== null && row.currentPrice > 0) {
    // Compare current selling price's margin against rules
    const safeTax = Math.max(rule.taxPercent, 0);
    const totalFee =
      rule.adminFeePercent !== undefined || rule.promoFeePercent !== undefined
        ? Math.max(0, rule.adminFeePercent ?? 0) + Math.max(0, rule.promoFeePercent ?? 0)
        : Math.max(0, rule.channelFeePercent ?? 0);
    const safeFee = Math.min(totalFee, 90);
    const currentNet =
      (safeTax > 0 ? row.currentPrice / (1 + safeTax / 100) : row.currentPrice) *
      (1 - safeFee / 100);
    const currentProfit = currentNet - calc.effectiveCost;
    const currentMargin = currentNet > 0 ? (currentProfit / currentNet) * 100 : -100;

    if (currentProfit < 0 || currentMargin < rule.minMarginWarning) {
      status = 'underpriced';
    } else if (row.currentPrice < calc.recommendedPrice * 0.98) {
      status = 'below_target';
    } else if (row.currentPrice > calc.recommendedPrice * 1.05) {
      status = 'above_target';
    } else {
      status = 'optimal';
    }
  } else if (calc.netProfit < 0 || calc.netMarginPercent < rule.minMarginWarning) {
    status = 'underpriced';
  }

  return {
    ...row,
    ...calc,
    deltaVsCurrent,
    deltaPercent,
    status,
    hasOverride: Boolean(override),
    override,
  };
}

export function buildCrossOutletComparison(
  outletRows: Record<string, ComputedProductRow[]>,
  sheetTitles: string[]
): CrossOutletItem[] {
  const map = new Map<string, CrossOutletItem>();

  for (const title of sheetTitles) {
    const rows = outletRows[title] || [];
    for (const row of rows) {
      const normalizedSku = row.sku.trim().toLowerCase();
      const normalizedName = row.name.trim().toLowerCase().replace(/\s+/g, ' ');
      const matchKey = normalizedSku ? `sku:${normalizedSku}` : `name:${normalizedName}`;

      if (!map.has(matchKey)) {
        map.set(matchKey, {
          matchKey,
          sku: row.sku,
          name: row.name,
          category: row.category,
          outlets: {},
          minPrice: null,
          maxPrice: null,
          priceSpread: 0,
          priceSpreadPercent: 0,
        });
      }

      const item = map.get(matchKey)!;
      if (!item.sku && row.sku) item.sku = row.sku;
      if (!item.category && row.category) item.category = row.category;
      item.outlets[title] = row;
    }
  }

  const results: CrossOutletItem[] = [];
  for (const item of map.values()) {
    const prices = sheetTitles
      .map((t) => item.outlets[t]?.finalPrice)
      .filter((p): p is number => typeof p === 'number' && p > 0);

    if (prices.length > 0) {
      item.minPrice = Math.min(...prices);
      item.maxPrice = Math.max(...prices);
      item.priceSpread = item.maxPrice - item.minPrice;
      item.priceSpreadPercent =
        item.minPrice > 0 ? (item.priceSpread / item.minPrice) * 100 : 0;
    }
    results.push(item);
  }

  return results.sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

export function formatRupiah(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatCompactRupiah(value: number): string {
  if (!Number.isFinite(value)) return 'Rp 0';
  if (Math.abs(value) >= 1_000_000) {
    return `Rp ${(value / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  }
  if (Math.abs(value) >= 1_000) {
    return `Rp ${(value / 1_000).toFixed(0)} rb`;
  }
  return formatRupiah(value);
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toFixed(digits).replace('.', ',')}%`;
}

export function formatRelativeTime(timestamp: number | null): string {
  if (!timestamp) return 'Belum disinkronkan';
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 10) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

export function exportRowsToCsv(sheetTitle: string, rows: ComputedProductRow[]): void {
  const headers = [
    'Baris Sheet',
    'SKU / Kode',
    'Nama Produk',
    'Kategori',
    'Merk / Brand',
    'Unit / Satuan (Kolom D)',
    'HPP Akhir',
    'Partai',
    'Grosir',
    'Eceran',
    'Qty',
    'Biaya Packing / Tambahan',
    'Modal Efektif',
    'Biaya Admin Grab (Rp)',
    'Biaya Promosi (Rp)',
    'Rekomendasi Harga',
    'Harga Final',
    'Laba Bersih',
    'Margin Bersih (%)',
    'Markup (%)',
    'Selisih vs Eceran',
    'Status',
    'Upload Grab (Kolom T)',
  ];

  const escapeCsv = (val: unknown) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) =>
      [
        r.sheetRowNumber,
        r.sku,
        r.name,
        r.category,
        r.brand,
        r.unit,
        r.baseCost ?? '',
        r.partaiPrice ?? '',
        r.grosirPrice ?? '',
        r.eceranPrice ?? '',
        r.stock ?? '',
        r.rowExtraCost + r.outletExtraCost,
        Math.round(r.effectiveCost),
        Math.round(r.adminFeeAmount),
        Math.round(r.promoFeeAmount),
        Math.round(r.recommendedPrice),
        Math.round(r.finalPrice),
        Math.round(r.netProfit),
        r.netMarginPercent.toFixed(2),
        r.markupPercent.toFixed(2),
        r.deltaVsCurrent !== null ? Math.round(r.deltaVsCurrent) : '',
        r.status,
        r.grabUploaded ? 'Sudah' : 'Belum',
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `harga-jual-${sheetTitle.toLowerCase().replace(/\s+/g, '-')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
