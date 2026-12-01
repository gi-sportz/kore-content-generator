import { execFile } from 'node:child_process';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import {
  ensureMediaBinaries,
  parseFfprobeOutput,
  probeMediaFile,
} from '../src/ffprobe-parser.js';
import {
  buildShotWindows,
  extractImagePreview,
  extractVideoShotsAndPeaks,
  parseAstatsRmsPeaks,
  parseSceneShowinfoStderr,
} from '../src/scene-audio-parser.js';

const execFileAsync = promisify(execFile);

describe('ffprobe & ffmpeg parsers', () => {
  it('parses HEVC video stream and swaps dimensions when displaymatrix rotation is 90/-90', () => {
    const sample = JSON.stringify({
      streams: [
        { codec_type: 'audio', codec_name: 'aac' },
        {
          codec_type: 'video',
          codec_name: 'hevc',
          width: 1920,
          height: 1080,
          r_frame_rate: '24000/1001',
          side_data_list: [{ rotation: -90 }],
        },
      ],
      format: { duration: '49.841458' },
    });

    const parsed = parseFfprobeOutput(sample, 'video');
    expect(parsed.width).toBe(1080);
    expect(parsed.height).toBe(1920);
    expect(parsed.fps).toBeCloseTo(23.976, 2);
    expect(parsed.hasAudio).toBe(true);
    expect(parsed.videoCodec).toBe('hevc');
    expect(parsed.durationSec).toBeCloseTo(49.841, 2);
  });

  it('parses showinfo pts_time scene cuts and merges micro-cuts shorter than 0.8s', () => {
    const stderr = `
      [Parsed_showinfo_1 @ 0x1] n:   0 pts:  72000 pts_time:3.003   pos: 123
      [Parsed_showinfo_1 @ 0x1] n:   1 pts:  81000 pts_time:3.450   pos: 456
      [Parsed_showinfo_1 @ 0x1] n:   2 pts: 192000 pts_time:8.200   pos: 789
    `;
    const cuts = parseSceneShowinfoStderr(stderr);
    expect(cuts).toEqual([3.003, 3.45, 8.2]);

    const shots = buildShotWindows(cuts, 12.0, []);
    expect(shots).toHaveLength(3);
    expect(shots[0]).toMatchObject({ shotIndex: 0, startSec: 0, endSec: 3.003 });
    expect(shots[1]).toMatchObject({ shotIndex: 1, startSec: 3.003, endSec: 8.2 });
    expect(shots[2]).toMatchObject({ shotIndex: 2, startSec: 8.2, endSec: 12.0 });
  });

  it('falls back to ~4.5s windows snapped to audio peaks when a single-take clip has zero cuts', () => {
    const shots = buildShotWindows([], 14.0, [4.3, 9.2]);
    expect(shots).toHaveLength(3);
    expect(shots[0]?.endSec).toBeCloseTo(4.3, 2);
    expect(shots[1]?.endSec).toBeCloseTo(9.2, 2);
    expect(shots[2]?.endSec).toBeCloseTo(14.0, 2);
  });

  it('extracts local RMS energy maxima from ffmpeg astats output', () => {
    const stderr = `
      pts_time:0.500
      lavfi.astats.Overall.RMS_level=-24.5
      pts_time:1.000
      lavfi.astats.Overall.RMS_level=-8.2
      pts_time:1.200
      lavfi.astats.Overall.RMS_level=-19.0
      pts_time:2.100
      lavfi.astats.Overall.RMS_level=-6.4
      pts_time:2.600
      lavfi.astats.Overall.RMS_level=-22.1
    `;
    const peaks = parseAstatsRmsPeaks(stderr, 0.4);
    expect(peaks).toEqual([1.0, 2.1]);
  });

  it('handles image metadata, tag rotation, invalid probe streams, and real ffmpeg/ffprobe extraction', async () => {
    const imageSample = JSON.stringify({
      streams: [
        {
          codec_type: 'video',
          codec_name: 'mjpeg',
          width: 4032,
          height: 3024,
          r_frame_rate: '0/0',
          tags: { rotate: '270' },
        },
        { codec_type: 'audio', codec_name: 'aac' },
      ],
      format: { duration: '0.04' },
    });

    const parsedImg = parseFfprobeOutput(imageSample, 'image');
    expect(parsedImg).toEqual({
      kind: 'image',
      width: 3024,
      height: 4032,
      durationSec: 0,
      fps: null,
      videoCodec: null,
      hasAudio: false,
    });

    expect(() => parseFfprobeOutput(JSON.stringify({ streams: [] }), 'video')).toThrow(
      'ffprobe output did not contain a valid video/image stream with dimensions',
    );

    expect(buildShotWindows([], 0, [])).toEqual([
      { shotIndex: 0, startSec: 0, endSec: 0, durationSec: 0 },
    ]);
    expect(parseAstatsRmsPeaks('no audio metrics here')).toEqual([]);

    const binaries = await ensureMediaBinaries();
    expect(binaries).toEqual({ ffmpegPath: 'ffmpeg', ffprobePath: 'ffprobe' });

    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'kore-parser-test-'));
    try {
      const sampleVideo = path.join(tmpDir, 'sample.mp4');
      const sampleImage = path.join(tmpDir, 'sample.jpg');
      const keyframeDir = path.join(tmpDir, 'keyframes');

      await execFileAsync('ffmpeg', [
        '-y',
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=red:s=320x240:d=1.2:r=24',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=1.2',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        sampleVideo,
      ]);

      await execFileAsync('ffmpeg', [
        '-y',
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=blue:s=640x480:d=0.1',
        '-frames:v',
        '1',
        sampleImage,
      ]);

      const probedVideo = await probeMediaFile(sampleVideo, 'video');
      expect(probedVideo.width).toBe(320);
      expect(probedVideo.height).toBe(240);
      expect(probedVideo.hasAudio).toBe(true);
      expect(probedVideo.durationSec).toBeGreaterThan(1.0);

      const probedImg = await probeMediaFile(sampleImage, 'image');
      expect(probedImg.width).toBe(640);
      expect(probedImg.height).toBe(480);
      expect(probedImg.durationSec).toBe(0);
      expect(probedImg.hasAudio).toBe(false);

      const previewPath = await extractImagePreview(sampleImage, 'img_s0', keyframeDir);
      const previewStat = await stat(previewPath);
      expect(previewStat.size).toBeGreaterThan(0);

      const extracted = await extractVideoShotsAndPeaks(
        sampleVideo,
        'vid1',
        probedVideo.durationSec,
        true,
        keyframeDir,
      );
      expect(extracted.shots.length).toBeGreaterThanOrEqual(1);
      const kfStat = await stat(extracted.shots[0]!.keyframePath);
      expect(kfStat.size).toBeGreaterThan(0);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
