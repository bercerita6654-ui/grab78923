import type { ProductPhotoEntry } from '../types/pricing';
import { normalizeSkuKey } from './sheetsApi';

export class DriveApiError extends Error {
  status: number;
  isScopeError: boolean;
  constructor(message: string, status: number, isScopeError = false) {
    super(message);
    this.name = 'DriveApiError';
    this.status = status;
    this.isScopeError = isScopeError;
  }
}

export interface DriveImageFile {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  thumbnailLink?: string;
}

export interface DriveFolderIndex {
  files: DriveImageFile[];
  byId: Record<string, DriveImageFile>;
  byFileName: Record<string, DriveImageFile>;
  byNormalizedStem: Record<string, DriveImageFile>;
}

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|svg)$/i;
const FOLDER_MIME = 'application/vnd.google-apps.folder';

function isImageFile(file: DriveImageFile): boolean {
  if (file.mimeType?.startsWith('image/')) return true;
  return IMAGE_EXT_REGEX.test(file.name || '');
}

function stripFileExtension(fileName: string): string {
  return fileName.replace(IMAGE_EXT_REGEX, '').trim();
}

function stripDuplicateCopySuffix(stem: string): string {
  // e.g. "SKU123 (1)" -> "SKU123"
  return stem.replace(/\s*\(\d+\)\s*$/, '').trim();
}

function isDriveScopeInsufficient(status: number, rawMessage: string): boolean {
  if (status !== 403 && status !== 401) return false;
  return /insufficient.*(scope|permission)|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(rawMessage);
}

async function parseDriveError(res: Response): Promise<never> {
  let detail = '';
  let reason = '';
  try {
    const json = await res.json();
    detail = json?.error?.message || '';
    reason = json?.error?.errors?.[0]?.reason || json?.error?.details?.[0]?.reason || '';
  } catch {
    detail = '';
  }

  const combined = `${detail} ${reason}`;
  const isScopeError = isDriveScopeInsufficient(res.status, combined);

  if (isScopeError) {
    throw new DriveApiError(
      'Izin Google Drive belum aktif pada sesi login ini. Klik "Hubungkan Ulang Google" untuk memberi izin baca foto.',
      res.status,
      true
    );
  }
  if (res.status === 401) {
    throw new DriveApiError(
      'Sesi Google berakhir. Silakan hubungkan ulang akun Google Anda.',
      401,
      true
    );
  }
  if (res.status === 403) {
    throw new DriveApiError(
      detail ||
        'Akun Google ini tidak memiliki izin akses ke folder foto Google Drive tersebut.',
      403,
      false
    );
  }
  if (res.status === 404) {
    throw new DriveApiError(
      'Folder foto Google Drive tidak ditemukan atau tidak dibagikan ke akun Anda.',
      404,
      false
    );
  }
  throw new DriveApiError(
    detail || `Gagal membaca Google Drive (kode ${res.status}).`,
    res.status,
    false
  );
}

async function listImmediateChildren(
  folderId: string,
  accessToken: string
): Promise<DriveImageFile[]> {
  const results: DriveImageFile[] = [];
  let pageToken: string | undefined;
  let pages = 0;
  const maxPages = 10; // up to 10,000 items

  while (pages < maxPages) {
    const params = new URLSearchParams();
    params.set('q', `'${folderId.replace(/'/g, "\\'")}' in parents and trashed = false`);
    params.set('pageSize', '1000');
    params.set('supportsAllDrives', 'true');
    params.set('includeItemsFromAllDrives', 'true');
    params.set(
      'fields',
      'nextPageToken,files(id,name,mimeType,webViewLink,thumbnailLink)'
    );
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (!res.ok) {
      await parseDriveError(res);
    }

    const data = await res.json();
    const files: DriveImageFile[] = Array.isArray(data.files) ? data.files : [];
    results.push(...files);

    pageToken = data.nextPageToken;
    pages++;
    if (!pageToken) break;
  }

  return results;
}

export async function fetchDriveFolderImages(
  folderId: string,
  accessToken: string
): Promise<DriveFolderIndex> {
  const rootItems = await listImmediateChildren(folderId, accessToken);
  const imageFiles: DriveImageFile[] = [];
  const subfolders: DriveImageFile[] = [];

  for (const item of rootItems) {
    if (!item?.id) continue;
    if (item.mimeType === FOLDER_MIME) {
      subfolders.push(item);
    } else if (isImageFile(item)) {
      imageFiles.push(item);
    }
  }

  // Traverse up to 1 level of subfolders (bounded to 12 subfolders to stay fast)
  const limitedSubfolders = subfolders.slice(0, 12);
  if (limitedSubfolders.length > 0) {
    const subResults = await Promise.allSettled(
      limitedSubfolders.map((sub) => listImmediateChildren(sub.id, accessToken))
    );
    for (const outcome of subResults) {
      if (outcome.status === 'fulfilled') {
        for (const item of outcome.value) {
          if (item?.id && item.mimeType !== FOLDER_MIME && isImageFile(item)) {
            imageFiles.push(item);
          }
        }
      }
    }
  }

  const byId: Record<string, DriveImageFile> = {};
  const byFileName: Record<string, DriveImageFile> = {};
  const byNormalizedStem: Record<string, DriveImageFile> = {};

  for (const file of imageFiles) {
    byId[file.id] = file;

    const fullKey = normalizeSkuKey(file.name);
    if (fullKey && !byFileName[fullKey]) {
      byFileName[fullKey] = file;
    }

    const stem = stripFileExtension(file.name);
    const stemKey = normalizeSkuKey(stem);
    if (stemKey && !byNormalizedStem[stemKey]) {
      byNormalizedStem[stemKey] = file;
    }

    const cleanStemKey = normalizeSkuKey(stripDuplicateCopySuffix(stem));
    if (cleanStemKey && !byNormalizedStem[cleanStemKey]) {
      byNormalizedStem[cleanStemKey] = file;
    }
  }

  return {
    files: imageFiles,
    byId,
    byFileName,
    byNormalizedStem,
  };
}

export function buildPhotoEntryFromDriveFile(
  sku: string,
  file: DriveImageFile,
  source: 'sheet' | 'drive_folder'
): ProductPhotoEntry {
  const encodedId = encodeURIComponent(file.id);
  const fallbacks: string[] = [];
  if (file.thumbnailLink) {
    // Request a crisp larger thumbnail if Drive returned one
    fallbacks.push(file.thumbnailLink.replace(/=s\d+$/, '=s1000'));
  }
  fallbacks.push(
    `https://lh3.googleusercontent.com/d/${encodedId}=w1000`,
    `https://drive.usercontent.google.com/download?id=${encodedId}&export=view`,
    `https://drive.google.com/uc?export=view&id=${encodedId}`
  );

  const thumbUrl = file.thumbnailLink
    ? file.thumbnailLink.replace(/=s\d+$/, '=s200')
    : `https://drive.google.com/thumbnail?id=${encodedId}&sz=w200`;

  return {
    sku,
    driveFileId: file.id,
    fileName: file.name,
    source,
    imageUrl: `https://drive.google.com/thumbnail?id=${encodedId}&sz=w1000`,
    thumbnailUrl: thumbUrl,
    fallbackUrls: Array.from(new Set(fallbacks)),
    originalUrl: file.webViewLink || `https://drive.google.com/file/d/${encodedId}/view`,
  };
}

export async function fetchDriveFileBlobUrl(
  fileId: string,
  accessToken: string,
  signal?: AbortSignal
): Promise<string> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
    fileId
  )}?alt=media&supportsAllDrives=true`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });

  if (!res.ok) {
    await parseDriveError(res);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new DriveApiError('File yang dikembalikan Google Drive bukan gambar valid.', 422);
  }

  const blob = await res.blob();
  if (blob.size === 0) {
    throw new DriveApiError('File gambar kosong.', 422);
  }

  return URL.createObjectURL(blob);
}
