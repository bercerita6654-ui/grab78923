import { useEffect, useMemo, useState } from 'react';
import {
  X,
  ExternalLink,
  ImageOff,
  Loader2,
  RefreshCw,
  KeyRound,
} from 'lucide-react';
import type {
  ComputedProductRow,
  ProductPhotoCatalogInfo,
  ProductPhotoEntry,
} from '../types/pricing';
import { formatRupiah } from '../lib/pricing';
import { DriveApiError, fetchDriveFileBlobUrl } from '../lib/driveApi';

interface ProductPhotoModalProps {
  row: ComputedProductRow;
  photo: ProductPhotoEntry | null;
  catalogInfo: ProductPhotoCatalogInfo | null;
  accessToken: string | null;
  isLoadingCatalog: boolean;
  catalogError: string | null;
  onRetrySync: () => void;
  onReconnectGoogle: () => void;
  onOpenPriceDetail: () => void;
  onClose: () => void;
}

export function ProductPhotoModal({
  row,
  photo,
  catalogInfo,
  accessToken,
  isLoadingCatalog,
  catalogError,
  onRetrySync,
  onReconnectGoogle,
  onOpenPriceDetail,
  onClose,
}: ProductPhotoModalProps) {
  const [blobSrc, setBlobSrc] = useState<string | null>(null);
  const [isFetchingDriveBlob, setIsFetchingDriveBlob] = useState(false);
  const [driveScopeMissing, setDriveScopeMissing] = useState(false);
  const [activeSrc, setActiveSrc] = useState<string | null>(null);
  const [fallbackIndex, setFallbackIndex] = useState(0);
  const [isImgLoading, setIsImgLoading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const fallbackList = useMemo(() => {
    if (!photo) return [];
    return [photo.imageUrl, ...(photo.fallbackUrls ?? [])].filter(Boolean);
  }, [photo]);

  // Try authenticated Google Drive API media download first for any Drive file ID
  // (works seamlessly for private, Shared Drive, and public files).
  useEffect(() => {
    let cancelled = false;
    let objectUrlToRevoke: string | null = null;
    const controller = new AbortController();

    setBlobSrc(null);
    setDriveScopeMissing(false);
    setActiveSrc(null);
    setFallbackIndex(0);
    setImgFailed(false);

    if (!photo) {
      setIsFetchingDriveBlob(false);
      setIsImgLoading(false);
      return;
    }

    const startFallbackUrls = () => {
      if (cancelled) return;
      if (fallbackList.length > 0) {
        setActiveSrc(fallbackList[0]);
        setFallbackIndex(1);
        setIsImgLoading(true);
      } else {
        setImgFailed(true);
        setIsImgLoading(false);
      }
    };

    if (photo.driveFileId && accessToken) {
      setIsFetchingDriveBlob(true);
      setIsImgLoading(true);

      fetchDriveFileBlobUrl(photo.driveFileId, accessToken, controller.signal)
        .then((url) => {
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          objectUrlToRevoke = url;
          setBlobSrc(url);
          setActiveSrc(url);
          setIsFetchingDriveBlob(false);
          setIsImgLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled || controller.signal.aborted) return;
          if (err instanceof DriveApiError && err.isScopeError) {
            setDriveScopeMissing(true);
          }
          setIsFetchingDriveBlob(false);
          startFallbackUrls();
        });
    } else {
      setIsFetchingDriveBlob(false);
      startFallbackUrls();
    }

    return () => {
      cancelled = true;
      controller.abort();
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [photo, accessToken, fallbackList, row.rowKey]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleImageError = () => {
    // If blob itself failed to decode (e.g., HEIC), fall back to URL endpoints
    if (activeSrc === blobSrc) {
      setBlobSrc(null);
      if (fallbackList.length > 0) {
        setActiveSrc(fallbackList[0]);
        setFallbackIndex(1);
        setIsImgLoading(true);
        return;
      }
    } else if (fallbackIndex < fallbackList.length) {
      const nextUrl = fallbackList[fallbackIndex];
      setFallbackIndex((prev) => prev + 1);
      setActiveSrc(nextUrl);
      setIsImgLoading(true);
      return;
    }
    setIsImgLoading(false);
    setImgFailed(true);
  };

  const drivePreviewUrl = photo?.driveFileId
    ? `https://drive.google.com/file/d/${encodeURIComponent(photo.driveFileId)}/preview`
    : null;

  const needsReauthButton = Boolean(driveScopeMissing || catalogInfo?.needsDriveReauth);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-photo-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <div className="text-[11px] font-mono text-slate-500">
              SKU: {row.sku || '—'} · Sheet {row.sheetTitle}
              {row.unit ? ` · ${row.unit}` : ''}
            </div>
            <h2
              id="product-photo-title"
              className="text-base font-semibold text-slate-900 mt-0.5 break-words leading-snug"
            >
              {row.name}
            </h2>
            {photo?.fileName && (
              <div className="text-[11px] text-slate-400 mt-0.5 break-all">
                File: {photo.fileName}
                {photo.source === 'drive_folder' ? ' (cocok dari folder Drive)' : ''}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup foto produk"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Photo Viewport */}
        <div className="flex-1 overflow-y-auto p-5 bg-slate-50 flex flex-col items-center justify-center min-h-[280px] gap-3">
          {isLoadingCatalog ? (
            <div className="flex flex-col items-center gap-2.5 text-slate-500 py-10">
              <Loader2 className="w-6 h-6 animate-spin text-teal-700" />
              <span className="text-xs font-medium">Memuat katalog foto produk…</span>
            </div>
          ) : catalogError && !photo ? (
            <div className="text-center max-w-sm space-y-3 py-8">
              <ImageOff className="w-8 h-8 text-rose-400 mx-auto" strokeWidth={1.5} />
              <div className="text-sm font-medium text-slate-800">
                Gagal memuat katalog foto produk
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">{catalogError}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {needsReauthButton && (
                  <button
                    type="button"
                    onClick={onReconnectGoogle}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Hubungkan Ulang Google
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRetrySync}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Coba Muat Ulang
                </button>
              </div>
            </div>
          ) : !photo ? (
            <div className="text-center max-w-md space-y-2 py-8">
              <ImageOff className="w-8 h-8 text-slate-400 mx-auto" strokeWidth={1.5} />
              <div className="text-sm font-medium text-slate-800">
                Foto produk belum tersedia
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                {!row.sku
                  ? 'Produk ini belum memiliki kode SKU untuk dicocokkan dengan sheet foto atau folder Google Drive.'
                  : catalogInfo && catalogInfo.needsDriveReauth
                    ? 'Izin baca Google Drive belum aktif pada sesi login saat ini. Hubungkan ulang akun Google agar foto dari folder Drive dapat dimuat.'
                    : catalogInfo && catalogInfo.totalMapped === 0
                      ? `Belum ada data foto yang cocok dari kolom ${catalogInfo.photoColLetter}${
                          catalogInfo.sampleCellPreview
                            ? ` (contoh isi: "${catalogInfo.sampleCellPreview}")`
                            : ''
                        } maupun folder Google Drive.`
                      : `Tidak ditemukan foto untuk kode SKU "${row.sku}" di kolom ${
                          catalogInfo?.photoColLetter || 'X'
                        } maupun di folder Google Drive.`}
              </p>
              {catalogInfo && (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Sheet <span className="font-medium text-slate-600">{catalogInfo.sheetTitle}</span> ·
                  SKU <span className="font-mono">{catalogInfo.skuColLetter}</span>
                  {catalogInfo.skuHeaderLabel ? ` (${catalogInfo.skuHeaderLabel})` : ''} ·
                  Foto <span className="font-mono">{catalogInfo.photoColLetter}</span>
                  {catalogInfo.photoHeaderLabel ? ` (${catalogInfo.photoHeaderLabel})` : ''}
                  {typeof catalogInfo.driveFolderFileCount === 'number'
                    ? ` · Drive: ${new Intl.NumberFormat('id-ID').format(catalogInfo.driveFolderFileCount)} gambar`
                    : ''}
                  {` · ${new Intl.NumberFormat('id-ID').format(catalogInfo.totalMapped)} SKU cocok`}
                </p>
              )}
              {catalogInfo?.driveFolderError && !catalogInfo.needsDriveReauth && (
                <p className="text-[11px] text-amber-700 leading-relaxed">
                  Folder Drive: {catalogInfo.driveFolderError}
                </p>
              )}
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                {needsReauthButton && (
                  <button
                    type="button"
                    onClick={onReconnectGoogle}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Hubungkan Ulang Google Drive
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRetrySync}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sinkronkan Foto
                </button>
              </div>
            </div>
          ) : isFetchingDriveBlob ? (
            <div className="flex flex-col items-center gap-2.5 text-slate-500 py-10">
              <Loader2 className="w-6 h-6 animate-spin text-teal-700" />
              <span className="text-xs font-medium">Mengambil gambar dari Google Drive…</span>
            </div>
          ) : imgFailed && drivePreviewUrl ? (
            <div className="w-full space-y-2.5">
              <iframe
                src={drivePreviewUrl}
                title={`Pratinjau foto ${row.name}`}
                className="w-full h-[52vh] min-h-[320px] rounded-lg border border-slate-200 bg-white"
                allow="autoplay"
              />
              <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-500">
                <span>Pratinjau Google Drive</span>
                {needsReauthButton && (
                  <button
                    type="button"
                    onClick={onReconnectGoogle}
                    className="inline-flex items-center gap-1 text-teal-700 font-medium hover:underline"
                  >
                    <KeyRound className="w-3 h-3" />
                    Hubungkan Ulang Google untuk memuat langsung
                  </button>
                )}
              </div>
            </div>
          ) : imgFailed || !activeSrc ? (
            <div className="text-center max-w-sm space-y-3 py-8">
              <ImageOff className="w-8 h-8 text-amber-500 mx-auto" strokeWidth={1.5} />
              <div className="text-sm font-medium text-slate-800">
                Gambar tidak dapat ditampilkan langsung
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Pastikan akses file diatur dapat dilihat oleh akun ini, atau buka langsung tautan aslinya.
              </p>
              <a
                href={photo.originalUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {photo.driveFileId ? 'Buka di Google Drive' : 'Buka Gambar Asli'}
              </a>
            </div>
          ) : (
            <div className="relative w-full flex items-center justify-center">
              {isImgLoading && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-teal-700" />
                </div>
              )}
              <img
                src={activeSrc}
                alt={row.name}
                onLoad={() => setIsImgLoading(false)}
                onError={handleImageError}
                className={`max-h-[55vh] w-auto max-w-full object-contain rounded-lg border border-slate-200 bg-white transition-opacity ${
                  isImgLoading ? 'opacity-0' : 'opacity-100'
                }`}
                referrerPolicy="no-referrer"
              />
            </div>
          )}
        </div>

        {/* Quick Price Summary & Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-xs">
            <div>
              <span className="text-slate-500">Rekomendasi: </span>
              <span className="font-mono tabular-nums font-semibold text-teal-800">
                {formatRupiah(row.finalPrice)}
                {row.unit ? ` / ${row.unit}` : ''}
              </span>
            </div>
            {row.stock !== null && Number.isFinite(row.stock) && (
              <div>
                <span className="text-slate-500">Qty: </span>
                <span className="font-mono tabular-nums font-medium text-slate-800">
                  {new Intl.NumberFormat('id-ID').format(row.stock)}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
