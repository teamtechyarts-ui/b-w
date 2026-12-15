import {Platform} from 'react-native';
import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import {
  GOOGLE_ANDROID_CLIENT_ID,
  GOOGLE_WEB_CLIENT_ID,
} from '../config/environment';
import {signInWithGoogleIdToken} from './authApi';
import {apiRequest} from './api';
import {accountRoleFromProfile} from './driverProfileApi';
import type {AuthSessionResponse} from '../types/session';

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let configuredNativeClientId: string | null = null;
let cachedRemoteWebClientId: string | null = null;
let activeWebCredentialHandler: ((response: {credential?: string}) => void) | null =
  null;
let gsiScriptPromise: Promise<void> | null = null;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function createWebNoncePair(): Promise<{
  rawNonce: string;
  hashedNonce: string;
}> {
  const webCrypto = (globalThis as any)?.crypto;
  if (!webCrypto?.getRandomValues || !webCrypto?.subtle?.digest) {
    throw new Error(
      'Secure Web Crypto API is unavailable in this browser context. Use localhost or HTTPS for Google Sign-In.',
    );
  }
  const randomBytes = new Uint8Array(32);
  webCrypto.getRandomValues(randomBytes);
  const rawNonce = toHex(randomBytes);
  const encoded = new TextEncoder().encode(rawNonce);
  const digestBuffer = await webCrypto.subtle.digest('SHA-256', encoded);
  const hashedNonce = toHex(new Uint8Array(digestBuffer));
  return {rawNonce, hashedNonce};
}

export function getGoogleClientConfig() {
  return {
    androidClientId: GOOGLE_ANDROID_CLIENT_ID,
    webClientId: GOOGLE_WEB_CLIENT_ID,
  };
}

export function ensureGoogleSignInConfigured(overrideWebClientId?: string): string {
  const {androidClientId, webClientId: envWebClientId} = getGoogleClientConfig();
  const webClientId = (overrideWebClientId || envWebClientId || cachedRemoteWebClientId || '').trim();
  if (!webClientId) {
    throw new Error(
      'Google Sign-In is not configured yet. Set BW_GOOGLE_WEB_CLIENT_ID in mobile/.env (Web OAuth Client ID from Google Cloud project brightandwhite).',
    );
  }
  if (webClientId === androidClientId) {
    throw new Error(
      'BW_GOOGLE_WEB_CLIENT_ID must be your Web OAuth Client ID, not BW_GOOGLE_ANDROID_CLIENT_ID.',
    );
  }
  if (Platform.OS !== 'web' && configuredNativeClientId !== webClientId) {
    GoogleSignin.configure({
      webClientId,
      offlineAccess: false,
      scopes: ['email', 'profile'],
    });
    configuredNativeClientId = webClientId;
  }
  return webClientId;
}

export async function resolveGoogleSignInConfigured(): Promise<string> {
  const {webClientId} = getGoogleClientConfig();
  const localId = (webClientId || cachedRemoteWebClientId || '').trim();
  if (localId) {
    return ensureGoogleSignInConfigured(localId);
  }

  try {
    const remote = await apiRequest<{googleWebClientId?: string | null}>('/auth/public-config');
    const fetchedId = remote?.googleWebClientId?.trim() || '';
    if (fetchedId) {
      cachedRemoteWebClientId = fetchedId;
      return ensureGoogleSignInConfigured(fetchedId);
    }
  } catch {
    // Fall through to standard configuration error if backend fallback is unreachable
  }

  return ensureGoogleSignInConfigured();
}

function getWebGoogleAccountsId(): any {
  return (globalThis as any)?.window?.google?.accounts?.id ?? null;
}

function loadGoogleIdentityScript(): Promise<void> {
  if (getWebGoogleAccountsId()) {
    return Promise.resolve();
  }
  if (gsiScriptPromise) {
    return gsiScriptPromise;
  }

  const doc = (globalThis as any)?.document;
  if (!doc) {
    return Promise.reject(
      new Error('Google Sign-In on web requires a browser environment.'),
    );
  }

  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = doc.querySelector(`script[src="${GSI_SCRIPT_SRC}"]`);
    if (existing) {
      if (getWebGoogleAccountsId()) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), {once: true});
      existing.addEventListener(
        'error',
        () => {
          gsiScriptPromise = null;
          reject(
            new Error(
              'Unable to load Google Sign-In script. Please check your internet connection.',
            ),
          );
        },
        {once: true},
      );
      return;
    }

    const script = doc.createElement('script');
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(
        new Error(
          'Unable to load Google Sign-In script. Please check your internet connection.',
        ),
      );
    };
    doc.head.appendChild(script);
  });

  return gsiScriptPromise;
}

function openWebGoogleButtonModal(
  googleId: any,
  onCancel: () => void,
  onError: (err: Error) => void,
): (() => void) | null {
  const doc = (globalThis as any)?.document;
  if (!doc || !doc.body || typeof googleId.renderButton !== 'function') {
    return null;
  }

  const overlay = doc.createElement('div');
  overlay.id = 'bw-google-signin-modal';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.style.position = 'fixed';
  overlay.style.inset = '0';
  overlay.style.zIndex = '99999';
  overlay.style.backgroundColor = 'rgba(17, 24, 39, 0.55)';
  overlay.style.display = 'flex';
  overlay.style.alignItems = 'center';
  overlay.style.justifyContent = 'center';
  overlay.style.padding = '16px';

  const card = doc.createElement('div');
  card.style.backgroundColor = '#FFFFFF';
  card.style.borderRadius = '16px';
  card.style.padding = '24px';
  card.style.width = '100%';
  card.style.maxWidth = '340px';
  card.style.boxShadow = '0 20px 40px rgba(0, 0, 0, 0.2)';
  card.style.textAlign = 'center';
  card.style.fontFamily =
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  const heading = doc.createElement('div');
  heading.textContent = 'Continue with Google';
  heading.style.fontSize = '18px';
  heading.style.fontWeight = '700';
  heading.style.color = '#111827';
  heading.style.marginBottom = '8px';

  const subtitle = doc.createElement('div');
  subtitle.textContent = 'Select your Google account below to sign in.';
  subtitle.style.fontSize = '13px';
  subtitle.style.color = '#6B7280';
  subtitle.style.marginBottom = '18px';

  const buttonHost = doc.createElement('div');
  buttonHost.style.display = 'flex';
  buttonHost.style.justifyContent = 'center';
  buttonHost.style.minHeight = '44px';

  const cancelBtn = doc.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.style.marginTop = '16px';
  cancelBtn.style.padding = '8px 16px';
  cancelBtn.style.border = 'none';
  cancelBtn.style.background = 'transparent';
  cancelBtn.style.color = '#4B5563';
  cancelBtn.style.fontSize = '14px';
  cancelBtn.style.fontWeight = '600';
  cancelBtn.style.cursor = 'pointer';

  cancelBtn.onclick = () => onCancel();
  overlay.onclick = (event: any) => {
    if (event?.target === overlay) {
      onCancel();
    }
  };

  card.appendChild(heading);
  card.appendChild(subtitle);
  card.appendChild(buttonHost);
  card.appendChild(cancelBtn);
  overlay.appendChild(card);
  doc.body.appendChild(overlay);

  try {
    googleId.renderButton(buttonHost, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      width: 260,
    });
  } catch (err: any) {
    if (overlay.parentNode) {
      overlay.parentNode.removeChild(overlay);
    }
    onError(
      new Error(
        err?.message ||
          'Unable to render Google Sign-In button. Verify Authorized JavaScript origins in Google Cloud Console.',
      ),
    );
    return null;
  }

  return () => {
    if (overlay.parentNode) {
      overlay.parentNode.removeChild(overlay);
    }
  };
}

async function signInWithGoogleWeb(
  webClientId: string,
): Promise<{idToken: string; rawNonce: string} | null> {
  await loadGoogleIdentityScript();
  const googleId = getWebGoogleAccountsId();
  if (!googleId) {
    throw new Error('Google Identity Services failed to initialize.');
  }

  const {rawNonce, hashedNonce} = await createWebNoncePair();

  return new Promise<{idToken: string; rawNonce: string} | null>(
    (resolve, reject) => {
      let settled = false;
      let closeFallbackModal: (() => void) | null = null;

      const cleanup = () => {
        activeWebCredentialHandler = null;
        if (closeFallbackModal) {
          closeFallbackModal();
          closeFallbackModal = null;
        }
      };

      const resolveOnce = (
        value: {idToken: string; rawNonce: string} | null,
      ) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      };

      const rejectOnce = (error: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error);
      };

      activeWebCredentialHandler = (response: {credential?: string}) => {
        if (response?.credential) {
          resolveOnce({idToken: response.credential, rawNonce});
        } else {
          rejectOnce(new Error('Google did not return a valid ID token.'));
        }
      };

      googleId.initialize({
        client_id: webClientId,
        ux_mode: 'popup',
        use_fedcm_for_prompt: true,
        nonce: hashedNonce,
        callback: (response: {credential?: string}) => {
          activeWebCredentialHandler?.(response);
        },
        cancel_on_tap_outside: true,
      });

      googleId.prompt((notification: any) => {
        if (settled) return;

        if (notification?.isDismissedMoment?.()) {
          const reason = notification.getDismissedReason?.();
          if (reason !== 'credential_returned') {
            resolveOnce(null);
          }
          return;
        }

        if (
          notification?.isNotDisplayed?.() ||
          notification?.isSkippedMoment?.()
        ) {
          if (!closeFallbackModal) {
            closeFallbackModal = openWebGoogleButtonModal(
              googleId,
              () => resolveOnce(null),
              err => rejectOnce(err),
            );
            if (!closeFallbackModal && !settled) {
              rejectOnce(
                new Error(
                  'Google Sign-In prompt could not be displayed. Ensure this origin is added to Authorized JavaScript origins in Google Cloud Console.',
                ),
              );
            }
          }
        }
      });
    },
  );
}

async function completeCustomerGoogleSession(
  idToken: string,
  nonce?: string,
): Promise<AuthSessionResponse> {
  let response: AuthSessionResponse;
  try {
    response = await signInWithGoogleIdToken(idToken, nonce);
  } catch (err: any) {
    if (err?.status === 404) {
      throw new Error(
        'Google Sign-In is not available on this server yet (404). Please deploy the latest backend.',
      );
    }
    throw new Error(
      err?.message ||
        'Google sign-in succeeded, but the backend rejected the session.',
    );
  }

  const role = accountRoleFromProfile(response.profile ?? response);
  if (role && role !== 'customer') {
    if (Platform.OS === 'web') {
      getWebGoogleAccountsId()?.disableAutoSelect?.();
    } else {
      await GoogleSignin.signOut().catch(() => {});
    }
    throw new Error('Google Sign-In is only available for customer accounts.');
  }

  return response;
}

export async function signOutGoogle(): Promise<void> {
  if (Platform.OS === 'web') {
    getWebGoogleAccountsId()?.disableAutoSelect?.();
    return;
  }
  await GoogleSignin.signOut().catch(() => {});
  await GoogleSignin.revokeAccess().catch(() => {});
}

export async function signInWithGoogle(): Promise<AuthSessionResponse | null> {
  const webClientId = await resolveGoogleSignInConfigured();

  if (Platform.OS === 'web') {
    const webResult = await signInWithGoogleWeb(webClientId);
    if (!webResult) {
      return null;
    }
    return await completeCustomerGoogleSession(
      webResult.idToken,
      webResult.rawNonce,
    );
  }

  try {
    await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog: true});
    // Clear any cached Play Services account selection so the native account chooser always appears
    await GoogleSignin.signOut().catch(() => {});
    const response = await GoogleSignin.signIn();

    if (isCancelledResponse(response)) {
      return null;
    }

    if (!isSuccessResponse(response) || !response.data.idToken) {
      throw new Error(
        'Google did not return a valid ID token. Please verify your Web Client ID and SHA-1 configuration.',
      );
    }

    return await completeCustomerGoogleSession(response.data.idToken);
  } catch (err: any) {
    if (isErrorWithCode(err)) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED) {
        return null;
      }
      if (err.code === statusCodes.IN_PROGRESS) {
        throw new Error('Google Sign-In is already in progress.');
      }
      if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Google Play Services is unavailable or out of date on this device.');
      }
      if (
        err.code === '10' ||
        err.code === 'DEVELOPER_ERROR' ||
        String(err.message || '').includes('DEVELOPER_ERROR')
      ) {
        throw new Error(
          'Google Sign-In configuration mismatch (DEVELOPER_ERROR). Verify that Android package "in.brightandwhite.app" and your keystore SHA-1 match the Android OAuth Client in Google Cloud Console.',
        );
      }
    }
    if (String(err?.message || '').includes('DEVELOPER_ERROR')) {
      throw new Error(
        'Google Sign-In configuration mismatch (DEVELOPER_ERROR). Verify that Android package "in.brightandwhite.app" and your keystore SHA-1 match the Android OAuth Client in Google Cloud Console.',
      );
    }
    throw err;
  }
}
