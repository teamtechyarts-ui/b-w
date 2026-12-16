import {Platform} from 'react-native';
import {
  launchCamera,
  launchImageLibrary,
  type Asset,
} from 'react-native-image-picker';
import {apiRequest} from './api';
import {deviceReachableUploadUrl} from './claimsApi';
import {compressClaimPhoto} from '../utils/imageCompression';
import {
  ensureNativeCameraPermission,
  pickImagesFromWebInput,
} from '../utils/cameraPicker';

export const MAX_CONDITION_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_CONDITION_PHOTOS = 5;
export const CONDITION_PHOTO_UPLOAD_CONCURRENCY = 3;
export const EXPIRED_PHOTO_NOTICE = 'Photo expired after 7-day retention window';

export type ConditionPhotoMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

export type ConditionPhotoItem = {
  id: string;
  order_id: string;
  order_item_id: string | null;
  uploaded_by: string | null;
  uploader_role: 'customer' | 'driver';
  storage_path: string;
  caption: string | null;
  expires_at: string;
  deleted_at: string | null;
  created_at: string;
  signedUrl: string | null;
  expired: boolean;
  expiredMessage: string | null;
};

export type PendingConditionPhoto = {
  id: string;
  uri: string;
  name: string;
  type: ConditionPhotoMimeType;
  size: number;
  blob?: Blob;
  caption?: string;
  fingerprint?: string;
  uploadStatus?: 'pending' | 'uploading' | 'uploaded' | 'failed';
  storagePath?: string;
  uploadError?: string;
};

export type ChooseConditionPhotosResult = {
  photos: PendingConditionPhoto[];
  notice: string | null;
  errors: string[];
};

const MIME_MAP: Record<string, ConditionPhotoMimeType> = {
  'image/jpg': 'image/jpeg',
  'image/jpeg': 'image/jpeg',
  'image/png': 'image/png',
  'image/webp': 'image/webp',
};

function buildAssetFingerprint(asset: Asset): string {
  if (asset.fileName && typeof asset.fileSize === 'number') {
    return `${asset.fileName.trim().toLowerCase()}::${asset.fileSize}`;
  }
  return asset.uri || '';
}

async function prepareConditionPhotoAsset(
  asset: Asset,
): Promise<PendingConditionPhoto> {
  if (!asset.uri) {
    throw new Error('Selected photo could not be read.');
  }

  const rawType = (asset.type || 'image/jpeg').toLowerCase();
  const normalizedType = MIME_MAP[rawType];
  if (!normalizedType) {
    throw new Error('Only JPEG, PNG, and WebP photos are supported.');
  }

  const rawName = (asset.fileName || `garment-${Date.now()}.jpg`).trim();
  const baseName = rawName.replace(/\.[^.]+$/, '') || `garment-${Date.now()}`;
  const fingerprint = buildAssetFingerprint(asset);

  try {
    const compressed = await compressClaimPhoto(
      asset.uri,
      `${baseName}.webp`,
      asset.fileSize,
    );
    if (compressed.size <= MAX_CONDITION_PHOTO_BYTES) {
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        uri: compressed.uri,
        name: compressed.name,
        type: 'image/webp',
        size: compressed.size,
        blob: compressed.blob,
        fingerprint,
        uploadStatus: 'pending',
      };
    }
  } catch {
    // Fall back to original asset if compression helper throws
  }

  const size = asset.fileSize ?? 0;
  if (size > MAX_CONDITION_PHOTO_BYTES) {
    throw new Error(`"${rawName}" exceeds the 5 MB limit.`);
  }

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    uri: asset.uri,
    name: rawName,
    type: normalizedType,
    size,
    blob: (asset as any).blob,
    fingerprint,
    uploadStatus: 'pending',
  };
}

export async function chooseConditionPhotos(
  source: 'camera' | 'library',
  _remainingSlots?: number,
  existingFingerprints: Set<string> = new Set(),
): Promise<ChooseConditionPhotosResult> {
  let assets: Asset[] = [];

  if (Platform.OS === 'web') {
    assets = await pickImagesFromWebInput(source, source === 'library');
  } else {
    if (source === 'camera') {
      await ensureNativeCameraPermission();
    }
    const options = {
      mediaType: 'photo' as const,
      maxWidth: 1280,
      maxHeight: 1280,
      quality: 0.8 as const,
      saveToPhotos: false,
      selectionLimit: source === 'camera' ? 1 : 0,
      assetRepresentationMode: 'compatible' as const,
    };

    const result =
      source === 'camera'
        ? await launchCamera(options)
        : await launchImageLibrary(options);

    if (result.errorCode === 'camera_unavailable') {
      throw new Error('Camera is unavailable on this device.');
    }
    if (result.errorCode === 'permission') {
      throw new Error(
        source === 'camera'
          ? 'Camera permission was denied. Please allow camera access in Settings.'
          : 'Photo library permission was denied. Please allow photo access in Settings.',
      );
    }
    if (result.errorCode) {
      throw new Error(result.errorMessage || 'Unable to capture or select photo.');
    }

    if (result.didCancel || !result.assets || result.assets.length === 0) {
      return {photos: [], notice: null, errors: []};
    }
    assets = result.assets;
  }

  if (assets.length === 0) {
    return {photos: [], notice: null, errors: []};
  }

  const seen = new Set(existingFingerprints);
  const uniqueAssets: Asset[] = [];
  let skippedDuplicates = 0;

  for (const asset of assets) {
    if (!asset?.uri) continue;
    const fp = buildAssetFingerprint(asset);
    if (fp && seen.has(fp)) {
      skippedDuplicates += 1;
      continue;
    }
    if (fp) seen.add(fp);
    uniqueAssets.push(asset);
  }

  let notice: string | null = null;
  if (skippedDuplicates > 0 && uniqueAssets.length === 0) {
    notice = 'Selected photo is already attached.';
  }

  const photos: PendingConditionPhoto[] = [];
  const errors: string[] = [];

  for (const asset of uniqueAssets) {
    try {
      const prepared = await prepareConditionPhotoAsset(asset);
      photos.push(prepared);
    } catch (err: any) {
      errors.push(err?.message || 'Unable to process selected photo.');
    }
  }

  return {photos, notice, errors};
}

export async function chooseConditionPhoto(
  source: 'camera' | 'library',
): Promise<PendingConditionPhoto | null> {
  const result = await chooseConditionPhotos(source, 1);
  if (result.errors.length > 0 && result.photos.length === 0) {
    throw new Error(result.errors[0]);
  }
  return result.photos[0] ?? null;
}

async function putSignedConditionPhoto(
  signedUrl: string,
  photo: PendingConditionPhoto,
) {
  let body: Blob;
  if (photo.blob) {
    body = photo.blob;
  } else {
    const localRes = await fetch(photo.uri);
    body = await localRes.blob();
  }

  if (body.size === 0) {
    throw new Error('Selected photo is empty.');
  }
  if (body.size > MAX_CONDITION_PHOTO_BYTES) {
    throw new Error('Photo exceeds the 5 MB size limit.');
  }

  const uploadRes = await fetch(deviceReachableUploadUrl(signedUrl), {
    method: 'PUT',
    headers: {
      'Content-Type': photo.type,
    },
    body,
  });

  if (!uploadRes.ok) {
    throw new Error('Unable to upload photo to storage.');
  }
}

export async function uploadCheckoutConditionPhoto(
  accessToken: string,
  photo: PendingConditionPhoto,
): Promise<{storagePath: string; caption?: string}> {
  if (photo.uploadStatus === 'uploaded' && photo.storagePath) {
    return {
      storagePath: photo.storagePath,
      ...(photo.caption?.trim() ? {caption: photo.caption.trim()} : {}),
    };
  }

  const upload = await apiRequest<{
    path: string;
    signedUrl: string;
    token?: string;
  }>('/orders/condition-photos/upload-url', {
    accessToken,
    method: 'POST',
    body: {fileName: photo.name, uploaderRole: 'customer'},
  });

  if (!upload.path || !upload.signedUrl) {
    throw new Error('Unable to prepare garment photo upload.');
  }

  await putSignedConditionPhoto(upload.signedUrl, photo);

  return {
    storagePath: upload.path,
    ...(photo.caption?.trim() ? {caption: photo.caption.trim()} : {}),
  };
}

export async function uploadDriverPickupConditionPhoto(
  accessToken: string,
  orderId: string,
  photo: PendingConditionPhoto,
): Promise<string> {
  if (photo.uploadStatus === 'uploaded' && photo.storagePath) {
    return photo.storagePath;
  }

  const upload = await apiRequest<{
    path: string;
    signedUrl: string;
    token?: string;
  }>(`/orders/${encodeURIComponent(orderId)}/condition-photos/upload-url`, {
    accessToken,
    method: 'POST',
    body: {fileName: photo.name, uploaderRole: 'driver'},
  });

  if (!upload.path || !upload.signedUrl) {
    throw new Error('Unable to prepare pickup condition photo upload.');
  }

  await putSignedConditionPhoto(upload.signedUrl, photo);
  return upload.path;
}

export async function uploadConditionPhotosBatch(
  photos: PendingConditionPhoto[],
  uploadFn: (photo: PendingConditionPhoto) => Promise<string>,
  options: {
    concurrency?: number;
    onPhotoUpdate?: (
      photoId: string,
      patch: Partial<PendingConditionPhoto>,
    ) => void;
    onProgress?: (progress: {completed: number; total: number}) => void;
  } = {},
): Promise<{
  uploaded: PendingConditionPhoto[];
  failed: PendingConditionPhoto[];
}> {
  const concurrency = Math.max(
    1,
    Math.min(options.concurrency ?? CONDITION_PHOTO_UPLOAD_CONCURRENCY, 5),
  );
  const queue = photos.filter(
    p => !(p.uploadStatus === 'uploaded' && p.storagePath),
  );
  const total = queue.length;
  let completed = 0;

  options.onProgress?.({completed: 0, total});

  const uploaded: PendingConditionPhoto[] = photos.filter(
    p => p.uploadStatus === 'uploaded' && p.storagePath,
  );
  const failed: PendingConditionPhoto[] = [];

  let cursor = 0;
  async function worker() {
    while (cursor < queue.length) {
      const idx = cursor;
      cursor += 1;
      const photo = queue[idx];

      options.onPhotoUpdate?.(photo.id, {
        uploadStatus: 'uploading',
        uploadError: undefined,
      });

      try {
        const storagePath = await uploadFn(photo);
        const donePhoto: PendingConditionPhoto = {
          ...photo,
          uploadStatus: 'uploaded',
          storagePath,
          uploadError: undefined,
        };
        uploaded.push(donePhoto);
        options.onPhotoUpdate?.(photo.id, {
          uploadStatus: 'uploaded',
          storagePath,
          uploadError: undefined,
        });
      } catch (err: any) {
        const errorMsg = err?.message || 'Upload failed. Tap retry.';
        const failedPhoto: PendingConditionPhoto = {
          ...photo,
          uploadStatus: 'failed',
          uploadError: errorMsg,
        };
        failed.push(failedPhoto);
        options.onPhotoUpdate?.(photo.id, {
          uploadStatus: 'failed',
          uploadError: errorMsg,
        });
      } finally {
        completed += 1;
        options.onProgress?.({completed, total});
      }
    }
  }

  if (total > 0) {
    await Promise.all(
      Array.from({length: Math.min(concurrency, total)}, () => worker()),
    );
  }

  return {uploaded, failed};
}
