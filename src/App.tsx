import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  RefreshCw,
  Store,
  Calculator,
  Settings,
  LogOut,
  Menu,
  X,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  UserRound,
} from 'lucide-react';
import {
  GRAB_CHECKLIST_COLUMN_INDEX,
  PHOTO_COLUMN_INDEX,
  PHOTO_DRIVE_FOLDER_ID,
  PHOTO_SHEET_GID,
  PHOTO_SPREADSHEET_ID,
  TARGET_OUTLET_NAMES,
  type ActiveView,
  type AppPreferences,
  type ComputedProductRow,
  type ItemOverride,
  type OutletPricingRule,
  type ProductPhotoCatalogInfo,
  type ProductPhotoEntry,
  type SheetParseConfig,
  type SheetRawData,
  type SheetTabMeta,
  type SyncIntervalOption,
  type SyncStatus,
} from './types/pricing';
import {
  clearAccessToken,
  getAccessToken,
  getRememberedGoogleHint,
  getSilentAttemptPromise,
  googleSignIn,
  initAuth,
  logout,
  trySilentGoogleAccessToken,
} from './lib/firebaseAuth';
import {
  SheetsApiError,
  batchUpdateSheetValues,
  buildSingleCellRange,
  fetchProductPhotosBySku,
  fetchSheetsValuesBatch,
  fetchSpreadsheetMetadata,
  normalizeSkuKey,
  updateGrabChecklistCell,
} from './lib/sheetsApi';
import {
  DriveApiError,
  buildPhotoEntryFromDriveFile,
  fetchDriveFolderImages,
} from './lib/driveApi';
import { getOrDetectSheetConfig, parseSheetRows } from './lib/sheetParser';
import { computeProductRow, formatRelativeTime } from './lib/pricing';
import {
  getRuleForSheet,
  loadPreferences,
  savePreferences,
} from './lib/preferences';
import { SignedOutLanding } from './components/SignedOutLanding';
import { OutletTableView } from './components/OutletTableView';
import { clearThumbnailBlobCache } from './components/ProductThumbnail';
import { QuickCalculatorView } from './components/QuickCalculatorView';
import { ProductDetailDrawer } from './components/ProductDetailDrawer';
import { ColumnMappingModal } from './components/ColumnMappingModal';
import { SyncSettingsModal } from './components/SyncSettingsModal';
import { ConfirmSheetUpdateModal } from './components/ConfirmSheetUpdateModal';
import { OutletLoginScreen } from './components/OutletLoginScreen';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { ProductPhotoModal } from './components/ProductPhotoModal';
import type { OutletAccount } from './lib/outletAuth';

export default function App() {
  // Layer 1: Dashboard outlet user session (in-memory only, never persisted)
  const [outletAccount, setOutletAccount] = useState<OutletAccount | null>(null);
  const [showChangePassword, setShowChangePassword] = useState(false);

  // Layer 2: Google Sheets OAuth state
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [googleEmail, setGoogleEmail] = useState<string | null>(() =>
    getRememberedGoogleHint()
  );
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Preferences (UI rules, mappings, overrides, spreadsheet ID — NO tokens)
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadPreferences());

  // Live Google Sheets state
  const [spreadsheetTitle, setSpreadsheetTitle] = useState<string>('Spreadsheet Outlet');
  const [allSheetTabs, setAllSheetTabs] = useState<SheetTabMeta[]>([]);
  const [rawSheets, setRawSheets] = useState<Record<string, SheetRawData>>({});
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<{ message: string; isAuthError?: boolean } | null>(null);
  const [missingTargets, setMissingTargets] = useState<string[]>([]);

  // Relative clock tick for "Baru saja / 1 mnt lalu"
  const [, setClockTick] = useState(0);

  // Navigation & modals
  const [activeView, setActiveView] = useState<ActiveView>({
    type: 'outlet',
    sheetTitle: 'Pusat',
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null);
  const [photoRowKey, setPhotoRowKey] = useState<string | null>(null);
  const [photoMap, setPhotoMap] = useState<Record<string, ProductPhotoEntry>>({});
  const [photoCatalogInfo, setPhotoCatalogInfo] = useState<ProductPhotoCatalogInfo | null>(null);
  const [isLoadingPhotos, setIsLoadingPhotos] = useState(false);
  const [photoSyncError, setPhotoSyncError] = useState<string | null>(null);
  const [showMappingModal, setShowMappingModal] = useState(false);
  const [showSyncSettings, setShowSyncSettings] = useState(false);
  const [showConfirmUpdate, setShowConfirmUpdate] = useState(false);
  const [isUpdatingSheet, setIsUpdatingSheet] = useState(false);
  const [savingGrabRowKeys, setSavingGrabRowKeys] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const isSyncingRef = useRef(false);
  const isSyncingPhotosRef = useRef(false);
  const pendingGrabTogglesRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3800);
  }, []);

  // Persist UI preferences
  useEffect(() => {
    savePreferences(prefs);
  }, [prefs]);

  // Update relative time label every 15 seconds
  useEffect(() => {
    const id = window.setInterval(() => setClockTick((n) => n + 1), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Initialize Google auth listener (silently restores access token for returning Google accounts)
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken, emailHint) => {
        setUser(signedInUser);
        setGoogleEmail(signedInUser?.email || emailHint || null);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      (knownEmailHint) => {
        setUser(null);
        setGoogleEmail(knownEmailHint);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  // Core Google Sheets sync function
  const syncFromSheets = useCallback(
    async (options?: {
      spreadsheetIdOverride?: string;
      tokenOverride?: string;
      outletAccountOverride?: OutletAccount;
      silent?: boolean;
    }) => {
      const activeAccount = options?.outletAccountOverride ?? outletAccount;
      if (!activeAccount) return;

      const activeToken = options?.tokenOverride || token || getAccessToken();
      const targetId = options?.spreadsheetIdOverride || prefs.spreadsheetId;

      if (!activeToken) {
        setNeedsAuth(true);
        return;
      }
      if (isSyncingRef.current) return;
      if (options?.silent && pendingGrabTogglesRef.current.size > 0) return;

      isSyncingRef.current = true;
      setSyncStatus('syncing');
      if (!options?.silent) {
        setSyncError(null);
      }

      try {
        const meta = await fetchSpreadsheetMetadata(targetId, activeToken);
        setSpreadsheetTitle(meta.title);

        let tabsToLoad: SheetTabMeta[] = [];
        if (activeAccount.allowedSheetName) {
          // Branch account (TRK / SDK): only fetch and expose the allowed sheet
          const allowedLower = activeAccount.allowedSheetName.trim().toLowerCase();
          const branchTab = meta.sheets.find(
            (s) => s.title.trim().toLowerCase() === allowedLower
          );
          if (!branchTab) {
            setAllSheetTabs([]);
            setMissingTargets([]);
            setRawSheets({});
            throw new Error(
              `Sheet "${activeAccount.allowedSheetName}" tidak ditemukan di spreadsheet ini.`
            );
          }
          tabsToLoad = [branchTab];
          setAllSheetTabs([branchTab]);
          setMissingTargets([]);
        } else {
          // Admin account (pusat): prioritize matching Pusat, TRK, SDK case-insensitively
          setAllSheetTabs(meta.sheets);
          const matchedTabs: SheetTabMeta[] = [];
          const notFound: string[] = [];

          for (const targetName of TARGET_OUTLET_NAMES) {
            const found = meta.sheets.find(
              (s) => s.title.trim().toLowerCase() === targetName.toLowerCase()
            );
            if (found) {
              matchedTabs.push(found);
            } else {
              notFound.push(targetName);
            }
          }

          // If none of Pusat/TRK/SDK exist, load all available tabs (up to 10)
          tabsToLoad = matchedTabs.length > 0 ? matchedTabs : meta.sheets.slice(0, 10);
          setMissingTargets(matchedTabs.length > 0 ? notFound : []);
        }

        const batchData = await fetchSheetsValuesBatch(targetId, tabsToLoad, activeToken);
        setRawSheets(batchData);
        setLastSyncedAt(Date.now());
        setSyncStatus('synced');
        setSyncError(null);

        // Fetch photo catalog silently in background (never blocks outlet pricing table)
        if (!isSyncingPhotosRef.current && (!options?.silent || Object.keys(photoMap).length === 0)) {
          void loadPhotoCatalog(activeToken);
        }

        // Ensure active outlet view points to a real loaded sheet title
        setActiveView((prev) => {
          if (prev.type !== 'outlet') {
            return prev.type === 'compare'
              ? { type: 'outlet', sheetTitle: tabsToLoad[0]?.title || activeAccount.allowedSheetName || 'Pusat' }
              : prev;
          }
          const exact = tabsToLoad.find((t) => t.title === prev.sheetTitle);
          if (exact) return prev;
          const caseMatch = tabsToLoad.find(
            (t) => t.title.toLowerCase() === prev.sheetTitle.toLowerCase()
          );
          if (caseMatch) return { type: 'outlet', sheetTitle: caseMatch.title };
          return tabsToLoad.length > 0
            ? { type: 'outlet', sheetTitle: tabsToLoad[0].title }
            : prev;
        });
      } catch (err: any) {
        if (err instanceof SheetsApiError && err.status === 401) {
          clearAccessToken();
          // Try silent re-acquisition before prompting user
          const refreshed = await trySilentGoogleAccessToken(
            user?.email || googleEmail
          );
          if (refreshed) {
            setToken(refreshed);
            setNeedsAuth(false);
            isSyncingRef.current = false;
            await syncFromSheets({
              ...options,
              tokenOverride: refreshed,
              outletAccountOverride: activeAccount,
            });
            return;
          }
          setSyncStatus('error');
          setSyncError({ message: err.message, isAuthError: true });
          setNeedsAuth(true);
          setAuthNotice('Sesi Google Sheets berakhir. Silakan masuk kembali untuk melanjutkan sinkronisasi.');
        } else {
          setSyncStatus('error');
          setSyncError({
            message: err?.message || 'Gagal menyinkronkan data dari Google Sheets.',
          });
        }
      } finally {
        isSyncingRef.current = false;
      }
    },
    [prefs.spreadsheetId, token, outletAccount, photoMap, user, googleEmail]
  );

  const loadPhotoCatalog = useCallback(async (activeToken: string) => {
    if (!activeToken || isSyncingPhotosRef.current) return;
    isSyncingPhotosRef.current = true;
    setIsLoadingPhotos(true);
    setPhotoSyncError(null);

    try {
      const [sheetOutcome, driveOutcome] = await Promise.allSettled([
        fetchProductPhotosBySku(
          PHOTO_SPREADSHEET_ID,
          PHOTO_SHEET_GID,
          PHOTO_COLUMN_INDEX,
          activeToken
        ),
        fetchDriveFolderImages(PHOTO_DRIVE_FOLDER_ID, activeToken),
      ]);

      const merged: Record<string, ProductPhotoEntry> = {};
      let sheetInfo: ProductPhotoCatalogInfo | null = null;
      let sheetErrMsg: string | null = null;
      let driveFileCount: number | undefined;
      let driveErrMsg: string | undefined;
      let needsDriveReauth = false;

      const driveIndex =
        driveOutcome.status === 'fulfilled' ? driveOutcome.value : null;

      if (driveOutcome.status === 'fulfilled') {
        driveFileCount = driveOutcome.value.files.length;
      } else {
        const err = driveOutcome.reason;
        driveErrMsg =
          err instanceof Error ? err.message : 'Gagal membaca folder Google Drive.';
        if (err instanceof DriveApiError && err.isScopeError) {
          needsDriveReauth = true;
        }
      }

      if (sheetOutcome.status === 'fulfilled') {
        const { map, rawCellBySku, info } = sheetOutcome.value;
        sheetInfo = info;

        // 1. Entries parsed from Column X (URL / =IMAGE / Drive ID)
        for (const [key, entry] of Object.entries(map)) {
          const matchedDrive = entry.driveFileId
            ? driveIndex?.byId[entry.driveFileId]
            : undefined;
          if (matchedDrive) {
            merged[key] = {
              ...buildPhotoEntryFromDriveFile(entry.sku, matchedDrive, 'sheet'),
              originalUrl: entry.originalUrl || matchedDrive.webViewLink || entry.originalUrl,
            };
          } else {
            merged[key] = entry;
          }
        }

        // 2. Column X entries that store a filename (e.g. "SKU123.jpg") matched inside Drive folder
        if (driveIndex) {
          for (const [key, rawText] of Object.entries(rawCellBySku)) {
            if (merged[key]) continue;
            const normText = normalizeSkuKey(rawText);
            const strippedExt = normalizeSkuKey(
              rawText.replace(/\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|svg)$/i, '')
            );
            const matchedFile =
              driveIndex.byFileName[normText] ||
              driveIndex.byNormalizedStem[normText] ||
              driveIndex.byNormalizedStem[strippedExt];
            if (matchedFile) {
              merged[key] = buildPhotoEntryFromDriveFile(rawText, matchedFile, 'sheet');
            }
          }
        }
      } else {
        sheetErrMsg =
          sheetOutcome.reason?.message ||
          'Tidak dapat mengakses spreadsheet foto produk.';
      }

      // 3. Direct SKU-to-filename match from the Google Drive folder (fills any remaining SKU)
      if (driveIndex) {
        for (const [stemKey, file] of Object.entries(driveIndex.byNormalizedStem)) {
          if (!merged[stemKey]) {
            merged[stemKey] = buildPhotoEntryFromDriveFile(
              stemKey,
              file,
              'drive_folder'
            );
          }
        }
      }

      setPhotoMap(merged);
      setPhotoCatalogInfo({
        sheetTitle: sheetInfo?.sheetTitle ?? 'Sheet Foto',
        skuColLetter: sheetInfo?.skuColLetter ?? 'A',
        skuHeaderLabel: sheetInfo?.skuHeaderLabel ?? '',
        photoColLetter: sheetInfo?.photoColLetter ?? 'X',
        photoHeaderLabel: sheetInfo?.photoHeaderLabel ?? '',
        headerRowNumber: sheetInfo?.headerRowNumber ?? 1,
        totalMapped: Object.keys(merged).length,
        sampleCellPreview: sheetInfo?.sampleCellPreview,
        driveFolderFileCount: driveFileCount,
        driveFolderError: driveErrMsg,
        needsDriveReauth,
      });

      if (sheetErrMsg && !driveIndex) {
        setPhotoSyncError(sheetErrMsg || driveErrMsg || 'Gagal memuat katalog foto.');
      }
    } finally {
      isSyncingPhotosRef.current = false;
      setIsLoadingPhotos(false);
    }
  }, []);

  const syncProductPhotos = useCallback(async () => {
    const activeToken = token || getAccessToken();
    if (!activeToken) return;
    await loadPhotoCatalog(activeToken);
  }, [token, loadPhotoCatalog]);

  // Trigger initial sync once both outlet login and Google sign-in are complete
  useEffect(() => {
    if (
      outletAccount &&
      !needsAuth &&
      token &&
      Object.keys(rawSheets).length === 0 &&
      syncStatus === 'idle'
    ) {
      void syncFromSheets();
    }
  }, [outletAccount, needsAuth, token, rawSheets, syncStatus, syncFromSheets]);

  // Auto-sync interval polling (pauses when tab hidden)
  useEffect(() => {
    if (!outletAccount || needsAuth || !token || prefs.autoSyncIntervalSec <= 0) return;

    const intervalMs = prefs.autoSyncIntervalSec * 1000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncFromSheets({ silent: true });
      }
    }, intervalMs);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncFromSheets({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [outletAccount, needsAuth, token, prefs.autoSyncIntervalSec, syncFromSheets]);

  const formatGoogleAuthError = (err: any, afterDashboardLogin: boolean): string => {
    const code = typeof err?.code === 'string' ? err.code : '';
    const prefix = afterDashboardLogin ? 'Login dashboard berhasil, namun ' : '';
    if (code === 'auth/popup-closed-by-user') {
      return `${prefix}jendela login Google ditutup sebelum selesai. Klik tombol di bawah untuk melanjutkan.`;
    }
    if (code === 'auth/popup-blocked') {
      return `${prefix}browser memblokir jendela pop-up Google. Izinkan pop-up pada browser lalu klik tombol di bawah.`;
    }
    if (code === 'auth/cancelled-popup-request') {
      return `${prefix}permintaan login Google sebelumnya dibatalkan. Klik tombol di bawah untuk mencoba lagi.`;
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return `${prefix}domain "${host}" belum terdaftar di Authorized domains Firebase Authentication (${code}). Tambahkan domain tersebut di Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    if (code === 'auth/network-request-failed') {
      return `${prefix}koneksi terputus saat membuka login Google. Periksa jaringan lalu coba lagi.`;
    }
    return `${prefix}login Google gagal dibuka${code ? ` (${code})` : ''}. Klik tombol di bawah untuk mencoba kembali.`;
  };

  // Layer 1 dashboard login handler:
  // 1) If Google token is already in memory -> instant sync (no popup)
  // 2) If silent Google login is already running or account was logged in before -> wait for silent token (no popup)
  // 3) Otherwise -> launch Google OAuth popup synchronously inside click gesture
  const handleOutletLoginSuccess = async (account: OutletAccount) => {
    const existingToken = token || getAccessToken();
    const inFlightSilent = getSilentAttemptPromise();
    const hasKnownGoogleAccount = Boolean(
      existingToken || inFlightSilent || user?.email || googleEmail || getRememberedGoogleHint()
    );

    // Only open popup synchronously when we know no silent session is available
    const shouldAttemptSilentFirst = !existingToken && hasKnownGoogleAccount;
    const signInPromise =
      existingToken || shouldAttemptSilentFirst ? null : googleSignIn();

    setOutletAccount(account);
    setRawSheets({});
    setAllSheetTabs([]);
    setMissingTargets([]);
    setLastSyncedAt(null);
    setSyncStatus('idle');
    setSyncError(null);
    setSelectedRowKey(null);
    setPhotoRowKey(null);
    setShowMappingModal(false);
    setShowSyncSettings(false);
    setShowConfirmUpdate(false);
    setShowChangePassword(false);
    setActiveView({
      type: 'outlet',
      sheetTitle: account.allowedSheetName || 'Pusat',
    });

    if (existingToken) {
      setIsCheckingAuth(false);
      setNeedsAuth(false);
      await syncFromSheets({
        tokenOverride: existingToken,
        outletAccountOverride: account,
      });
      return;
    }

    if (shouldAttemptSilentFirst) {
      setIsCheckingAuth(false);
      setIsLoggingIn(true);
      setAuthNotice(null);
      try {
        const silentToken =
          (await (inFlightSilent ||
            trySilentGoogleAccessToken(user?.email || googleEmail))) || null;

        if (silentToken) {
          setToken(silentToken);
          setNeedsAuth(false);
          setSyncStatus('idle');
          await syncFromSheets({
            tokenOverride: silentToken,
            outletAccountOverride: account,
          });
          return;
        }
      } catch {
        // Fall through to SignedOutLanding if silent token fails
      } finally {
        setIsLoggingIn(false);
      }

      setNeedsAuth(true);
      setAuthNotice(null);
      return;
    }

    setIsCheckingAuth(false);
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await signInPromise;
      if (result) {
        setUser(result.user);
        setGoogleEmail(result.user.email);
        setToken(result.accessToken);
        setNeedsAuth(false);
        setSyncStatus('idle');
        await syncFromSheets({
          tokenOverride: result.accessToken,
          outletAccountOverride: account,
        });
      }
    } catch (err: any) {
      setNeedsAuth(true);
      setAuthNotice(formatGoogleAuthError(err, true));
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Switch outlet dashboard user (keeps Google OAuth session optional, clears loaded sheet data)
  const handleSwitchOutletUser = () => {
    setOutletAccount(null);
    setRawSheets({});
    setAllSheetTabs([]);
    setMissingTargets([]);
    setLastSyncedAt(null);
    setSyncStatus('idle');
    setSyncError(null);
    setSelectedRowKey(null);
    setPhotoRowKey(null);
    setShowMappingModal(false);
    setShowSyncSettings(false);
    setShowConfirmUpdate(false);
    setShowChangePassword(false);
  };

  // Sign-in handler (Google Sheets + Drive OAuth) — runs synchronously inside click gesture
  const handleSignIn = async (forceAccountSelect = false) => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn({ forceAccountSelect });
      if (result) {
        setUser(result.user);
        setGoogleEmail(result.user.email);
        setToken(result.accessToken);
        setNeedsAuth(false);
        setSyncStatus('idle');
        await syncFromSheets({
          tokenOverride: result.accessToken,
          outletAccountOverride: outletAccount ?? undefined,
        });
      }
    } catch (err: any) {
      setAuthNotice(formatGoogleAuthError(err, false));
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Sign-out handler (logs out of dashboard & clears memory tokens while remembering the Google account for seamless re-login)
  const handleLogout = async () => {
    await logout({ forgetGoogleAccount: false });
    setOutletAccount(null);
    setToken(null);
    setRawSheets({});
    setAllSheetTabs([]);
    setMissingTargets([]);
    setLastSyncedAt(null);
    setSyncStatus('idle');
    setSyncError(null);
    setSelectedRowKey(null);
    setPhotoRowKey(null);
    setPhotoMap({});
    setPhotoCatalogInfo(null);
    setPhotoSyncError(null);
    clearThumbnailBlobCache();
    setShowChangePassword(false);
  };

  // Derive loaded outlet sheet titles in preferred order (Pusat, TRK, SDK)
  const outletTitles = useMemo(() => {
    return Object.keys(rawSheets);
  }, [rawSheets]);

  // Parse configs, headers, and computed rows per outlet sheet
  const parsedBySheet = useMemo(() => {
    const savedForBook = prefs.sheetConfigs[prefs.spreadsheetId] || {};
    const overridesForBook = prefs.overrides[prefs.spreadsheetId] || {};

    const result: Record<
      string,
      {
        config: SheetParseConfig;
        headers: string[];
        rows: ComputedProductRow[];
        rule: OutletPricingRule;
      }
    > = {};

    for (const title of outletTitles) {
      const raw = rawSheets[title];
      const { config, headers } = getOrDetectSheetConfig(raw, savedForBook[title]);
      const parsedRows = parseSheetRows(raw, config);
      const rule = getRuleForSheet(prefs, title);
      const computed = parsedRows.map((row) =>
        computeProductRow(row, rule, overridesForBook[row.rowKey])
      );
      result[title] = { config, headers, rows: computed, rule };
    }

    return result;
  }, [outletTitles, rawSheets, prefs]);

  const outletRowsMap = useMemo(() => {
    const map: Record<string, ComputedProductRow[]> = {};
    for (const title of outletTitles) {
      map[title] = parsedBySheet[title]?.rows || [];
    }
    return map;
  }, [outletTitles, parsedBySheet]);

  const outletRulesMap = useMemo(() => {
    const map: Record<string, OutletPricingRule> = {};
    for (const title of outletTitles) {
      map[title] = parsedBySheet[title]?.rule || getRuleForSheet(prefs, title);
    }
    return map;
  }, [outletTitles, parsedBySheet, prefs]);

  // Active sheet helpers
  const activeSheetTitle =
    activeView.type === 'outlet'
      ? activeView.sheetTitle
      : outletTitles[0] || outletAccount?.allowedSheetName || 'Pusat';
  const activeParsed = parsedBySheet[activeSheetTitle];

  const selectedRow = useMemo(() => {
    if (!selectedRowKey || !activeParsed) return null;
    return activeParsed.rows.find((r) => r.rowKey === selectedRowKey) || null;
  }, [selectedRowKey, activeParsed]);

  // Update outlet pricing rule
  const handleRuleChange = (sheetTitle: string, nextRule: OutletPricingRule) => {
    setPrefs((prev) => ({
      ...prev,
      outletRules: {
        ...prev.outletRules,
        [sheetTitle]: nextRule,
      },
    }));
  };

  const handleApplyRuleToAll = (sourceRule: OutletPricingRule) => {
    setPrefs((prev) => {
      const nextRules = { ...prev.outletRules };
      outletTitles.forEach((t) => {
        nextRules[t] = { ...sourceRule };
      });
      return { ...prev, outletRules: nextRules };
    });
    showToast('Aturan harga diterapkan ke seluruh outlet.');
  };

  // Save column mapping config for a sheet
  const handleSaveMapping = (sheetTitle: string, config: SheetParseConfig) => {
    setPrefs((prev) => ({
      ...prev,
      sheetConfigs: {
        ...prev.sheetConfigs,
        [prev.spreadsheetId]: {
          ...(prev.sheetConfigs[prev.spreadsheetId] || {}),
          [sheetTitle]: config,
        },
      },
    }));
    showToast(`Pemetaan kolom sheet ${sheetTitle} disimpan.`);
  };

  // Save or clear manual override for a product row
  const handleSaveOverride = (rowKey: string, override: ItemOverride | null) => {
    setPrefs((prev) => {
      const bookOverrides = { ...(prev.overrides[prev.spreadsheetId] || {}) };
      if (override === null) {
        delete bookOverrides[rowKey];
      } else {
        bookOverrides[rowKey] = override;
      }
      return {
        ...prev,
        overrides: {
          ...prev.overrides,
          [prev.spreadsheetId]: bookOverrides,
        },
      };
    });
    showToast(
      override ? 'Override harga produk tersimpan.' : 'Harga kembali mengikuti rumus outlet.'
    );
  };

  // Save sync settings (spreadsheet ID + interval)
  const handleSaveSyncSettings = (nextId: string, nextInterval: SyncIntervalOption) => {
    const idChanged = nextId !== prefs.spreadsheetId;
    setPrefs((prev) => ({
      ...prev,
      spreadsheetId: nextId,
      autoSyncIntervalSec: nextInterval,
    }));
    if (idChanged) {
      setRawSheets({});
      setAllSheetTabs([]);
      void syncFromSheets({ spreadsheetIdOverride: nextId });
    } else {
      void syncFromSheets();
    }
    showToast('Pengaturan sinkronisasi diperbarui.');
  };

  // Optimistically update a single cell in rawSheets (used for column T Grab checklist)
  const patchRawSheetCell = useCallback(
    (
      sheetTitle: string,
      sheetRowNumber: number,
      colIndex: number,
      nextValue: string | number | boolean | null
    ) => {
      setRawSheets((prev) => {
        const sheet = prev[sheetTitle];
        if (!sheet) return prev;
        const rowIdx = sheetRowNumber - 1;
        if (rowIdx < 0 || rowIdx >= sheet.rows.length) return prev;

        const nextRows = sheet.rows.slice();
        const existingRow = nextRows[rowIdx] ? nextRows[rowIdx].slice() : [];
        while (existingRow.length <= colIndex) {
          existingRow.push(null);
        }
        existingRow[colIndex] = nextValue;
        nextRows[rowIdx] = existingRow;

        return {
          ...prev,
          [sheetTitle]: {
            ...sheet,
            rows: nextRows,
          },
        };
      });
    },
    []
  );

  // Toggle Grab upload checklist and sync immediately as a real checkbox in Google Sheets column T
  const handleToggleGrabUploaded = useCallback(
    async (row: ComputedProductRow, nextChecked: boolean) => {
      const activeToken = token || getAccessToken();
      if (!outletAccount || !activeToken) {
        setNeedsAuth(true);
        showToast('Hubungkan Google Sheets terlebih dahulu untuk menyimpan checklist.', 'error');
        return;
      }
      if (
        outletAccount.allowedSheetName &&
        row.sheetTitle.trim().toLowerCase() !==
          outletAccount.allowedSheetName.trim().toLowerCase()
      ) {
        showToast('Anda tidak memiliki izin mengubah sheet outlet lain.', 'error');
        return;
      }
      if (pendingGrabTogglesRef.current.has(row.rowKey)) return;

      const sheetData = rawSheets[row.sheetTitle];
      if (!sheetData) {
        showToast('Data sheet belum siap. Silakan sinkronkan ulang.', 'error');
        return;
      }

      const sheetMeta = allSheetTabs.find((s) => s.sheetId === sheetData.sheetId);
      const currentColumnCount = sheetMeta?.columnCount ?? 0;
      const previousCellValue = row.rawCells[GRAB_CHECKLIST_COLUMN_INDEX] ?? false;

      pendingGrabTogglesRef.current.add(row.rowKey);
      setSavingGrabRowKeys((prev) => ({ ...prev, [row.rowKey]: true }));
      patchRawSheetCell(
        row.sheetTitle,
        row.sheetRowNumber,
        GRAB_CHECKLIST_COLUMN_INDEX,
        nextChecked
      );

      try {
        const result = await updateGrabChecklistCell(
          prefs.spreadsheetId,
          sheetData.sheetId,
          currentColumnCount,
          GRAB_CHECKLIST_COLUMN_INDEX,
          row.sheetRowNumber,
          nextChecked,
          activeToken
        );

        if (result.expandedColumnCount !== undefined) {
          setAllSheetTabs((prev) =>
            prev.map((tab) =>
              tab.sheetId === sheetData.sheetId
                ? { ...tab, columnCount: result.expandedColumnCount! }
                : tab
            )
          );
        }

        showToast(
          nextChecked
            ? `Otomatis terchecklist di sheet ${row.sheetTitle} sel T${row.sheetRowNumber}.`
            : `Checklist dihapus otomatis di sheet ${row.sheetTitle} sel T${row.sheetRowNumber}.`
        );
      } catch (err: any) {
        // Revert optimistic update if Sheets API write failed
        patchRawSheetCell(
          row.sheetTitle,
          row.sheetRowNumber,
          GRAB_CHECKLIST_COLUMN_INDEX,
          previousCellValue
        );
        if (err instanceof SheetsApiError && err.status === 401) {
          clearAccessToken();
          setNeedsAuth(true);
          setAuthNotice('Sesi Google berakhir saat memperbarui checklist Grab. Silakan masuk kembali.');
        } else {
          showToast(
            err?.message || 'Gagal memperbarui checklist Grab ke kolom T.',
            'error'
          );
        }
      } finally {
        pendingGrabTogglesRef.current.delete(row.rowKey);
        setSavingGrabRowKeys((prev) => {
          const next = { ...prev };
          delete next[row.rowKey];
          return next;
        });
      }
    },
    [
      outletAccount,
      token,
      rawSheets,
      allSheetTabs,
      prefs.spreadsheetId,
      patchRawSheetCell,
      showToast,
    ]
  );

  // Write calculated prices back to Google Sheets (after explicit confirmation modal!)
  const handleConfirmPushToSheet = async (
    targetColIndex: number,
    isNewColumn: boolean,
    newHeaderName: string
  ) => {
    if (!activeParsed || !token || !outletAccount) return;
    if (
      outletAccount.allowedSheetName &&
      activeSheetTitle.trim().toLowerCase() !==
        outletAccount.allowedSheetName.trim().toLowerCase()
    ) {
      showToast('Anda tidak memiliki izin mengubah sheet outlet lain.', 'error');
      return;
    }
    const validRows = activeParsed.rows.filter((r) => r.finalPrice > 0);
    if (validRows.length === 0) return;

    setIsUpdatingSheet(true);
    try {
      const updates: { range: string; values: (string | number)[][] }[] = [];

      if (isNewColumn) {
        const headerRow1Based = activeParsed.config.headerRowIndex + 1;
        updates.push({
          range: buildSingleCellRange(activeSheetTitle, targetColIndex, headerRow1Based),
          values: [[newHeaderName]],
        });
      }

      for (const row of validRows) {
        updates.push({
          range: buildSingleCellRange(activeSheetTitle, targetColIndex, row.sheetRowNumber),
          values: [[Math.round(row.finalPrice)]],
        });
      }

      const res = await batchUpdateSheetValues(prefs.spreadsheetId, updates, token);
      setShowConfirmUpdate(false);
      showToast(
        `Berhasil memperbarui ${res.totalUpdatedCells} sel di sheet ${activeSheetTitle}.`
      );
      await syncFromSheets({ silent: true });
    } catch (err: any) {
      if (err instanceof SheetsApiError && err.status === 401) {
        clearAccessToken();
        setNeedsAuth(true);
        setAuthNotice('Sesi Google berakhir saat menyimpan. Silakan masuk kembali.');
      } else {
        showToast(err?.message || 'Gagal memperbarui Google Sheets.', 'error');
      }
    } finally {
      setIsUpdatingSheet(false);
    }
  };

  // Layer 1 gate: outlet dashboard login
  if (!outletAccount) {
    return <OutletLoginScreen onLoginSuccess={handleOutletLoginSuccess} />;
  }

  // Auth loading state
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <RefreshCw className="w-5 h-5 animate-spin text-teal-700" />
          <span className="text-xs font-medium">Memeriksa koneksi Google Sheets…</span>
        </div>
      </div>
    );
  }

  // Layer 2 gate: smooth loading animation immediately after dashboard login while Google connects
  if (needsAuth && isLoggingIn && !authNotice) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl px-8 py-10 max-w-sm w-full text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-teal-50 border border-teal-100 flex items-center justify-center mx-auto">
            <RefreshCw className="w-6 h-6 animate-spin text-teal-700" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Menghubungkan &amp; Memuat Data…
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Login <strong>{outletAccount.label}</strong> berhasil.{' '}
              {googleEmail
                ? `Menghubungkan ulang akun ${googleEmail} secara otomatis…`
                : 'Selesaikan jendela login Google agar data outlet segera ditampilkan.'}
            </p>
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full w-2/5 bg-teal-600 rounded-full animate-pulse mx-auto" />
          </div>
        </div>
      </div>
    );
  }

  // Layer 2 gate: Google Sheets OAuth
  if (needsAuth) {
    return (
      <SignedOutLanding
        onSignIn={() => void handleSignIn(false)}
        onSwitchGoogleAccount={
          googleEmail ? () => void handleSignIn(true) : undefined
        }
        rememberedGoogleEmail={googleEmail}
        isSigningIn={isLoggingIn}
        notice={authNotice}
        outletAccountLabel={outletAccount.label}
        onSwitchOutletUser={handleSwitchOutletUser}
      />
    );
  }

  const isAdmin = outletAccount.role === 'admin';
  const fallbackOutletList = outletAccount.allowedSheetName
    ? [outletAccount.allowedSheetName]
    : [...TARGET_OUTLET_NAMES];
  const effectiveActiveView: ActiveView =
    activeView.type === 'compare'
      ? {
          type: 'outlet',
          sheetTitle: outletTitles[0] || outletAccount.allowedSheetName || 'Pusat',
        }
      : activeView;

  const isLoadingInitial =
    outletTitles.length === 0 &&
    !syncError &&
    (syncStatus === 'idle' || syncStatus === 'syncing');
  const displayIntervalLabel =
    prefs.autoSyncIntervalSec === 0
      ? 'Manual'
      : prefs.autoSyncIntervalSec < 60
      ? `Auto ${prefs.autoSyncIntervalSec}d`
      : `Auto ${prefs.autoSyncIntervalSec / 60}m`;

  const navContent = (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          HargaOutlet
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Tutup menu"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <div className="space-y-1">
          <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400">
            Outlet (Google Sheets)
          </div>
          {(outletTitles.length > 0 ? outletTitles : fallbackOutletList).map((title) => {
            const active =
              effectiveActiveView.type === 'outlet' &&
              effectiveActiveView.sheetTitle === title;
            const count = outletRowsMap[title]?.length;
            return (
              <button
                key={title}
                type="button"
                onClick={() => {
                  setActiveView({ type: 'outlet', sheetTitle: title });
                  setSelectedRowKey(null);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Store className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{title}</span>
                </span>
                {count !== undefined && (
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-1 pt-4 border-t border-slate-100">
          <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400">
            Alat Bantu
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveView({ type: 'calculator' });
              setSelectedRowKey(null);
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              effectiveActiveView.type === 'calculator'
                ? 'bg-teal-50 text-teal-800'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Calculator className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>Kalkulator Cepat</span>
          </button>
        </div>

        {isAdmin && (
          <div className="space-y-1 pt-4 border-t border-slate-100">
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400">
              Sumber Data
            </div>
            <button
              type="button"
              onClick={() => {
                setShowSyncSettings(true);
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-2.5">
                <Settings className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>Pengaturan Sync</span>
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                {displayIntervalLabel}
              </span>
            </button>
            <a
              href={`https://docs.google.com/spreadsheets/d/${prefs.spreadsheetId}/edit`}
              target="_blank"
              rel="noreferrer"
              className="w-full flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>Buka Google Sheets</span>
            </a>
          </div>
        )}
      </div>

      {/* Connected Account Footer */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/50 space-y-2.5 shrink-0">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 truncate">
            {outletAccount.label}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 truncate">
              {user?.email || googleEmail || user?.displayName || 'Akun Google'}
            </span>
            <button
              type="button"
              onClick={() => void handleSignIn(true)}
              className="text-[10px] font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
            >
              Ganti Akun
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowChangePassword(true);
            setMobileMenuOpen(false);
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <KeyRound className="w-3.5 h-3.5" />
          Ganti Password
        </button>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={handleSwitchOutletUser}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <UserRound className="w-3 h-3" />
            Ganti User
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3 h-3" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full shadow-xl">
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-500 truncate max-w-[160px] sm:max-w-[240px]">
                {spreadsheetTitle}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 whitespace-nowrap">
                {effectiveActiveView.type === 'outlet'
                  ? `Outlet ${effectiveActiveView.sheetTitle}`
                  : 'Kalkulator Cepat'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap font-mono">
              {syncStatus === 'syncing'
                ? 'Menyinkronkan…'
                : formatRelativeTime(lastSyncedAt)}
            </span>
            <button
              type="button"
              onClick={() => void syncFromSheets()}
              disabled={syncStatus === 'syncing'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
              />
              Sinkronkan
            </button>
          </div>
        </header>

        {/* Body Viewport */}
        <main className="flex-1 px-4 sm:px-6 py-6 max-w-[1400px] w-full mx-auto space-y-5">
          {/* Error Banner */}
          {syncError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-900"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{syncError.message}</span>
              </div>
              <button
                type="button"
                onClick={() => void syncFromSheets()}
                className="font-medium underline hover:no-underline whitespace-nowrap"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {/* Missing target tab info if spreadsheet uses different sheet names */}
          {!syncError && missingTargets.length > 0 && allSheetTabs.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900 leading-relaxed">
              Tab berikut belum ditemukan di spreadsheet: <strong>{missingTargets.join(', ')}</strong>. Tab yang tersedia: {allSheetTabs.map((s) => s.title).join(', ')}.
            </div>
          )}

          {/* Views */}
          {effectiveActiveView.type === 'outlet' && (
            <OutletTableView
              sheetTitle={activeSheetTitle}
              rows={activeParsed?.rows || []}
              rule={activeParsed?.rule || getRuleForSheet(prefs, activeSheetTitle)}
              parseConfig={
                activeParsed?.config || { headerRowIndex: 0, mapping: {} }
              }
              isLoading={isLoadingInitial}
              isAdmin={isAdmin}
              onRuleChange={(nextRule) => handleRuleChange(activeSheetTitle, nextRule)}
              onApplyRuleToAll={() =>
                handleApplyRuleToAll(
                  activeParsed?.rule || getRuleForSheet(prefs, activeSheetTitle)
                )
              }
              onOpenMapping={() => setShowMappingModal(true)}
              onOpenPushToSheet={() => setShowConfirmUpdate(true)}
              onSelectRow={(row) => setSelectedRowKey(row.rowKey)}
              onToggleGrabUploaded={(row, nextChecked) =>
                void handleToggleGrabUploaded(row, nextChecked)
              }
              savingGrabRowKeys={savingGrabRowKeys}
              photoMap={photoMap}
              accessToken={token || getAccessToken()}
              onOpenPhoto={(row) => setPhotoRowKey(row.rowKey)}
            />
          )}

          {effectiveActiveView.type === 'calculator' && (
            <QuickCalculatorView
              sheetTitles={outletTitles.length > 0 ? outletTitles : fallbackOutletList}
              outletRules={outletRulesMap}
            />
          )}
        </main>
      </div>

      {/* Product Detail / Override Drawer */}
      {selectedRow && activeParsed && (
        <ProductDetailDrawer
          row={selectedRow}
          headers={activeParsed.headers}
          onSaveOverride={handleSaveOverride}
          onToggleGrabUploaded={(row, nextChecked) =>
            void handleToggleGrabUploaded(row, nextChecked)
          }
          isSavingGrab={Boolean(savingGrabRowKeys[selectedRow.rowKey])}
          hasPhoto={Boolean(
            selectedRow.sku && photoMap[normalizeSkuKey(selectedRow.sku)]
          )}
          photo={
            selectedRow.sku
              ? photoMap[normalizeSkuKey(selectedRow.sku)] ?? null
              : null
          }
          accessToken={token || getAccessToken()}
          onOpenPhoto={(row) => {
            setSelectedRowKey(null);
            setPhotoRowKey(row.rowKey);
          }}
          onClose={() => setSelectedRowKey(null)}
        />
      )}

      {/* Product Photo Pop-Up Modal (matched by SKU from Column X) */}
      {photoRowKey && activeParsed && (() => {
        const photoRow = activeParsed.rows.find((r) => r.rowKey === photoRowKey);
        if (!photoRow) return null;
        const entry = photoRow.sku
          ? photoMap[normalizeSkuKey(photoRow.sku)] ?? null
          : null;
        return (
          <ProductPhotoModal
            row={photoRow}
            photo={entry}
            catalogInfo={photoCatalogInfo}
            accessToken={token || getAccessToken()}
            isLoadingCatalog={isLoadingPhotos}
            catalogError={photoSyncError}
            onRetrySync={() => void syncProductPhotos()}
            onReconnectGoogle={() => void handleSignIn(false)}
            onOpenPriceDetail={() => {
              setPhotoRowKey(null);
              setSelectedRowKey(photoRow.rowKey);
            }}
            onClose={() => setPhotoRowKey(null)}
          />
        );
      })()}

      {/* Column Mapping Modal */}
      {isAdmin && showMappingModal && rawSheets[activeSheetTitle] && activeParsed && (
        <ColumnMappingModal
          raw={rawSheets[activeSheetTitle]}
          currentConfig={activeParsed.config}
          onSave={(cfg) => handleSaveMapping(activeSheetTitle, cfg)}
          onClose={() => setShowMappingModal(false)}
        />
      )}

      {/* Sync Settings Modal */}
      {showSyncSettings && isAdmin && (
        <SyncSettingsModal
          spreadsheetId={prefs.spreadsheetId}
          autoSyncIntervalSec={prefs.autoSyncIntervalSec}
          onSave={handleSaveSyncSettings}
          onClose={() => setShowSyncSettings(false)}
        />
      )}

      {/* Explicit Confirmation Modal for Writing Back to Google Sheets */}
      {isAdmin && showConfirmUpdate && activeParsed && (
        <ConfirmSheetUpdateModal
          spreadsheetTitle={spreadsheetTitle}
          sheetTitle={activeSheetTitle}
          headers={activeParsed.headers}
          parseConfig={activeParsed.config}
          rows={activeParsed.rows}
          isUpdating={isUpdatingSheet}
          onConfirm={handleConfirmPushToSheet}
          onClose={() => setShowConfirmUpdate(false)}
        />
      )}

      {/* Change Password Modal */}
      {showChangePassword && (
        <ChangePasswordModal
          currentAccount={outletAccount}
          onSuccess={(message) => showToast(message)}
          onClose={() => setShowChangePassword(false)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg border shadow-lg text-xs font-medium transition-opacity ${
            toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
