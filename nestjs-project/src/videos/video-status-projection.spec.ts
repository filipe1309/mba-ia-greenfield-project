import { projectMetadata } from './video-status-projection';
import type { VideoMetadata } from './video-metadata';

describe('projectMetadata', () => {
  const valid: VideoMetadata = {
    original: {
      container: 'mp4',
      videoCodec: 'h264',
      width: 1280,
      height: 720,
      displayWidth: 1280,
      displayHeight: 720,
      rotation: 0,
      sampleAspectRatio: { numerator: 1, denominator: 1 },
      frameRate: { numerator: 30, denominator: 1 },
      duration: 1,
      pixelFormat: 'yuv420p',
      colorSpace: null,
      colorTransfer: null,
      colorPrimaries: null,
      audio: null,
    },
    playback: null,
  };
  it('constructs a closed nested object, not persisted extra keys', () => {
    const poisoned = JSON.parse(JSON.stringify(valid)) as VideoMetadata;
    Object.assign(poisoned.original, {
      privateKey: 'secret',
      signedUrl: 'https://private',
    });
    expect(projectMetadata(poisoned)).toEqual(valid);
  });
  it.each(['pixelFormat', 'container', 'videoCodec', 'colorSpace'])(
    'rejects private URL poison in %s',
    (field) => {
      const poisoned = JSON.parse(JSON.stringify(valid)) as VideoMetadata;
      Object.assign(poisoned.original, {
        [field]: 'https://private?uploadId=secret',
      });
      expect(projectMetadata(poisoned)).toBeNull();
    },
  );
  it('fails closed for malformed nested metadata instead of throwing', () => {
    expect(
      projectMetadata({
        original: null,
        playback: null,
      } as unknown as VideoMetadata),
    ).toBeNull();
  });
  it('rejects oversized persisted JSON even if the excess keys would be dropped', () => {
    const poisoned = { ...valid, privateData: 'x'.repeat(65536) };
    expect(projectMetadata(poisoned)).toBeNull();
  });
});
