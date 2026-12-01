import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { assertNever, type MediaKind } from '@kore/contracts';

const execFileAsync = promisify(execFile);

export interface ParsedProbeMetadata {
  kind: MediaKind;
  width: number;
  height: number;
  durationSec: number;
  fps: number | null;
  videoCodec: string | null;
  hasAudio: boolean;
}

interface RawFfprobeStream {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  tags?: { rotate?: string };
  side_data_list?: Array<{ rotation?: number }>;
}

interface RawFfprobePayload {
  streams?: RawFfprobeStream[];
  format?: { duration?: string };
}

function parseFrameRate(raw?: string): number | null {
  if (!raw || raw === '0/0') {
    return null;
  }
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      const fps = num / den;
      return fps > 0 && fps <= 240 ? Number(fps.toFixed(3)) : null;
    }
  }
  const direct = Number(raw);
  return Number.isFinite(direct) && direct > 0 ? direct : null;
}

function isRotatedPortrait(stream: RawFfprobeStream): boolean {
  const tagRot = stream.tags?.rotate ? Math.abs(Number(stream.tags.rotate)) : 0;
  const sideRot =
    stream.side_data_list?.reduce((acc, item) => {
      return item.rotation !== undefined ? Math.abs(Number(item.rotation)) : acc;
    }, 0) ?? 0;
  const rot = tagRot || sideRot;
  return rot === 90 || rot === 270;
}

export function parseFfprobeOutput(rawJson: string, kind: MediaKind): ParsedProbeMetadata {
  const data = JSON.parse(rawJson) as RawFfprobePayload;
  const streams = data.streams ?? [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const hasAudio = streams.some((s) => s.codec_type === 'audio');

  if (!videoStream || !videoStream.width || !videoStream.height) {
    throw new Error('ffprobe output did not contain a valid video/image stream with dimensions');
  }

  const swap = isRotatedPortrait(videoStream);
  const width = swap ? videoStream.height : videoStream.width;
  const height = swap ? videoStream.width : videoStream.height;
  const rawDuration = data.format?.duration ? Number(data.format.duration) : 0;

  switch (kind) {
    case 'image':
      return {
        kind,
        width,
        height,
        durationSec: 0,
        fps: null,
        videoCodec: null,
        hasAudio: false,
      };
    case 'video':
      return {
        kind,
        width,
        height,
        durationSec: Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0,
        fps: parseFrameRate(videoStream.r_frame_rate),
        videoCodec: videoStream.codec_name ?? null,
        hasAudio,
      };
    default:
      return assertNever(kind);
  }
}

export async function ensureMediaBinaries(): Promise<{ ffmpegPath: string; ffprobePath: string }> {
  try {
    await Promise.all([
      execFileAsync('ffmpeg', ['-version']),
      execFileAsync('ffprobe', ['-version']),
    ]);
    return { ffmpegPath: 'ffmpeg', ffprobePath: 'ffprobe' };
  } catch {
    throw new Error(
      'Required media tools ffmpeg and ffprobe were not found on PATH. Install via `brew install ffmpeg`.',
    );
  }
}

export async function probeMediaFile(
  filePath: string,
  kind: MediaKind,
): Promise<ParsedProbeMetadata> {
  const { stdout } = await execFileAsync(
    'ffprobe',
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', filePath],
    { maxBuffer: 10 * 1024 * 1024 },
  );
  return parseFfprobeOutput(stdout, kind);
}
