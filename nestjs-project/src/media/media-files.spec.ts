import {
  inspectMp4Layout,
  inspectJpeg,
  inspectEbmlContainer,
} from './media-files';
import type { MediaInspectionContext } from './media-inspection';

describe('media file validation', () => {
  const context = (): MediaInspectionContext => ({
    signal: new AbortController().signal,
    deadline: Date.now() + 90_000,
    guard: { check: () => Promise.resolve(undefined) },
  });
  function box(type: string, size = 8): Buffer {
    const data = Buffer.alloc(size);
    data.writeUInt32BE(size);
    data.write(type, 4, 'ascii');
    return data;
  }
  it('should require a real moov before mdat, not merely a faststart argument', async () => {
    const bytes = Buffer.concat([
      box('ftyp', 16),
      box('moov', 16),
      box('mdat', 16),
    ]);
    expect(
      await inspectMp4Layout(
        BigInt(bytes.length),
        (offset, length) =>
          Promise.resolve(
            bytes.subarray(Number(offset), Number(offset) + length),
          ),
        context(),
      ),
    ).toBe(true);
    const wrong = Buffer.concat([
      box('ftyp', 16),
      box('mdat', 16),
      box('moov', 16),
    ]);
    expect(
      await inspectMp4Layout(
        BigInt(wrong.length),
        (offset, length) =>
          Promise.resolve(
            wrong.subarray(Number(offset), Number(offset) + length),
          ),
        context(),
      ),
    ).toBe(false);
  });
  it('should reject truncated/overflowing MP4 boxes', async () => {
    const bytes = box('moov');
    bytes.writeUInt32BE(1000);
    expect(
      await inspectMp4Layout(8n, () => Promise.resolve(bytes), context()),
    ).toBe(false);
  });
  it.each(['abort', 'fence'] as const)(
    'should not read another MP4 box after %s during inspection',
    async (failure) => {
      const controller = new AbortController();
      let lost = false;
      const inspection = {
        ...context(),
        signal: controller.signal,
        guard: {
          check: () => {
            if (lost) return Promise.reject(new Error('stale fence'));
            return Promise.resolve();
          },
        },
      };
      const read = jest.fn(() => {
        if (failure === 'abort') controller.abort();
        else lost = true;
        return Promise.resolve(box('ftyp', 16));
      });
      await expect(
        inspectMp4Layout(48n, read, inspection),
      ).rejects.toMatchObject({
        code: failure === 'abort' ? 'ABORT' : 'GUARD',
      });
      expect(read).toHaveBeenCalledTimes(1);
    },
  );
  it('should reject a fake JPEG, missing end marker and zero geometry', () => {
    expect(() => inspectJpeg(Buffer.from('not a jpeg'))).toThrow();
    expect(() => inspectJpeg(Buffer.from([0xff, 0xd8, 0xff, 0xd9]))).toThrow();
  });
  it('should inspect beyond SOF and require a bounded nonempty scan ending at EOI', () => {
    // Structural marker fixture only, NOT a decodable/qualified JPEG.
    const frame = Buffer.from([
      0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 180, 1, 64, 1, 1, 0x11, 0,
    ]);
    const scan = Buffer.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0]);
    const end = Buffer.from([0xff, 0xd9]);
    expect(() => inspectJpeg(Buffer.concat([frame, end]))).toThrow();
    expect(() => inspectJpeg(Buffer.concat([frame, scan, end]))).toThrow();
    expect(() =>
      inspectJpeg(
        Buffer.concat([frame, Buffer.from([0xff, 0xe0, 0xff, 0xff]), end]),
      ),
    ).toThrow();
    expect(
      inspectJpeg(
        Buffer.concat([frame, scan, Buffer.from([1, 0xff, 0, 2]), end]),
      ),
    ).toEqual({ width: 320, height: 180 });
    expect(() =>
      inspectJpeg(Buffer.concat([frame, scan, Buffer.from([1]), end, end])),
    ).toThrow();
  });
  it('should distinguish WebM from Matroska using the EBML header, not codec guesses', () => {
    const header = (name: string) =>
      Buffer.concat([
        Buffer.from([
          0x1a,
          0x45,
          0xdf,
          0xa3,
          0x80 | (3 + name.length),
          0x42,
          0x82,
          0x80 | name.length,
        ]),
        Buffer.from(name),
      ]);
    expect(inspectEbmlContainer(header('webm'))).toBe('webm');
    expect(inspectEbmlContainer(header('matroska'))).toBe('matroska');
    expect(() => inspectEbmlContainer(header('not-webm'))).toThrow();
  });
});
