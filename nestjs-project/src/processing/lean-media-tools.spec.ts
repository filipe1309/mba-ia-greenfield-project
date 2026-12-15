import { playbackMatchesSchema, resourceBudget } from './lean-media-tools';
import { validMediaMetadata } from '../test/video-persistence';

// Authored before implementation; not executed.
describe('lean media policy', () => {
  it('should derive output budget from actual available space, not original length or CRF', () => {
    expect(
      resourceBudget(20_000_000_000n, 30_000_000_000n, 10_000_000_000n),
    ).toBeGreaterThan(0n);
    expect(() =>
      resourceBudget(1_000_000_000n, 30_000_000_000n, 10_000_000_000n),
    ).toThrow();
    expect(
      resourceBudget(40_000_000_000n, 50_000_000_000n, 10n),
    ).toBeGreaterThan(10n);
  });
  it('should reject playback incompatible with the existing database checks', () => {
    const media = validMediaMetadata();
    expect(playbackMatchesSchema(media)).toBe(true);
    expect(playbackMatchesSchema({ ...media, videoCodec: 'vp9' })).toBe(false);
    expect(playbackMatchesSchema({ ...media, width: 641 })).toBe(false);
    expect(playbackMatchesSchema({ ...media, rotation: 90 })).toBe(false);
    expect(
      playbackMatchesSchema({ ...media, pixelFormat: 'yuv420p10le' }),
    ).toBe(false);
  });
});
