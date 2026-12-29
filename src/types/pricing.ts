export const DEFAULT_SPREADSHEET_ID = '1NBnj9NhbBRjKPcnmmV5ac6VfH7LT3E-74YrwdD8GDzM';
export const DEFAULT_SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${DEFAULT_SPREADSHEET_ID}/edit?gid=0#gid=0`;
export const TARGET_OUTLET_NAMES = ['Pusat', 'TRK', 'SDK'] as const;
export const GRAB_CHECKLIST_COLUMN_INDEX = 19; // Kolom T (0-based: A=0 ... T=19)
export const PHOTO_SPREADSHEET_ID = '1mrD9sQK_Sffa1X1fzlCDmaJXs1Yj2q-XTNdi2sRGPos';
export const PHOTO_SHEET_GID = 1564332470;
export const PHOTO_COLUMN_INDEX = 23; // Kolom X (0-based: A=0 ... X=23)
export const PHOTO_DRIVE_FOLDER_ID = '1xYDYQfYIvFK8AxzfEFchdPg7wv58zfyI';

export interface ProductPhotoEntry {
  sku: string;
  imageUrl: string;
  thumbnailUrl?: string;
  fallbackUrls?: string[];
  originalUrl: string;
  driveFileId?: string;
  fileName?: string;
  source?: 'sheet' | 'drive_folder';
}

export interface ProductPhotoCatalogInfo {
  sheetTitle: string;
  skuColLetter: string;
  skuHeaderLabel: string;
  photoColLetter: string;
  photoHeaderLabel: string;
  headerRowNumber: number;
  totalMapped: number;
  sampleCellPreview?: string;
  driveFolderFileCount?: number;
  driveFolderError?: string;
  needsDriveReauth?: boolean;
}

export type PricingMode = 'markup' | 'margin';

export type RoundingRule =
  | 'none'
  | 'nearest_100'
  | 'nearest_500'
  | 'nearest_1000'
  | 'nearest_5000'
  | 'ceil_100'
  | 'ceil_500'
  | 'ceil_1000'
  | 'psych_900'
  | 'psych_500';

export interface OutletPricingRule {
  mode: PricingMode;
  targetPercent: number;
  extraCostPerUnit: number; // Biaya Packing per Item (Rp)
  adminFeePercent: number; // Biaya Admin Grab (%)
  promoFeePercent: number; // Biaya Promosi (%)
  channelFeePercent: number; // Total fee gabungan (admin + promo)
  taxPercent: number;
  rounding: RoundingRule;
  minMarginWarning: number;
}

export type ColumnRole =
  | 'sku'
  | 'name'
  | 'category'
  | 'brand'
  | 'unit'
  | 'baseCost'
  | 'partaiPrice'
  | 'grosirPrice'
  | 'eceranPrice'
  | 'extraCost'
  | 'currentPrice'
  | 'targetMargin'
  | 'stock';

export type ColumnMapping = Partial<Record<ColumnRole, number>>;

export interface SheetTabMeta {
  sheetId: number;
  title: string;
  rowCount: number;
  columnCount: number;
}

export interface SheetRawData {
  title: string;
  sheetId: number;
  rows: (string | number | boolean | null)[][];
  fetchedAt: number;
}

export interface SheetParseConfig {
  headerRowIndex: number; // 0-based index in raw rows
  mapping: ColumnMapping;
}

export interface ParsedProductRow {
  rowKey: string; // `${sheetTitle}:${sheetRowNumber}`
  sheetTitle: string;
  sheetRowNumber: number; // 1-based row number in Google Sheet
  sku: string;
  name: string;
  category: string;
  brand: string;
  unit: string;
  baseCost: number | null;
  partaiPrice: number | null;
  grosirPrice: number | null;
  eceranPrice: number | null;
  rowExtraCost: number;
  currentPrice: number | null;
  rowTargetMargin: number | null;
  stock: number | null;
  grabUploaded: boolean;
  rawCells: (string | number | boolean | null)[];
}

export interface ItemOverride {
  mode: 'price' | 'percent';
  value: number;
}

export type PriceStatus =
  | 'optimal'
  | 'below_target'
  | 'above_target'
  | 'underpriced'
  | 'no_cost';

export interface ComputedProductRow extends ParsedProductRow {
  effectiveCost: number;
  outletExtraCost: number;
  targetPercentUsed: number;
  formulaModeUsed: PricingMode;
  priceBeforeFees: number;
  requiredNetBeforeFee: number;
  isFlooredByEceran: boolean;
  priceWithFee: number;
  rawRecommendedPrice: number;
  recommendedPrice: number;
  finalPrice: number;
  taxAmount: number;
  adminFeeAmount: number;
  promoFeeAmount: number;
  adminFeePercentUsed: number;
  promoFeePercentUsed: number;
  channelFeeAmount: number;
  netRevenue: number;
  netProfit: number;
  netMarginPercent: number;
  markupPercent: number;
  deltaVsCurrent: number | null;
  deltaPercent: number | null;
  status: PriceStatus;
  hasOverride: boolean;
  override?: ItemOverride;
}

export type SyncIntervalOption = 0 | 30 | 60 | 300 | 900; // seconds, 0 = manual

export interface AppPreferences {
  spreadsheetId: string;
  autoSyncIntervalSec: SyncIntervalOption;
  outletRules: Record<string, OutletPricingRule>;
  sheetConfigs: Record<string, Record<string, SheetParseConfig>>; // spreadsheetId -> sheetTitle -> config
  overrides: Record<string, Record<string, ItemOverride>>; // spreadsheetId -> rowKey -> override
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export type ActiveView =
  | { type: 'outlet'; sheetTitle: string }
  | { type: 'compare' }
  | { type: 'calculator' };

export interface CrossOutletItem {
  matchKey: string;
  sku: string;
  name: string;
  category: string;
  outlets: Record<string, ComputedProductRow | undefined>;
  minPrice: number | null;
  maxPrice: number | null;
  priceSpread: number;
  priceSpreadPercent: number;
}
