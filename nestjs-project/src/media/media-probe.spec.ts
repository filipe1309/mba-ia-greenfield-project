import { parseMediaProbe } from './media-probe';

export function probeDocument(): Record<string, unknown> {
  return {
    format: {
      format_name: 'mov,mp4,m4a,3gp,3g2,mj2',
      duration: '0.04',
      tags: { major_brand: 'isom' },
    },
    streams: [
      {
        index: 0,
        codec_type: 'video',
        codec_name: 'h264',
        width: 320,
        height: 180,
        pix_fmt: 'yuv420p',
        sample_aspect_ratio: '1:1',
        avg_frame_rate: '60000/2002',
        field_order: 'progressive',
        profile: 'High',
        level: 30,
        disposition: { attached_pic: 0 },
      },
    ],
  };
}

describe('parseMediaProbe', () => {
  const pixels = new Set(['yuv420p']);
  it('should retain a short duration, reduce rationals and return only approved fields', () => {
    const result = parseMediaProbe(JSON.stringify(probeDocument()), pixels);
    expect(result.metadata.duration).toBe(0.04);
    expect(result.metadata.frameRate).toEqual({
      numerator: 30000,
      denominator: 1001,
    });
    expect(result.metadata.audio).toBeNull();
    expect(result.metadata.colorTransfer).toBeNull();
    expect(Object.keys(result)).toHaveLength(12);
    expect(result.streamCount).toBe(1);
    expect(result).not.toHaveProperty('format');
  });
  it.each(['{', 'null', '[]', '{}', '{"streams":[],"format":{}}'])(
    'should reject malformed/nonvideo probe %s',
    (value) => {
      expect(() => parseMediaProbe(value, pixels)).toThrow(
        'Invalid media probe',
      );
    },
  );
  it('should reject attached pictures as the only video', () => {
    const doc = probeDocument();
    doc.streams = [{ codec_type: 'video', disposition: { attached_pic: 1 } }];
    expect(() => parseMediaProbe(JSON.stringify(doc), pixels)).toThrow();
  });
  it.each(['0', '-1', 'Infinity', 'NaN'])(
    'should reject invalid duration %s',
    (duration) => {
      const doc = probeDocument();
      doc.format = { format_name: 'matroska,webm', duration };
      expect(() => parseMediaProbe(JSON.stringify(doc), pixels)).toThrow();
    },
  );
  it('should normalize display-matrix rotation without applying it twice', () => {
    const doc = probeDocument();
    const streams = doc.streams as Record<string, unknown>[];
    streams[0].side_data_list = [
      {
        side_data_type: 'Display Matrix',
        rotation: -90,
        displaymatrix:
          '\n00000000: 0 65536 0\n00000001: -65536 0 0\n00000002: 0 0 1073741824\n',
      },
    ];
    streams[0].tags = { rotate: '90' };
    const result = parseMediaProbe(JSON.stringify(doc), pixels);
    expect(result.metadata).toMatchObject({
      rotation: 90,
      width: 320,
      height: 180,
      displayWidth: 180,
      displayHeight: 320,
    });
  });
  it.each([
    { avg_frame_rate: '0/0' },
    { sample_aspect_ratio: '0:1' },
    { width: 0 },
    { pix_fmt: 'not_in_binary' },
    { codec_name: 'av1' },
    { color_transfer: 'smpte2084' },
    { field_order: 'tt' },
    { side_data_list: [{ side_data_type: 'Mastering display metadata' }] },
  ])('should reject unsupported or untrustworthy evidence %j', (patch) => {
    const doc = probeDocument();
    Object.assign((doc.streams as Record<string, unknown>[])[0], patch);
    expect(() => parseMediaProbe(JSON.stringify(doc), pixels)).toThrow();
  });
  it('should map PCM to the approved audio enum, not persist raw codec names', () => {
    const doc = probeDocument();
    (doc.streams as unknown[]).push({
      index: 1,
      codec_type: 'audio',
      codec_name: 'pcm_s16le',
      channels: 6,
      sample_rate: '48000',
    });
    expect(parseMediaProbe(JSON.stringify(doc), pixels).metadata.audio).toEqual(
      { codec: 'pcm', channels: 6, sampleRate: 48000 },
    );
  });
  it('should require EBML doctype evidence instead of identifying WebM by codecs', () => {
    const doc = probeDocument();
    doc.format = { format_name: 'matroska,webm', duration: '1' };
    expect(() => parseMediaProbe(JSON.stringify(doc), pixels)).toThrow();
    expect(
      parseMediaProbe(JSON.stringify(doc), pixels, 'matroska').metadata
        .container,
    ).toBe('matroska');
  });
  it('should reject reflected/sheared display matrices rather than trust rotation alone', () => {
    const doc = probeDocument();
    (doc.streams as Record<string, unknown>[])[0].side_data_list = [
      {
        side_data_type: 'Display Matrix',
        rotation: 0,
        displaymatrix:
          '\n00000000: -65536 0 0\n00000001: 0 65536 0\n00000002: 0 0 1073741824\n',
      },
    ];
    expect(() => parseMediaProbe(JSON.stringify(doc), pixels)).toThrow();
  });
  it('should reject a rigid matrix whose reported angle contradicts its coefficients', () => {
    const doc = probeDocument();
    (doc.streams as Record<string, unknown>[])[0].side_data_list = [
      {
        side_data_type: 'Display Matrix',
        rotation: -90,
        displaymatrix:
          '\n00000000: 65536 0 0\n00000001: 0 65536 0\n00000002: 0 0 1073741824\n',
      },
    ];
    expect(() => parseMediaProbe(JSON.stringify(doc), pixels)).toThrow(
      'Invalid media probe',
    );
  });
  it.each([
    [0, 65536, 0, 0, 65536],
    [-90, 0, 65536, -65536, 0],
    [180, -65536, 0, 0, -65536],
    [90, 0, -65536, 65536, 0],
  ])(
    'should derive clockwise rotation from consistent matrix angle %s',
    (angle, a, b, c, d) => {
      const doc = probeDocument();
      (doc.streams as Record<string, unknown>[])[0].side_data_list = [
        {
          side_data_type: 'Display Matrix',
          rotation: angle,
          displaymatrix: `\n00000000: ${a} ${b} 0\n00000001: ${c} ${d} 0\n00000002: 0 0 1073741824\n`,
        },
      ];
      expect(
        parseMediaProbe(JSON.stringify(doc), pixels).metadata.rotation,
      ).toBe((360 - angle) % 360);
    },
  );
});
