import {launchImageLibrary} from 'react-native-image-picker';
import {
  chooseConditionPhotos,
  MAX_CONDITION_PHOTOS,
  uploadConditionPhotosBatch,
  type PendingConditionPhoto,
} from './conditionPhotosApi';

jest.mock('../utils/imageCompression', () => ({
  compressClaimPhoto: jest.fn(async (uri: string, name: string) => ({
    uri,
    name,
    type: 'image/webp',
    size: 40_000,
  })),
}));

describe('conditionPhotosApi multi-select & batch upload', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('passes selectionLimit: 0 for unlimited gallery multi-select and returns >5 photos without cap', async () => {
    (launchImageLibrary as jest.Mock).mockResolvedValueOnce({
      assets: Array.from({length: 8}, (_, i) => ({
        uri: `file://${i + 1}.jpg`,
        fileName: `${i + 1}.jpg`,
        fileSize: 1000 + i,
        type: 'image/jpeg',
      })),
    });

    const result = await chooseConditionPhotos('library');

    expect(launchImageLibrary).toHaveBeenCalledWith(
      expect.objectContaining({selectionLimit: 0}),
    );
    expect(result.photos).toHaveLength(8);
    expect(result.notice).toBeNull();
  });

  it('skips duplicate assets matching existing fingerprints', async () => {
    (launchImageLibrary as jest.Mock).mockResolvedValueOnce({
      assets: [
        {uri: 'file://1.jpg', fileName: '1.jpg', fileSize: 1000, type: 'image/jpeg'},
        {uri: 'file://2.jpg', fileName: '2.jpg', fileSize: 2000, type: 'image/jpeg'},
      ],
    });

    const existing = new Set(['1.jpg::1000']);
    const result = await chooseConditionPhotos('library', 5, existing);

    expect(result.photos).toHaveLength(1);
    expect(result.photos[0].name).toBe('2.webp');
  });

  it('uploads photos in a bounded batch and preserves successful uploads on partial failure', async () => {
    const photos: PendingConditionPhoto[] = [
      {id: 'p1', uri: 'file://1.webp', name: '1.webp', type: 'image/webp', size: 1000},
      {id: 'p2', uri: 'file://2.webp', name: '2.webp', type: 'image/webp', size: 1000},
      {id: 'p3', uri: 'file://3.webp', name: '3.webp', type: 'image/webp', size: 1000},
    ];

    const progressEvents: Array<{completed: number; total: number}> = [];
    const updates: Record<string, string | undefined> = {};

    const result = await uploadConditionPhotosBatch(
      photos,
      async photo => {
        if (photo.id === 'p2') {
          throw new Error('Network error');
        }
        return `order-1/customer/${photo.name}`;
      },
      {
        concurrency: 2,
        onPhotoUpdate: (id, patch) => {
          updates[id] = patch.uploadStatus;
        },
        onProgress: progress => progressEvents.push(progress),
      },
    );

    expect(result.uploaded).toHaveLength(2);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0].id).toBe('p2');
    expect(updates.p1).toBe('uploaded');
    expect(updates.p2).toBe('failed');
    expect(updates.p3).toBe('uploaded');
    expect(progressEvents[progressEvents.length - 1]).toEqual({
      completed: 3,
      total: 3,
    });
  });

  it('supports Take Photo on Android (with PermissionsAndroid check) and Web (via input capture=environment)', async () => {
    const {PermissionsAndroid, Platform} = require('react-native');
    const {launchCamera} = require('react-native-image-picker');
    const {chooseClaimPhotos} = require('./claimsApi');

    const origOS = Platform.OS;
    Platform.OS = 'android';
    const checkSpy = jest
      .spyOn(PermissionsAndroid, 'check')
      .mockResolvedValue(false);
    const permSpy = jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValueOnce(PermissionsAndroid.RESULTS.GRANTED);
    (launchCamera as jest.Mock).mockResolvedValueOnce({
      assets: [{uri: 'file://cam.jpg', fileName: 'cam.jpg', fileSize: 1200, type: 'image/jpeg'}],
    });

    const androidPhotos = await chooseConditionPhotos('camera');
    expect(permSpy).toHaveBeenCalledWith(
      PermissionsAndroid.PERMISSIONS.CAMERA,
      expect.any(Object),
    );
    expect(androidPhotos.photos).toHaveLength(1);

    // Surface camera errors visibly instead of returning silently
    permSpy.mockResolvedValueOnce(PermissionsAndroid.RESULTS.GRANTED);
    (launchCamera as jest.Mock).mockResolvedValueOnce({
      errorCode: 'camera_unavailable',
    });
    await expect(chooseClaimPhotos('camera')).rejects.toThrow(
      'Camera access is required to take a claim photo.',
    );

    // Web camera fallback via <input type="file" capture="environment">
    Platform.OS = 'web';
    const createdInputs: any[] = [];
    const origDoc = (globalThis as any).document;
    const origUrl = (globalThis as any).URL;
    (globalThis as any).URL = {createObjectURL: jest.fn(() => 'blob:web-cam-1')};
    (globalThis as any).document = {
      body: {appendChild: jest.fn()},
      createElement: jest.fn(() => {
        const input: any = {
          style: {},
          setAttribute: jest.fn(),
          click: () => {
            input.files = [{name: 'web-cam.jpg', type: 'image/jpeg', size: 2048}];
            input.onchange?.();
          },
        };
        createdInputs.push(input);
        return input;
      }),
    };

    const webCondition = await chooseConditionPhotos('camera');
    expect(createdInputs[0].capture).toBe('environment');
    expect(webCondition.photos).toHaveLength(1);

    const webClaim = await chooseClaimPhotos('camera');
    expect(createdInputs[1].capture).toBe('environment');
    expect(webClaim).toHaveLength(1);

    (globalThis as any).document = origDoc;
    (globalThis as any).URL = origUrl;
    Platform.OS = origOS;
    checkSpy.mockRestore();
    permSpy.mockRestore();
  });
});
