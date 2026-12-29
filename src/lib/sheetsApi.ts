import type {
  ProductPhotoCatalogInfo,
  ProductPhotoEntry,
  SheetRawData,
  SheetTabMeta,
} from '../types/pricing';

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }

  // Raw ID validation
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function columnIndexToLetter(index: number): string {
  let n = index;
  let letters = '';
  while (n >= 0) {
    letters = String.fromCharCode((n % 26) + 65) + letters;
    n = Math.floor(n / 26) - 1;
  }
  return letters;
}

function quoteSheetName(title: string): string {
  const escaped = title.replace(/'/g, "''");
  return `'${escaped}'`;
}

async function handleApiError(res: Response): Promise<never> {
  let detail = '';
  try {
    const json = await res.json();
    detail = json?.error?.message || '';
  } catch {
    detail = '';
  }

  if (res.status === 401) {
    throw new SheetsApiError(
      'Sesi akses Google Sheets telah berakhir. Silakan hubungkan ulang akun Google Anda.',
      401
    );
  }
  if (res.status === 403) {
    throw new SheetsApiError(
      detail ||
        'Akun Google ini tidak memiliki izin untuk mengakses spreadsheet tersebut. Pastikan file sudah dibagikan ke email Anda.',
      403
    );
  }
  if (res.status === 404) {
    throw new SheetsApiError(
      'Spreadsheet tidak ditemukan. Periksa kembali URL atau ID spreadsheet.',
      404
    );
  }
  throw new SheetsApiError(
    detail || `Gagal menghubungi Google Sheets API (kode ${res.status}).`,
    res.status
  );
}

export interface SpreadsheetMetadata {
  title: string;
  spreadsheetId: string;
  sheets: SheetTabMeta[];
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=properties.title,sheets(properties(sheetId,title,gridProperties))`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    await handleApiError(res);
  }

  const data = await res.json();
  const sheets: SheetTabMeta[] = (data.sheets || []).map((s: any) => ({
    sheetId: s.properties?.sheetId ?? 0,
    title: s.properties?.title ?? 'Sheet',
    rowCount: s.properties?.gridProperties?.rowCount ?? 0,
    columnCount: s.properties?.gridProperties?.columnCount ?? 0,
  }));

  return {
    spreadsheetId,
    title: data.properties?.title || 'Spreadsheet Tanpa Judul',
    sheets,
  };
}

export async function fetchSheetsValuesBatch(
  spreadsheetId: string,
  sheets: SheetTabMeta[],
  accessToken: string
): Promise<Record<string, SheetRawData>> {
  if (sheets.length === 0) return {};

  const params = new URLSearchParams();
  sheets.forEach((s) => {
    params.append('ranges', quoteSheetName(s.title));
  });
  params.set('valueRenderOption', 'UNFORMATTED_VALUE');
  params.set('dateTimeRenderOption', 'FORMATTED_STRING');

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values:batchGet?${params.toString()}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    await handleApiError(res);
  }

  const data = await res.json();
  const valueRanges: any[] = data.valueRanges || [];
  const fetchedAt = Date.now();
  const result: Record<string, SheetRawData> = {};

  sheets.forEach((sheet, idx) => {
    const rangeObj = valueRanges[idx];
    const rawRows: (string | number | boolean | null)[][] = rangeObj?.values || [];
    result[sheet.title] = {
      title: sheet.title,
      sheetId: sheet.sheetId,
      rows: rawRows,
      fetchedAt,
    };
  });

  return result;
}

export interface BatchUpdateRangeItem {
  range: string;
  values: (string | number | boolean)[][];
}

export async function batchUpdateSheetValues(
  spreadsheetId: string,
  updates: BatchUpdateRangeItem[],
  accessToken: string
): Promise<{ totalUpdatedCells: number }> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values:batchUpdate`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: updates,
    }),
  });

  if (!res.ok) {
    await handleApiError(res);
  }

  const data = await res.json();
  return {
    totalUpdatedCells: data.totalUpdatedCells ?? 0,
  };
}

export function buildCellRange(
  sheetTitle: string,
  colIndex: number,
  startRow1Based: number,
  endRow1Based: number
): string {
  const colLetter = columnIndexToLetter(colIndex);
  return `${quoteSheetName(sheetTitle)}!${colLetter}${startRow1Based}:${colLetter}${endRow1Based}`;
}

export function buildSingleCellRange(
  sheetTitle: string,
  colIndex: number,
  row1Based: number
): string {
  const colLetter = columnIndexToLetter(colIndex);
  return `${quoteSheetName(sheetTitle)}!${colLetter}${row1Based}`;
}

export async function updateGrabChecklistCell(
  spreadsheetId: string,
  sheetId: number,
  currentColumnCount: number,
  colIndex: number,
  row1Based: number,
  checked: boolean,
  accessToken: string
): Promise<{ expandedColumnCount?: number }> {
  const requests: Record<string, unknown>[] = [];
  let expandedColumnCount: number | undefined;

  // Ensure the sheet has at least colIndex + 1 columns (e.g., 20 columns for column T)
  if (currentColumnCount > 0 && currentColumnCount <= colIndex) {
    expandedColumnCount = colIndex + 1;
    requests.push({
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: {
            columnCount: expandedColumnCount,
          },
        },
        fields: 'gridProperties.columnCount',
      },
    });
  }

  // Write native boolean value AND apply BOOLEAN checkbox validation in one atomic request
  requests.push({
    updateCells: {
      rows: [
        {
          values: [
            {
              userEnteredValue: { boolValue: checked },
              dataValidation: {
                condition: { type: 'BOOLEAN' },
                strict: false,
                showCustomUi: true,
              },
            },
          ],
        },
      ],
      fields: 'userEnteredValue,dataValidation',
      start: {
        sheetId,
        rowIndex: row1Based - 1,
        columnIndex: colIndex,
      },
    },
  });

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}:batchUpdate`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ requests }),
  });

  if (!res.ok) {
    await handleApiError(res);
  }

  return { expandedColumnCount };
}

export function normalizeSkuKey(raw: string): string {
  return raw.replace(/^'+/, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function columnLettersToIndex(letters: string): number {
  let index = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    index = index * 26 + (upper.charCodeAt(i) - 64);
  }
  return index - 1;
}

function splitTopLevelFormulaArgs(argsStr: string): string[] {
  const args: string[] = [];
  let current = '';
  let inQuotes = false;
  let depth = 0;

  for (let i = 0; i < argsStr.length; i++) {
    const ch = argsStr[i];
    if (ch === '"') {
      if (inQuotes && argsStr[i + 1] === '"') {
        current += '""';
        i++;
        continue;
      }
      inQuotes = !inQuotes;
      current += ch;
      continue;
    }
    if (!inQuotes) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if ((ch === ',' || ch === ';') && depth === 0) {
        args.push(current.trim());
        current = '';
        continue;
      }
    }
    current += ch;
  }
  if (current.trim()) args.push(current.trim());
  return args;
}

function evaluateSimpleFormulaExpr(
  expr: string,
  formattedRows: (string | number | boolean | null)[][],
  depth = 0
): string {
  if (depth > 4) return '';
  const trimmed = expr.trim();
  if (!trimmed) return '';

  // Handle quoted string literal
  if (/^"([^"]|"")*"$/.test(trimmed)) {
    return trimmed.slice(1, -1).replace(/""/g, '"');
  }
  if (/^'([^']|'')*'$/.test(trimmed)) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }

  // Split by top-level & concatenation
  const parts: string[] = [];
  let current = '';
  let inQuotes = false;
  let parenDepth = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
      continue;
    }
    if (!inQuotes) {
      if (ch === '(') parenDepth++;
      else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
      else if (ch === '&' && parenDepth === 0) {
        parts.push(current.trim());
        current = '';
        continue;
      }
    }
    current += ch;
  }
  if (parts.length > 0) {
    parts.push(current.trim());
    return parts
      .map((p) => evaluateSimpleFormulaExpr(p, formattedRows, depth + 1))
      .join('');
  }

  // Handle CONCAT / CONCATENATE(...)
  const concatMatch = trimmed.match(/^(?:CONCAT|CONCATENATE)\s*\(([\s\S]+)\)$/i);
  if (concatMatch) {
    return splitTopLevelFormulaArgs(concatMatch[1])
      .map((a) => evaluateSimpleFormulaExpr(a, formattedRows, depth + 1))
      .join('');
  }

  // Handle simple cell reference like W2, $W$2, $W2, W$2
  const cellRefMatch = trimmed.match(/^\$?([A-Za-z]{1,3})\$?(\d+)$/);
  if (cellRefMatch) {
    const colIdx = columnLettersToIndex(cellRefMatch[1]);
    const rowIdx = parseInt(cellRefMatch[2], 10) - 1;
    const val = formattedRows[rowIdx]?.[colIdx];
    return val === null || val === undefined ? '' : String(val).trim();
  }

  return trimmed;
}

function extractUrlFromCellFormula(
  raw: string,
  formattedRows: (string | number | boolean | null)[][]
): string {
  const trimmed = raw.trim();
  const wrapperMatch = trimmed.match(/^=\s*(?:IMAGE|HYPERLINK)\s*\(([\s\S]+)\)\s*$/i);
  if (wrapperMatch && wrapperMatch[1]) {
    const args = splitTopLevelFormulaArgs(wrapperMatch[1]);
    if (args[0]) {
      return evaluateSimpleFormulaExpr(args[0], formattedRows).trim();
    }
  }
  if (trimmed.startsWith('=')) {
    return evaluateSimpleFormulaExpr(trimmed.slice(1), formattedRows).trim();
  }
  return trimmed;
}

function extractGoogleDriveFileIdFromUrl(urlStr: string): string | null {
  const normalized = /^https?:\/\//i.test(urlStr) ? urlStr : `https://${urlStr}`;
  try {
    const u = new URL(normalized);
    const host = u.hostname.toLowerCase();
    const isDriveHost =
      /(^|\.)drive\.google\.com$/.test(host) ||
      /(^|\.)drive\.usercontent\.google\.com$/.test(host) ||
      /(^|\.)docs\.google\.com$/.test(host) ||
      /(^|\.)googleusercontent\.com$/.test(host);

    if (!isDriveHost) return null;

    const fileMatch = u.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch && fileMatch[1]) return fileMatch[1];

    const dMatch = u.pathname.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (dMatch && dMatch[1]) return dMatch[1].split('=')[0];

    const idParam = u.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) return idParam;
  } catch {
    return null;
  }
  return null;
}

function extractBareGoogleDriveFileId(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned || cleaned.startsWith('=') || /^https?:\/\//i.test(cleaned)) {
    return null;
  }

  // Handle single or comma/semicolon/newline-separated Drive IDs (or "id=XXXXX")
  const candidates = cleaned
    .split(/[\s,;]+/)
    .map((part) => part.replace(/^["']+|["']+$/g, '').replace(/^id=/i, '').trim())
    .filter(Boolean);

  for (const token of candidates) {
    // Google Drive IDs are typically 25-44 chars (allow 15-120 for older IDs) and contain letters
    if (/^[a-zA-Z0-9_-]{15,120}$/.test(token) && /[a-zA-Z]/.test(token)) {
      return token;
    }
  }

  return null;
}

function buildDrivePhotoEntry(
  sku: string,
  driveId: string,
  originalUrl?: string
): ProductPhotoEntry {
  const encodedId = encodeURIComponent(driveId);
  return {
    sku,
    driveFileId: driveId,
    imageUrl: `https://drive.google.com/thumbnail?id=${encodedId}&sz=w1000`,
    fallbackUrls: [
      `https://lh3.googleusercontent.com/d/${encodedId}=w1000`,
      `https://drive.usercontent.google.com/download?id=${encodedId}&export=view`,
      `https://drive.google.com/uc?export=view&id=${encodedId}`,
    ],
    originalUrl: originalUrl || `https://drive.google.com/file/d/${encodedId}/view`,
  };
}

function toSafePhotoEntry(
  sku: string,
  cellValue: unknown,
  formattedRows: (string | number | boolean | null)[][]
): ProductPhotoEntry | null {
  if (cellValue === null || cellValue === undefined) return null;
  const rawStr = String(cellValue).trim();
  if (!rawStr) return null;

  const extracted = extractUrlFromCellFormula(rawStr, formattedRows);
  if (!extracted) return null;

  // 1. Check if extracted value is a direct http(s) URL (including Google Drive URLs)
  if (/^https?:\/\//i.test(extracted)) {
    let parsed: URL;
    try {
      parsed = new URL(extracted);
    } catch {
      return null;
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }

    const safeOriginal = parsed.toString();
    const driveId = extractGoogleDriveFileIdFromUrl(safeOriginal);
    if (driveId) {
      return buildDrivePhotoEntry(sku, driveId, safeOriginal);
    }

    return {
      sku,
      imageUrl: safeOriginal,
      originalUrl: safeOriginal,
    };
  }

  // 2. Check if extracted value is a scheme-less Google Drive URL (e.g., drive.google.com/file/d/ID/view)
  if (/^(drive|docs)\.google\.com\//i.test(extracted) || /googleusercontent\.com\//i.test(extracted)) {
    const driveId = extractGoogleDriveFileIdFromUrl(extracted);
    if (driveId) {
      return buildDrivePhotoEntry(sku, driveId, `https://${extracted}`);
    }
  }

  // 3. Check if cell value is a bare Google Drive file ID
  const bareDriveId = extractBareGoogleDriveFileId(extracted);
  if (bareDriveId) {
    return buildDrivePhotoEntry(sku, bareDriveId);
  }

  return null;
}

function detectPhotoSkuColumnIndex(rows: (string | number | boolean | null)[][]): {
  headerRowIndex: number;
  skuColIndex: number;
  skuHeaderLabel: string;
} {
  const maxScan = Math.min(rows.length, 15);
  const priorities: RegExp[] = [
    /^sku$/i,
    /^(kode\s*produk|kode\s*barang|kode\s*item|kd\.?\s*barang|kd\.?\s*produk)$/i,
    /\bsku\b/i,
    /^(kode|barcode)$/i,
    /\b(kode|barcode)\b/i,
    /^id$/i,
  ];

  let best: { headerRowIndex: number; skuColIndex: number; skuHeaderLabel: string; rank: number } | null = null;

  for (let r = 0; r < maxScan; r++) {
    const row = rows[r] || [];
    for (let c = 0; c < row.length; c++) {
      const raw = row[c];
      if (raw === null || raw === undefined) continue;
      const text = String(raw).trim();
      if (!text) continue;
      for (let rank = 0; rank < priorities.length; rank++) {
        if (priorities[rank].test(text)) {
          if (!best || rank < best.rank) {
            best = { headerRowIndex: r, skuColIndex: c, skuHeaderLabel: text, rank };
          }
          break;
        }
      }
    }
  }

  if (best) {
    return {
      headerRowIndex: best.headerRowIndex,
      skuColIndex: best.skuColIndex,
      skuHeaderLabel: best.skuHeaderLabel,
    };
  }

  const fallbackLabel = rows[0]?.[0] ? String(rows[0][0]).trim() : '';
  return { headerRowIndex: 0, skuColIndex: 0, skuHeaderLabel: fallbackLabel };
}

export interface ProductPhotoCatalogResult {
  map: Record<string, ProductPhotoEntry>;
  rawCellBySku: Record<string, string>;
  info: ProductPhotoCatalogInfo;
}

export async function fetchProductPhotosBySku(
  spreadsheetId: string,
  targetGid: number,
  photoColIndex: number,
  accessToken: string
): Promise<ProductPhotoCatalogResult> {
  const meta = await fetchSpreadsheetMetadata(spreadsheetId, accessToken);
  const targetSheet =
    meta.sheets.find((s) => s.sheetId === targetGid) || meta.sheets[0];

  if (!targetSheet) {
    throw new SheetsApiError('Sheet foto produk tidak ditemukan.', 404);
  }

  const encodedRange = encodeURIComponent(quoteSheetName(targetSheet.title));
  const baseUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodedRange}`;

  const fetchRenderOption = async (option: 'FORMATTED_VALUE' | 'FORMULA') => {
    const params = new URLSearchParams();
    params.set('valueRenderOption', option);
    params.set('dateTimeRenderOption', 'FORMATTED_STRING');
    const res = await fetch(`${baseUrl}?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      await handleApiError(res);
    }
    const data = await res.json();
    return (data.values || []) as (string | number | boolean | null)[][];
  };

  // Fetch both evaluated display values (catches formulas returning Drive IDs/URLs)
  // and raw formulas (catches =IMAGE("...") and =HYPERLINK("...", ...) including cell references)
  const [formattedRows, formulaRows] = await Promise.all([
    fetchRenderOption('FORMATTED_VALUE'),
    fetchRenderOption('FORMULA'),
  ]);

  const { headerRowIndex, skuColIndex, skuHeaderLabel } =
    detectPhotoSkuColumnIndex(formattedRows);
  const photoHeaderLabel =
    formattedRows[headerRowIndex]?.[photoColIndex] !== undefined &&
    formattedRows[headerRowIndex]?.[photoColIndex] !== null
      ? String(formattedRows[headerRowIndex][photoColIndex]).trim()
      : '';

  const totalRows = Math.max(formattedRows.length, formulaRows.length);
  const map: Record<string, ProductPhotoEntry> = {};
  const rawCellBySku: Record<string, string> = {};
  let sampleCellPreview: string | undefined;

  for (let i = headerRowIndex + 1; i < totalRows; i++) {
    const fRow = formattedRows[i] || [];
    const rRow = formulaRows[i] || [];

    const rawPhotoCandidate = fRow[photoColIndex] ?? rRow[photoColIndex];
    const rawPhotoText =
      rawPhotoCandidate !== undefined && rawPhotoCandidate !== null
        ? String(rawPhotoCandidate).trim()
        : '';
    if (!sampleCellPreview && rawPhotoText) {
      sampleCellPreview = rawPhotoText.slice(0, 60);
    }

    const skuRaw = fRow[skuColIndex] ?? rRow[skuColIndex];
    if (skuRaw === null || skuRaw === undefined) continue;

    const sku = String(skuRaw).trim();
    if (!sku) continue;

    const key = normalizeSkuKey(sku);
    if (rawPhotoText && !rawCellBySku[key]) {
      rawCellBySku[key] = rawPhotoText;
    }

    // Prefer FORMULA when it has =IMAGE/=HYPERLINK or cell refs, otherwise FORMATTED_VALUE
    const entry =
      toSafePhotoEntry(sku, rRow[photoColIndex], formattedRows) ||
      toSafePhotoEntry(sku, fRow[photoColIndex], formattedRows);

    if (!entry) continue;

    map[key] = { ...entry, source: 'sheet' };
  }

  return {
    map,
    rawCellBySku,
    info: {
      sheetTitle: targetSheet.title,
      skuColLetter: columnIndexToLetter(skuColIndex),
      skuHeaderLabel,
      photoColLetter: columnIndexToLetter(photoColIndex),
      photoHeaderLabel,
      headerRowNumber: headerRowIndex + 1,
      totalMapped: Object.keys(map).length,
      sampleCellPreview,
    },
  };
}
