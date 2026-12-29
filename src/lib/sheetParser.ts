import {
  GRAB_CHECKLIST_COLUMN_INDEX,
  type ColumnMapping,
  type ColumnRole,
  type ParsedProductRow,
  type SheetParseConfig,
  type SheetRawData,
} from '../types/pricing';

const HEADER_KEYWORDS = [
  'nama',
  'produk',
  'item',
  'menu',
  'barang',
  'kode',
  'sku',
  'kategori',
  'satuan',
  'unit',
  'hpp',
  'akhir',
  'modal',
  'beli',
  'pokok',
  'cost',
  'harga',
  'jual',
  'partai',
  'grosir',
  'eceran',
  'ecer',
  'margin',
  'markup',
  'profit',
  'laba',
  'ongkir',
  'biaya',
  'stok',
  'stock',
  'qty',
  'price',
  'name',
  'product',
  'category',
];

const ROLE_PATTERNS: Record<ColumnRole, RegExp[]> = {
  sku: [/^(kode|sku|id|barcode|kd\.?\s*barang|kode\s*produk|kode\s*item)$/i, /\b(sku|kode|barcode)\b/i],
  name: [
    /^(nama|nama\s*produk|nama\s*barang|nama\s*item|nama\s*menu|produk|barang|item|menu|product|name)$/i,
    /\b(nama|produk|barang|menu|item|product|deskripsi)\b/i,
  ],
  category: [
    /^(kategori|category|jenis|grup|group|tipe|type|divisi)$/i,
    /\b(kategori|category|jenis|grup|divisi)\b/i,
  ],
  brand: [
    /^(merk|merek|brand|nama\s*merk|nama\s*brand)$/i,
    /\b(merk|merek|brand)\b/i,
  ],
  unit: [/^(satuan|uom|unit|kemasan|ukuran|size|isi|pack)$/i, /\b(satuan|uom|kemasan)\b/i],
  baseCost: [
    /^(hpp\s*akhir|hpp|harga\s*modal|harga\s*beli|harga\s*pokok|modal|beli|cost|cogs|harga\s*dasar|harga\s*pusat|hb)$/i,
    /\b(hpp\s*akhir|hpp|modal|beli|pokok|cogs|cost|dasar)\b/i,
  ],
  partaiPrice: [
    /^(partai|harga\s*partai|hrg\.?\s*partai|jual\s*partai)$/i,
    /\bpartai\b/i,
  ],
  grosirPrice: [
    /^(grosir|harga\s*grosir|hrg\.?\s*grosir|jual\s*grosir)$/i,
    /\bgrosir\b/i,
  ],
  eceranPrice: [
    /^(eceran|ecer|harga\s*eceran|harga\s*ecer|hrg\.?\s*eceran|jual\s*eceran|retail)$/i,
    /\b(eceran|ecer|retail)\b/i,
  ],
  extraCost: [
    /^(ongkir|biaya\s*tambahan|biaya\s*kirim|biaya\s*packing|packing|packaging|kemasan|operasional|ekspedisi|freight|overhead|biaya)$/i,
    /\b(ongkir|kirim|packing|ekspedisi|overhead|operasional|tambahan)\b/i,
  ],
  currentPrice: [
    /^(harga\s*jual|hj|selling\s*price|het|srp|harga\s*sekarang|harga\s*saat\s*ini|harga\s*outlet|price|harga)$/i,
    /\b(jual|selling|het|srp|outlet)\b/i,
  ],
  targetMargin: [
    /^(margin|target\s*margin|markup|target\s*markup|persentase|%|profit\s*%)$/i,
    /\b(margin|markup)\b/i,
  ],
  stock: [/^(qty|stok|stock|jumlah|sisa|persediaan)$/i, /\b(qty|stok|stock|persediaan)\b/i],
};

export function parseGrabChecklistValue(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  if (value === null || value === undefined) return false;
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) return false;
  return (
    normalized === 'true' ||
    normalized === 'ya' ||
    normalized === 'yes' ||
    normalized === 'sudah' ||
    normalized === 'done' ||
    normalized === 'ok' ||
    normalized === '1' ||
    normalized === '✓' ||
    normalized === '✔' ||
    normalized === '☑' ||
    normalized === 'v' ||
    normalized === 'x'
  );
}

export function parseLocalizedNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'boolean') return null;

  let str = String(value).trim();
  if (!str || str === '-' || str === '–' || str === '—') return null;

  // Handle percentage strings cleanly
  const isPercent = str.endsWith('%');
  // Strip currency symbols, spaces, and non-numeric chars except digits, dot, comma, minus
  str = str.replace(/rp\.?/gi, '').replace(/idr/gi, '').replace(/%/g, '').replace(/\s+/g, '').trim();
  if (!str) return null;

  const isNegative = str.startsWith('(') && str.endsWith(')');
  if (isNegative) {
    str = '-' + str.slice(1, -1);
  }

  const hasDot = str.includes('.');
  const hasComma = str.includes(',');

  if (hasDot && hasComma) {
    // Whichever appears last is the decimal separator
    const lastDot = str.lastIndexOf('.');
    const lastComma = str.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Indonesian style: 15.000,50
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // US style: 15,000.50
      str = str.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    const parts = str.split(',');
    // If single comma with 1-2 digits after it, treat as decimal separator (e.g., 12,5)
    if (parts.length === 2 && parts[1].length <= 2) {
      str = parts[0] + '.' + parts[1];
    } else {
      // Thousands separator (e.g., 15,000)
      str = str.replace(/,/g, '');
    }
  } else if (hasDot && !hasComma) {
    const parts = str.split('.');
    // If multiple dots OR single dot followed by exactly 3 digits (e.g., 15.000 or 1.250.000)
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && !isPercent)) {
      str = str.replace(/\./g, '');
    }
  }

  const parsed = Number(str);
  if (!Number.isFinite(parsed)) return null;
  return parsed;
}

export function detectHeaderRowIndex(rows: (string | number | boolean | null)[][]): number {
  const maxScan = Math.min(rows.length, 15);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < maxScan; i++) {
    const row = rows[i] || [];
    let nonEmptyText = 0;
    let keywordMatches = 0;

    for (const cell of row) {
      if (cell === null || cell === undefined) continue;
      const text = String(cell).trim().toLowerCase();
      if (!text) continue;
      if (typeof cell === 'string' && Number.isNaN(Number(text.replace(/[.,\s]/g, '')))) {
        nonEmptyText += 1;
      }
      if (HEADER_KEYWORDS.some((kw) => text.includes(kw))) {
        keywordMatches += 1;
      }
    }

    const score = keywordMatches * 4 + nonEmptyText;
    if (score > bestScore && nonEmptyText >= 2) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

export function extractHeaders(raw: SheetRawData, headerRowIndex: number): string[] {
  const headerRow = raw.rows[headerRowIndex] || [];
  let maxCols = headerRow.length;
  // Also scan first 10 data rows in case trailing columns have empty header names
  const scanEnd = Math.min(raw.rows.length, headerRowIndex + 12);
  for (let i = headerRowIndex + 1; i < scanEnd; i++) {
    if ((raw.rows[i]?.length || 0) > maxCols) {
      maxCols = raw.rows[i].length;
    }
  }

  const headers: string[] = [];
  for (let c = 0; c < maxCols; c++) {
    const val = headerRow[c];
    const text = val !== null && val !== undefined ? String(val).trim() : '';
    headers.push(text || `Kolom ${c + 1}`);
  }
  return headers;
}

export function autoDetectColumnMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const usedIndices = new Set<number>();

  // Default fixed positions requested by user:
  // SKU = column 1 (index 0 / A), Nama Produk = column 3 (index 2 / C), Unit = column 4 (index 3 / D)
  if (headers.length >= 1) {
    mapping.sku = 0;
    usedIndices.add(0);
  }
  if (headers.length >= 3) {
    mapping.name = 2;
    usedIndices.add(2);
  }
  if (headers.length >= 4) {
    mapping.unit = 3;
    usedIndices.add(3);
  }

  // Priority order for remaining columns
  const roleOrder: ColumnRole[] = [
    'baseCost',
    'partaiPrice',
    'grosirPrice',
    'eceranPrice',
    'currentPrice',
    'extraCost',
    'targetMargin',
    'stock',
    'category',
    'brand',
    'unit',
  ];

  // Pass 1: exact regex matches
  for (const role of roleOrder) {
    const patterns = ROLE_PATTERNS[role];
    const exactIdx = headers.findIndex((h, idx) => {
      if (usedIndices.has(idx)) return false;
      const clean = h.trim();
      return patterns[0].test(clean);
    });
    if (exactIdx !== -1) {
      mapping[role] = exactIdx;
      usedIndices.add(exactIdx);
    }
  }

  // Pass 2: partial/keyword regex matches
  for (const role of roleOrder) {
    if (mapping[role] !== undefined) continue;
    const patterns = ROLE_PATTERNS[role];
    const matchIdx = headers.findIndex((h, idx) => {
      if (usedIndices.has(idx)) return false;
      const clean = h.trim();
      // Prevent "harga jual" from grabbing "harga modal" and vice versa
      if (role === 'currentPrice' && /\b(modal|beli|hpp|pokok|dasar)\b/i.test(clean)) return false;
      if (role === 'baseCost' && /\b(jual|selling|het|srp|retail)\b/i.test(clean)) return false;
      return patterns[1].test(clean);
    });
    if (matchIdx !== -1) {
      mapping[role] = matchIdx;
      usedIndices.add(matchIdx);
    }
  }

  // Fallback for product name only if sheet has fewer than 3 columns
  if (mapping.name === undefined && headers.length > 0) {
    const fallbackIdx = headers.findIndex((_, idx) => !usedIndices.has(idx));
    if (fallbackIdx !== -1) {
      mapping.name = fallbackIdx;
    }
  }

  return mapping;
}

export function getOrDetectSheetConfig(
  raw: SheetRawData,
  savedConfig?: SheetParseConfig
): { config: SheetParseConfig; headers: string[] } {
  const headerRowIndex =
    savedConfig && savedConfig.headerRowIndex >= 0 && savedConfig.headerRowIndex < raw.rows.length
      ? savedConfig.headerRowIndex
      : detectHeaderRowIndex(raw.rows);

  const headers = extractHeaders(raw, headerRowIndex);

  const autoMapping = autoDetectColumnMapping(headers);

  if (savedConfig && Object.keys(savedConfig.mapping).length > 0) {
    // Merge newly supported roles (unit, partaiPrice, grosirPrice, eceranPrice, stock) if missing in saved config
    const merged: ColumnMapping = { ...savedConfig.mapping };
    const fillIfMissing: ColumnRole[] = [
      'unit',
      'category',
      'brand',
      'partaiPrice',
      'grosirPrice',
      'eceranPrice',
      'stock',
    ];
    for (const role of fillIfMissing) {
      if (merged[role] === undefined && autoMapping[role] !== undefined) {
        merged[role] = autoMapping[role];
      }
    }
    return {
      config: { headerRowIndex, mapping: merged },
      headers,
    };
  }

  return {
    config: { headerRowIndex, mapping: autoMapping },
    headers,
  };
}

export function parseSheetRows(
  raw: SheetRawData,
  config: SheetParseConfig
): ParsedProductRow[] {
  const { headerRowIndex, mapping } = config;
  const rows: ParsedProductRow[] = [];

  for (let i = headerRowIndex + 1; i < raw.rows.length; i++) {
    const rawCells = raw.rows[i] || [];
    // Skip completely empty rows
    const hasAnyValue = rawCells.some(
      (cell) => cell !== null && cell !== undefined && String(cell).trim() !== ''
    );
    if (!hasAnyValue) continue;

    const getCell = (colIdx?: number) =>
      colIdx !== undefined && colIdx >= 0 ? rawCells[colIdx] : undefined;

    const skuRaw = getCell(mapping.sku);
    const nameRaw = getCell(mapping.name);
    const catRaw = getCell(mapping.category);
    const brandRaw = getCell(mapping.brand);
    const unitRaw = getCell(mapping.unit);

    const sku = skuRaw !== null && skuRaw !== undefined ? String(skuRaw).trim() : '';
    const name = nameRaw !== null && nameRaw !== undefined ? String(nameRaw).trim() : '';

    // Skip summary/total rows commonly placed at the bottom of Indonesian sheets
    const combinedLabel = `${sku} ${name}`.toLowerCase().trim();
    if (
      /^(total|grand\s*total|jumlah|sub\s*total|rata[\s-]*rata|average)$/i.test(name.trim()) ||
      (combinedLabel === '' && parseLocalizedNumber(getCell(mapping.baseCost)) === null)
    ) {
      continue;
    }

    const baseCost = parseLocalizedNumber(getCell(mapping.baseCost));
    const partaiPrice = parseLocalizedNumber(getCell(mapping.partaiPrice));
    const grosirPrice = parseLocalizedNumber(getCell(mapping.grosirPrice));
    const eceranPrice = parseLocalizedNumber(getCell(mapping.eceranPrice));
    const rowExtraCost = parseLocalizedNumber(getCell(mapping.extraCost)) ?? 0;
    const mappedCurrentPrice = parseLocalizedNumber(getCell(mapping.currentPrice));
    const currentPrice = mappedCurrentPrice ?? eceranPrice;
    const stock = parseLocalizedNumber(getCell(mapping.stock));

    let rowTargetMargin = parseLocalizedNumber(getCell(mapping.targetMargin));
    // Google Sheets unformatted percentage cells return 0.25 for 25%
    if (rowTargetMargin !== null && rowTargetMargin > 0 && rowTargetMargin < 1) {
      const originalCell = getCell(mapping.targetMargin);
      if (typeof originalCell === 'number') {
        rowTargetMargin = Math.round(rowTargetMargin * 10000) / 100;
      }
    }

    const sheetRowNumber = i + 1;
    const grabUploaded = parseGrabChecklistValue(rawCells[GRAB_CHECKLIST_COLUMN_INDEX]);
    rows.push({
      rowKey: `${raw.title}:${sheetRowNumber}`,
      sheetTitle: raw.title,
      sheetRowNumber,
      sku,
      name: name || sku || `Baris ${sheetRowNumber}`,
      category: catRaw !== null && catRaw !== undefined ? String(catRaw).trim() : '',
      brand: brandRaw !== null && brandRaw !== undefined ? String(brandRaw).trim() : '',
      unit: unitRaw !== null && unitRaw !== undefined ? String(unitRaw).trim() : '',
      baseCost,
      partaiPrice,
      grosirPrice,
      eceranPrice,
      rowExtraCost,
      currentPrice,
      rowTargetMargin,
      stock,
      grabUploaded,
      rawCells,
    });
  }

  return rows;
}
