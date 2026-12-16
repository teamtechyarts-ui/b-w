import {Alert, PermissionsAndroid, Platform} from 'react-native';
import type {Asset} from 'react-native-image-picker';

export type WebImageAsset = Asset & {blob?: Blob};

export async function ensureNativeCameraPermission(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  const check = (PermissionsAndroid as any)?.check;
  if (typeof check === 'function') {
    try {
      const alreadyGranted = await check(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (alreadyGranted) {
        return;
      }
    } catch {
      // Fall through to PermissionsAndroid.request
    }
  }
  const request = (PermissionsAndroid as any)?.request;
  if (typeof request !== 'function') {
    return;
  }
  const granted = await request(PermissionsAndroid.PERMISSIONS.CAMERA, {
    title: 'Camera Permission',
    message: 'Bright & White needs camera access to take garment and claim photos.',
    buttonPositive: 'Allow',
    buttonNegative: 'Cancel',
  });
  if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
    Alert.alert?.(
      'Camera Permission Required',
      'Please allow camera access in Settings to take photos.',
    );
    throw new Error('Camera permission was denied. Please allow camera access in Settings.');
  }
}

async function openWebLiveCameraModal(): Promise<WebImageAsset[] | null> {
  const nav = (globalThis as any)?.navigator;
  const doc = (globalThis as any)?.document;
  if (!nav?.mediaDevices?.getUserMedia || !doc?.createElement || !doc?.body) {
    return null;
  }

  let facingMode: 'environment' | 'user' = 'environment';
  let stream: MediaStream | null = null;
  try {
    stream = await nav.mediaDevices.getUserMedia({
      video: {facingMode},
      audio: false,
    });
  } catch {
    try {
      stream = await nav.mediaDevices.getUserMedia({video: true, audio: false});
    } catch {
      return null;
    }
  }

  return new Promise<WebImageAsset[]>(resolve => {
    const overlay = doc.createElement('div');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'Take Photo');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;';

    const card = doc.createElement('div');
    card.style.cssText =
      'width:100%;max-width:480px;background:#111827;border-radius:16px;overflow:hidden;border:1px solid #374151;display:flex;flex-direction:column;';

    const video = doc.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    video.style.cssText = 'width:100%;max-height:60vh;background:#000;object-fit:cover;';
    video.srcObject = stream;

    const controls = doc.createElement('div');
    controls.style.cssText =
      'display:flex;gap:10px;padding:14px;justify-content:space-between;align-items:center;background:#111827;';

    const cancelBtn = doc.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.style.cssText =
      'padding:10px 14px;border-radius:10px;border:1px solid #4B5563;background:#1F2937;color:#F9FAFB;font-weight:700;cursor:pointer;';

    const switchBtn = doc.createElement('button');
    switchBtn.type = 'button';
    switchBtn.textContent = 'Switch Camera';
    switchBtn.style.cssText =
      'padding:10px 14px;border-radius:10px;border:1px solid #4B5563;background:#1F2937;color:#F9FAFB;font-weight:700;cursor:pointer;';

    const captureBtn = doc.createElement('button');
    captureBtn.type = 'button';
    captureBtn.textContent = 'Capture Photo';
    captureBtn.style.cssText =
      'padding:10px 18px;border-radius:10px;border:none;background:#1E7866;color:#FFFFFF;font-weight:800;cursor:pointer;';

    let settled = false;
    const stopStream = () => {
      try {
        stream?.getTracks?.().forEach(t => t.stop());
      } catch {}
    };
    const cleanup = (assets: WebImageAsset[]) => {
      if (settled) return;
      settled = true;
      stopStream();
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
      resolve(assets);
    };

    cancelBtn.onclick = () => cleanup([]);

    switchBtn.onclick = async () => {
      facingMode = facingMode === 'environment' ? 'user' : 'environment';
      stopStream();
      try {
        stream = await nav.mediaDevices.getUserMedia({
          video: {facingMode},
          audio: false,
        });
        video.srcObject = stream;
      } catch {
        // Keep modal open if switch fails
      }
    };

    captureBtn.onclick = () => {
      const canvas = doc.createElement('canvas');
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      const ctx = canvas.getContext?.('2d');
      ctx?.drawImage?.(video, 0, 0, canvas.width, canvas.height);

      const urlApi = (globalThis as any)?.URL;
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob(
          (blob: Blob | null) => {
            if (!blob) {
              cleanup([]);
              return;
            }
            const fileName = `camera-${Date.now()}.jpg`;
            const file =
              typeof File === 'function'
                ? new File([blob], fileName, {type: 'image/jpeg'})
                : blob;
            cleanup([
              {
                uri:
                  typeof urlApi?.createObjectURL === 'function'
                    ? urlApi.createObjectURL(file)
                    : '',
                fileName,
                type: 'image/jpeg',
                fileSize: blob.size,
                blob: file,
              },
            ]);
          },
          'image/jpeg',
          0.85,
        );
      } else {
        cleanup([]);
      }
    };

    controls.appendChild(cancelBtn);
    controls.appendChild(switchBtn);
    controls.appendChild(captureBtn);
    card.appendChild(video);
    card.appendChild(controls);
    overlay.appendChild(card);
    doc.body.appendChild(overlay);
  });
}

export async function pickImagesFromWebInput(
  source: 'camera' | 'library',
  multiple: boolean,
): Promise<WebImageAsset[]> {
  if (source === 'camera') {
    const liveResult = await openWebLiveCameraModal();
    if (liveResult !== null) {
      return liveResult;
    }
  }

  const doc = (globalThis as any)?.document;
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('Image picker is unavailable in this browser environment.');
  }

  return new Promise<WebImageAsset[]>(resolve => {
    const input = doc.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = source === 'library' && multiple;
    if (source === 'camera') {
      input.capture = 'environment';
      input.setAttribute?.('capture', 'environment');
    }
    input.style.display = 'none';

    let settled = false;
    const cleanup = () => {
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
      const win = (globalThis as any)?.window;
      if (win?.removeEventListener) {
        win.removeEventListener('focus', onWindowFocus);
      }
    };
    const finish = (assets: WebImageAsset[]) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(assets);
    };

    const onWindowFocus = () => {
      setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          finish([]);
        }
      }, 400);
    };

    input.onchange = () => {
      const files: File[] = Array.from(input.files || []);
      const urlApi = (globalThis as any)?.URL;
      const assets: WebImageAsset[] = files.map(file => ({
        uri: typeof urlApi?.createObjectURL === 'function' ? urlApi.createObjectURL(file) : '',
        fileName: file.name || `photo-${Date.now()}.jpg`,
        type: file.type || 'image/jpeg',
        fileSize: file.size,
        blob: file,
      }));
      finish(assets.filter(a => Boolean(a.uri || a.blob)));
    };

    input.oncancel = () => finish([]);

    const win = (globalThis as any)?.window;
    if (win?.addEventListener) {
      win.addEventListener('focus', onWindowFocus, {once: true});
    }

    doc.body?.appendChild?.(input);
    input.click();
  });
}
