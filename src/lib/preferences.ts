import {
  AppPreferences,
  DEFAULT_SPREADSHEET_ID,
  OutletPricingRule,
} from '../types/pricing';
import {
  DEFAULT_GRAB_ADMIN_FEE_PERCENT,
  DEFAULT_PACKING_COST_PER_ITEM,
  DEFAULT_PROMO_FEE_PERCENT,
  DEFAULT_TARGET_MARGIN_PERCENT,
  getDefaultRuleForOutlet,
} from './pricing';

const STORAGE_KEY = 'harga_outlet_preferences_v2';
const LEGACY_STORAGE_KEY = 'harga_outlet_preferences_v1';

export function getDefaultPreferences(): AppPreferences {
  return {
    spreadsheetId: DEFAULT_SPREADSHEET_ID,
    autoSyncIntervalSec: 60,
    outletRules: {
      Pusat: getDefaultRuleForOutlet('Pusat'),
      TRK: getDefaultRuleForOutlet('TRK'),
      SDK: getDefaultRuleForOutlet('SDK'),
    },
    sheetConfigs: {},
    overrides: {},
  };
}

function normalizeRule(
  rule: Partial<OutletPricingRule> | undefined,
  fallback: OutletPricingRule
): OutletPricingRule {
  if (!rule) return fallback;
  const adminFeePercent =
    typeof rule.adminFeePercent === 'number'
      ? rule.adminFeePercent
      : DEFAULT_GRAB_ADMIN_FEE_PERCENT;
  const promoFeePercent =
    typeof rule.promoFeePercent === 'number'
      ? rule.promoFeePercent
      : DEFAULT_PROMO_FEE_PERCENT;
  const extraCostPerUnit =
    typeof rule.extraCostPerUnit === 'number'
      ? rule.extraCostPerUnit
      : DEFAULT_PACKING_COST_PER_ITEM;
  const targetPercent =
    typeof rule.targetPercent === 'number'
      ? rule.targetPercent
      : DEFAULT_TARGET_MARGIN_PERCENT;

  return {
    ...fallback,
    ...rule,
    targetPercent,
    adminFeePercent,
    promoFeePercent,
    extraCostPerUnit,
    channelFeePercent: adminFeePercent + promoFeePercent,
  };
}

export function loadPreferences(): AppPreferences {
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<AppPreferences>;
      const defaults = getDefaultPreferences();

      const mergedRules: Record<string, OutletPricingRule> = { ...defaults.outletRules };
      const savedRules = parsed.outletRules || {};
      for (const key of Object.keys(defaults.outletRules)) {
        mergedRules[key] = normalizeRule(savedRules[key], defaults.outletRules[key]);
      }
      for (const key of Object.keys(savedRules)) {
        if (!mergedRules[key]) {
          mergedRules[key] = normalizeRule(savedRules[key], getDefaultRuleForOutlet(key));
        }
      }

      return {
        spreadsheetId: parsed.spreadsheetId || defaults.spreadsheetId,
        autoSyncIntervalSec:
          typeof parsed.autoSyncIntervalSec === 'number'
            ? (parsed.autoSyncIntervalSec as AppPreferences['autoSyncIntervalSec'])
            : defaults.autoSyncIntervalSec,
        outletRules: mergedRules,
        sheetConfigs: parsed.sheetConfigs || {},
        overrides: parsed.overrides || {},
      };
    }

    // Migrate from v1: preserve spreadsheetId, sync interval, and manual overrides,
    // while applying new defaults (margin 20%, Grab Admin 8%, Promosi 5%, Packing Rp1.000,
    // SKU = col 1, Nama Produk = col 3).
    const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY);
    const defaults = getDefaultPreferences();
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1) as Partial<AppPreferences>;
      return {
        ...defaults,
        spreadsheetId: parsedV1.spreadsheetId || defaults.spreadsheetId,
        autoSyncIntervalSec:
          typeof parsedV1.autoSyncIntervalSec === 'number'
            ? (parsedV1.autoSyncIntervalSec as AppPreferences['autoSyncIntervalSec'])
            : defaults.autoSyncIntervalSec,
        overrides: parsedV1.overrides || {},
      };
    }

    return defaults;
  } catch {
    return getDefaultPreferences();
  }
}

export function savePreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function getRuleForSheet(
  prefs: AppPreferences,
  sheetTitle: string
): OutletPricingRule {
  if (prefs.outletRules[sheetTitle]) {
    return prefs.outletRules[sheetTitle];
  }
  // Case-insensitive match
  const foundKey = Object.keys(prefs.outletRules).find(
    (k) => k.toLowerCase() === sheetTitle.toLowerCase()
  );
  if (foundKey) {
    return prefs.outletRules[foundKey];
  }
  return getDefaultRuleForOutlet(sheetTitle);
}
