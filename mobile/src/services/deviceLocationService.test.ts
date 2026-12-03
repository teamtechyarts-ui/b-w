import {PermissionsAndroid, Platform} from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import {
  checkLocationPermissionStatus,
  getCurrentDeviceLocation,
  requestAndroidLocationPermission,
  requestLocationPermissionDetailed,
} from './deviceLocationService';

jest.mock('@react-native-community/geolocation', () => ({
  setRNConfiguration: jest.fn(),
  getCurrentPosition: jest.fn(),
}));

describe('deviceLocationService', () => {
  const originalVersionDescriptor = Object.getOwnPropertyDescriptor(Platform, 'Version');

  beforeEach(() => {
    jest.clearAllMocks();
    Platform.OS = 'android';
    Object.defineProperty(Platform, 'Version', {
      value: 34,
      configurable: true,
    });
  });

  afterAll(() => {
    if (originalVersionDescriptor) {
      Object.defineProperty(Platform, 'Version', originalVersionDescriptor);
    }
  });

  it('requestAndroidLocationPermission returns true on non-android platforms', async () => {
    Platform.OS = 'ios';
    const result = await requestAndroidLocationPermission();
    expect(result).toBe(true);
  });

  it('requestAndroidLocationPermission requests fine and coarse permissions on Android 12+', async () => {
    Platform.OS = 'android';
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
    jest.spyOn(PermissionsAndroid, 'requestMultiple').mockResolvedValueOnce({
      [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION]:
        PermissionsAndroid.RESULTS.DENIED,
      [PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION]:
        PermissionsAndroid.RESULTS.GRANTED,
    } as any);

    const result = await requestAndroidLocationPermission();
    expect(result).toBe(true);
    expect(PermissionsAndroid.requestMultiple).toHaveBeenCalledWith([
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ]);
  });

  it('checkLocationPermissionStatus returns granted when approximate (coarse) permission is granted', async () => {
    jest
      .spyOn(PermissionsAndroid, 'check')
      .mockResolvedValueOnce(false) // ACCESS_FINE_LOCATION
      .mockResolvedValueOnce(true); // ACCESS_COARSE_LOCATION

    const status = await checkLocationPermissionStatus();
    expect(status).toBe('granted');
  });

  it('requestLocationPermissionDetailed returns blocked when both permissions are never_ask_again', async () => {
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
    jest.spyOn(PermissionsAndroid, 'requestMultiple').mockResolvedValueOnce({
      [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION]:
        PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
      [PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION]:
        PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
    } as any);

    const status = await requestLocationPermissionDetailed();
    expect(status).toBe('blocked');
  });

  it('getCurrentDeviceLocation configures playServices on Android and requests fresh fix', async () => {
    Platform.OS = 'android';
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);

    (Geolocation.getCurrentPosition as jest.Mock).mockImplementationOnce(
      (successCallback, _errorCallback, options) => {
        expect(options).toEqual({
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });

        successCallback({
          coords: {
            latitude: 17.3753,
            longitude: 78.5582,
            accuracy: 15,
          },
          timestamp: Date.now(),
        });
      },
    );

    const location = await getCurrentDeviceLocation();
    expect(Geolocation.setRNConfiguration).toHaveBeenCalledWith({
      skipPermissionRequests: true,
      locationProvider: 'playServices',
    });
    expect(location.latitude).toBe(17.3753);
    expect(location.longitude).toBe(78.5582);
    expect(location.accuracy).toBe(15);
  });

  it('getCurrentDeviceLocation falls back to low-power/network fix when high-accuracy times out', async () => {
    Platform.OS = 'android';
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);

    (Geolocation.getCurrentPosition as jest.Mock)
      .mockImplementationOnce((_successCallback, errorCallback, options) => {
        expect(options.enableHighAccuracy).toBe(true);
        errorCallback({code: 3, message: 'Location request timed out'});
      })
      .mockImplementationOnce((successCallback, _errorCallback, options) => {
        expect(options).toEqual({
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 30000,
        });
        successCallback({
          coords: {
            latitude: 17.3755,
            longitude: 78.5585,
            accuracy: 25,
          },
          timestamp: Date.now(),
        });
      });

    const location = await getCurrentDeviceLocation();
    expect(location.latitude).toBe(17.3755);
    expect(location.longitude).toBe(78.5585);
    expect(location.accuracy).toBe(25);
  });

  it('getCurrentDeviceLocation rejects when precise accuracy exceeds threshold (> 1000m)', async () => {
    Platform.OS = 'android';
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);

    (Geolocation.getCurrentPosition as jest.Mock).mockImplementationOnce(
      (successCallback, _errorCallback) => {
        successCallback({
          coords: {
            latitude: 17.3753,
            longitude: 78.5582,
            accuracy: 1250, // > 1000m
          },
          timestamp: Date.now(),
        });
      },
    );

    await expect(getCurrentDeviceLocation()).rejects.toThrow(
      /Your location accuracy is low/i,
    );
  });

  it('getCurrentDeviceLocation accepts approximate accuracy (<= 5000m) when only coarse permission is granted', async () => {
    Platform.OS = 'android';
    jest
      .spyOn(PermissionsAndroid, 'check')
      .mockResolvedValueOnce(false) // requestLocationPermissionDetailed: fine
      .mockResolvedValueOnce(true)  // requestLocationPermissionDetailed: coarse
      .mockResolvedValueOnce(false); // preciseGranted check: fine

    (Geolocation.getCurrentPosition as jest.Mock).mockImplementationOnce(
      (successCallback) => {
        successCallback({
          coords: {
            latitude: 17.3753,
            longitude: 78.5582,
            accuracy: 2100,
          },
          timestamp: Date.now(),
        });
      },
    );

    const location = await getCurrentDeviceLocation();
    expect(location.latitude).toBe(17.3753);
    expect(location.accuracy).toBe(2100);
  });
});
