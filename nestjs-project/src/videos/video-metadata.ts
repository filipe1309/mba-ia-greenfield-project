export interface MediaMetadata {
  container: 'mp4' | 'mov' | 'matroska' | 'webm';
  videoCodec: 'h264' | 'hevc' | 'vp8' | 'vp9';
  width: number;
  height: number;
  displayWidth: number;
  displayHeight: number;
  rotation: number;
  sampleAspectRatio: { numerator: number; denominator: number };
  frameRate: { numerator: number; denominator: number };
  duration: number;
  pixelFormat: string;
  colorSpace:
    | 'bt709'
    | 'bt470bg'
    | 'smpte170m'
    | 'bt2020nc'
    | 'bt2020c'
    | 'rgb'
    | null;
  colorTransfer:
    | 'bt709'
    | 'smpte170m'
    | 'iec61966-2-1'
    | 'linear'
    | 'smpte2084'
    | 'arib-std-b67'
    | null;
  colorPrimaries: 'bt709' | 'bt470bg' | 'smpte170m' | 'bt2020' | null;
  audio: {
    codec: 'aac' | 'pcm' | 'opus' | 'vorbis';
    channels: number;
    sampleRate: number;
  } | null;
}

export interface VideoMetadata {
  original: MediaMetadata;
  playback: MediaMetadata | null;
}
