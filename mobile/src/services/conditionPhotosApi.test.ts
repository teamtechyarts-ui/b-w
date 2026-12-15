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

  it('passes remainingSlots as selectionLimit and returns multiple deduplicated photos with cap notice', async () => {
    (launchImageLibrary as jest.Mock).mockResolvedValueOnce({
      assets: [
        {uri: 'file://1.jpg', fileName: '1.jpg', fileSize: 1000, type: 'image/jpeg'},
        {uri: 'file://2.jpg', fileName: '2.jpg', fileSize: 2000, type: 'image/jpeg'},
        {uri: 'file://3.jpg', fileName: '3.jpg', fileSize: 3000, type: 'image/jpeg'},
        {uri: 'file://4.jpg', fileName: '4.jpg', fileSize: 4000, type: 'image/jpeg'},
      ],
    });

    const result = await chooseConditionPhotos('library', 3);

    expect(launchImageLibrary).toHaveBeenCalledWith(
      expect.objectContaining({selectionLimit: 3}),
    );
    expect(result.photos).toHaveLength(3);
    expect(result.notice).toBe(
      `Only the first 3 photos were added (maximum ${MAX_CONDITION_PHOTOS} photos per order).`,
    );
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
});
