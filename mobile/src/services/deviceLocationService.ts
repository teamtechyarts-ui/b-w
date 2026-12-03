import {
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';

import Geolocation from '@react-native-community/geolocation';

import type {
  LocationCoordinates,
} from '../types/location';

export type LocationPermissionState = 'granted' | 'denied' | 'blocked' | 'unavailable';

const MAX_PRECISE_ACCURACY_METERS = 1000;
const MAX_APPROXIMATE_ACCURACY_METERS = 5000;
const PRIMARY_LOCATION_TIMEOUT_MS = 15000;
const FALLBACK_LOCATION_TIMEOUT_MS = 10000;
const FALLBACK_MAX_AGE_MS = 30000;

type PositionRequestOptions = {
  enableHighAccuracy: boolean;
  timeout: number;
  maximumAge: number;
};

async function hasAndroidPermission(permission: string): Promise<boolean> {
  try {
    return await PermissionsAndroid.check(permission as any);
  } catch {
    return false;
  }
}

export async function checkLocationPermissionStatus(): Promise<LocationPermissionState> {
  if (Platform.OS !== 'android') {
    return 'granted';
  }
  try {
    const fineGranted = await hasAndroidPermission(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    );
    if (fineGranted) {
      return 'granted';
    }
    const coarseGranted = await hasAndroidPermission(
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    );
    return coarseGranted ? 'granted' : 'denied';
  } catch {
    return 'unavailable';
  }
}

export async function requestLocationPermissionDetailed(
  customMessage?: string,
): Promise<LocationPermissionState> {
  if (Platform.OS !== 'android') {
    return 'granted';
  }

  const finePermission = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
  const coarsePermission = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;

  try {
    if (await hasAndroidPermission(finePermission)) {
      return 'granted';
    }
    if (await hasAndroidPermission(coarsePermission)) {
      return 'granted';
    }

    const sdkVersion =
      typeof Platform.Version === 'number'
        ? Platform.Version
        : parseInt(String(Platform.Version || '0'), 10);

    if (
      sdkVersion >= 31 &&
      typeof PermissionsAndroid.requestMultiple === 'function'
    ) {
      const results = await PermissionsAndroid.requestMultiple([
        finePermission,
        coarsePermission,
      ]);
      const fineResult = results?.[finePermission];
      const coarseResult = results?.[coarsePermission];

      if (
        fineResult === PermissionsAndroid.RESULTS.GRANTED ||
        coarseResult === PermissionsAndroid.RESULTS.GRANTED
      ) {
        return 'granted';
      }
      if (
        fineResult === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN &&
        coarseResult === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
      ) {
        return 'blocked';
      }
      return 'denied';
    }

    const result = await PermissionsAndroid.request(finePermission, {
      title: 'Bright & White Location',
      message:
        customMessage ||
        'Bright & White uses your location to select the correct laundry pickup and delivery address.',
      buttonPositive: 'Allow',
      buttonNegative: 'Cancel',
    });

    if (result === PermissionsAndroid.RESULTS.GRANTED) {
      return 'granted';
    } else if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
      return 'blocked';
    }
    return 'denied';
  } catch {
    return 'unavailable';
  }
}

export async function requestAndroidLocationPermission(): Promise<boolean> {
  const status = await requestLocationPermissionDetailed();
  return status === 'granted';
}

function configureGeolocationProvider(): void {
  if (Platform.OS === 'ios') {
    Geolocation.setRNConfiguration({
      skipPermissionRequests: false,
      authorizationLevel: 'whenInUse',
    });
    return;
  }

  if (Platform.OS === 'android') {
    Geolocation.setRNConfiguration({
      skipPermissionRequests: true,
      locationProvider: 'playServices',
    });
  }
}

function validateCoordinates(
  rawLatitude: unknown,
  rawLongitude: unknown,
  rawAccuracy: unknown,
  maxAccuracyMeters: number,
): LocationCoordinates {
  const latitude = Number(rawLatitude);
  const longitude = Number(rawLongitude);
  const accuracy = Number(rawAccuracy);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 ||
    (latitude === 0 && longitude === 0)
  ) {
    throw new Error('Received invalid coordinates from device location provider.');
  }

  if (Number.isFinite(accuracy) && accuracy > maxAccuracyMeters) {
    const lowAccuracyError = new Error(
      `Your location accuracy is low (${Math.round(
        accuracy,
      )}m). Move to an area with a clearer GPS signal and try again.`,
    );
    (lowAccuracyError as any).isLowAccuracy = true;
    throw lowAccuracyError;
  }

  return {
    latitude,
    longitude,
    accuracy: Number.isFinite(accuracy) ? accuracy : undefined,
  };
}

async function requestPositionOnce(
  options: PositionRequestOptions,
  maxAccuracyMeters: number,
  sourceLabel: string,
): Promise<LocationCoordinates> {
  const nativeLocation =
    Platform.OS === 'android'
      ? (NativeModules as any)?.BrightWhiteLocation
      : null;

  if (nativeLocation && typeof nativeLocation.getCurrentLocation === 'function') {
    const raw = await nativeLocation.getCurrentLocation(options);
    if (__DEV__) {
      console.log('[DRIVER_GPS_DIAGNOSTIC]', {
        latitude: Number(raw?.latitude),
        longitude: Number(raw?.longitude),
        accuracyMeters: Number.isFinite(Number(raw?.accuracy))
          ? Number(raw?.accuracy)
          : undefined,
        timestamp: new Date(Number(raw?.timestamp) || Date.now()).toISOString(),
        source: `${sourceLabel}:${raw?.provider || 'native'}`,
      });
    }
    return validateCoordinates(
      raw?.latitude,
      raw?.longitude,
      raw?.accuracy,
      maxAccuracyMeters,
    );
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const guardTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Location request timed out.'));
    }, options.timeout + 2500);

    const finishSuccess = (position: any) => {
      if (settled) return;
      settled = true;
      clearTimeout(guardTimer);

      const timestamp = new Date(
        position?.timestamp || Date.now(),
      ).toISOString();
      const rawAccuracy = Number(position?.coords?.accuracy);

      if (__DEV__) {
        console.log('[DRIVER_GPS_DIAGNOSTIC]', {
          latitude: Number(position?.coords?.latitude),
          longitude: Number(position?.coords?.longitude),
          accuracyMeters: Number.isFinite(rawAccuracy) ? rawAccuracy : undefined,
          timestamp,
          source: sourceLabel,
        });
      }

      try {
        const coords = validateCoordinates(
          position?.coords?.latitude,
          position?.coords?.longitude,
          position?.coords?.accuracy,
          maxAccuracyMeters,
        );
        resolve(coords);
      } catch (err) {
        reject(err);
      }
    };

    const finishError = (error: any) => {
      if (settled) return;
      settled = true;
      clearTimeout(guardTimer);
      const err = new Error(
        error?.message || 'Unable to determine current location',
      );
      (err as any).code = error?.code;
      reject(err);
    };

    const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
    if (Platform.OS === 'web' && nav?.geolocation) {
      nav.geolocation.getCurrentPosition(finishSuccess, finishError, options);
      return;
    }

    Geolocation.getCurrentPosition(finishSuccess, finishError, options);
  });
}

function isRetryableLocationError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if ((error as any).isLowAccuracy) return false;
  const code = (error as any).code;
  // GeolocationPositionError: 1 = PERMISSION_DENIED, 2 = POSITION_UNAVAILABLE, 3 = TIMEOUT
  if (
    code === 1 ||
    code === 'PERMISSION_DENIED' ||
    code === 'LOCATION_DISABLED'
  ) {
    return false;
  }
  if (code === 2 || code === 3) return true;
  const msg = error.message.toLowerCase();
  if (
    msg.includes('permission') ||
    msg.includes('denied') ||
    msg.includes('disabled')
  ) {
    return false;
  }
  return true;
}

export async function getCurrentDeviceLocation(): Promise<LocationCoordinates> {
  const permissionStatus = await requestLocationPermissionDetailed();

  if (permissionStatus === 'blocked') {
    throw new Error(
      'Location permission is blocked. Please enable location access in Settings.',
    );
  }
  if (permissionStatus !== 'granted') {
    throw new Error('Location permission was not granted');
  }

  configureGeolocationProvider();

  const preciseGranted =
    Platform.OS !== 'android' ||
    (await hasAndroidPermission(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    ));
  const maxAccuracyMeters = preciseGranted
    ? MAX_PRECISE_ACCURACY_METERS
    : MAX_APPROXIMATE_ACCURACY_METERS;

  const sourcePrimary =
    Platform.OS === 'web' ? 'browser-geolocation' : 'native-geolocation';

  try {
    return await requestPositionOnce(
      {
        enableHighAccuracy: true,
        timeout: PRIMARY_LOCATION_TIMEOUT_MS,
        maximumAge: 0,
      },
      maxAccuracyMeters,
      sourcePrimary,
    );
  } catch (primaryError) {
    if (Platform.OS === 'web' || !isRetryableLocationError(primaryError)) {
      throw primaryError;
    }

    return requestPositionOnce(
      {
        enableHighAccuracy: false,
        timeout: FALLBACK_LOCATION_TIMEOUT_MS,
        maximumAge: FALLBACK_MAX_AGE_MS,
      },
      maxAccuracyMeters,
      'native-geolocation-fallback',
    );
  }
}
