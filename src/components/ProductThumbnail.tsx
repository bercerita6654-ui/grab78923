import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import type { ProductPhotoEntry } from '../types/pricing';
import { fetchDriveFileBlobUrl } from '../lib/driveApi';

const MAX_CACHE_ENTRIES = 400;
const MAX_CONCURRENT_FETCHES = 6;

const blobCache = new Map<string, string>();
const failedBlobIds = new Set<string>();
const inFlightMap = new Map<string, Promise<string>>();

let activeFetchCount = 0;
const pendingQueue: Array<() => void> = [];

function runNextQueued() {
  while (activeFetchCount < MAX_CONCURRENT_FETCHES && pendingQueue.length > 0) {
    const start = pendingQueue.shift();
    if (start) start();
  }
}

function getCachedDriveBlob(fileId: string, accessToken: string): Promise<string> {
  const existing = blobCache.get(fileId);
  if (existing) {
    return Promise.resolve(existing);
  }
  if (failedBlobIds.has(fileId)) {
    return Promise.reject(new Error('Thumbnail sebelumnya gagal dimuat.'));
  }

  const pending = inFlightMap.get(fileId);
  if (pending) return pending;

  const promise = new Promise<string>((resolve, reject) => {
    const execute = () => {
      activeFetchCount++;
      fetchDriveFileBlobUrl(fileId, accessToken)
        .then((url) => {
          // Evict oldest object URL if cache hits limit
          if (blobCache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = blobCache.keys().next().value;
            if (oldestKey) {
              const oldUrl = blobCache.get(oldestKey);
              blobCache.delete(oldestKey);
              if (oldUrl) URL.revokeObjectURL(oldUrl);
            }
          }
          blobCache.set(fileId, url);
          resolve(url);
        })
        .catch((err) => {
          failedBlobIds.add(fileId);
          reject(err);
        })
        .finally(() => {
          activeFetchCount = Math.max(0, activeFetchCount - 1);
          inFlightMap.delete(fileId);
          runNextQueued();
        });
    };

    if (activeFetchCount < MAX_CONCURRENT_FETCHES) {
      execute();
    } else {
      pendingQueue.push(execute);
    }
  });

  inFlightMap.set(fileId, promise);
  return promise;
}

export function clearThumbnailBlobCache(): void {
  blobCache.forEach((url) => URL.revokeObjectURL(url));
  blobCache.clear();
  failedBlobIds.clear();
  inFlightMap.clear();
  pendingQueue.length = 0;
}

interface ProductThumbnailProps {
  photo: ProductPhotoEntry | null;
  accessToken: string | null;
  alt: string;
  sizeClass?: string;
}

export function ProductThumbnail({
  photo,
  accessToken,
  alt,
  sizeClass = 'w-10 h-10',
}: ProductThumbnailProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  const [stage, setStage] = useState<'thumb' | 'blob' | 'done' | 'error'>('thumb');

  const driveId = photo?.driveFileId;
  const directThumbUrl = photo?.thumbnailUrl || (driveId
    ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w200`
    : photo?.imageUrl ?? null);

  // Lazy-activate thumbnail when scrolled close to viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el || isVisible) return;
    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '160px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isVisible]);

  // Reset source whenever the matched photo changes
  useEffect(() => {
    if (!photo || !isVisible) {
      setSrc(null);
      setStage('thumb');
      return;
    }

    if (driveId) {
      const cached = blobCache.get(driveId);
      if (cached) {
        setSrc(cached);
        setStage('blob');
        return;
      }
    }

    if (directThumbUrl) {
      setSrc(directThumbUrl);
      setStage('thumb');
    } else if (driveId && accessToken) {
      setSrc(null);
      setStage('blob');
      let cancelled = false;
      getCachedDriveBlob(driveId, accessToken)
        .then((url) => {
          if (!cancelled) {
            setSrc(url);
            setStage('done');
          }
        })
        .catch(() => {
          if (!cancelled) setStage('error');
        });
      return () => {
        cancelled = true;
      };
    } else {
      setStage('error');
    }
  }, [photo, driveId, directThumbUrl, accessToken, isVisible]);

  const handleImgError = () => {
    if (stage === 'thumb' && driveId && accessToken) {
      // Lightweight thumbnail URL was blocked/private: fetch authenticated Drive blob instead
      setStage('blob');
      getCachedDriveBlob(driveId, accessToken)
        .then((url) => {
          setSrc(url);
          setStage('done');
        })
        .catch(() => {
          setSrc(null);
          setStage('error');
        });
      return;
    }
    setSrc(null);
    setStage('error');
  };

  return (
    <div
      ref={containerRef}
      className={`${sizeClass} rounded-md border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center transition-shadow hover:ring-2 hover:ring-teal-500/35`}
    >
      {src && stage !== 'error' ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={handleImgError}
          className="w-full h-full object-cover bg-white"
        />
      ) : (
        <ImageIcon
          className={`w-4 h-4 ${photo ? 'text-slate-400' : 'text-slate-300'}`}
          strokeWidth={1.6}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
