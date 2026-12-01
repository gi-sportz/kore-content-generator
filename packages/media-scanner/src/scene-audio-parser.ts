import { execFile } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface ShotWindow {
  shotIndex: number;
  startSec: number;
  endSec: number;
  durationSec: number;
}

const MIN_SHOT_DURATION_SEC = 0.8;
const SINGLE_TAKE_SEGMENT_SEC = 4.5;

export function parseSceneShowinfoStderr(stderr: string): number[] {
  const matches = stderr.matchAll(/pts_time:\s*([0-9]+(?:\.[0-9]+)?)/g);
  const timestamps: number[] = [];
  for (const match of matches) {
    const value = Number(match[1]);
    if (Number.isFinite(value) && value > 0) {
      timestamps.push(value);
    }
  }
  return timestamps.sort((a, b) => a - b);
}

export function parseAstatsRmsPeaks(stderr: string, minGapSec = 0.4): number[] {
  const samples: Array<{ timeSec: number; rmsDb: number }> = [];
  let pendingTime: number | null = null;

  for (const line of stderr.split(/\r?\n/)) {
    const timeMatch = line.match(/pts_time:\s*([0-9]+(?:\.[0-9]+)?)/);
    if (timeMatch) {
      pendingTime = Number(timeMatch[1]);
      continue;
    }
    const rmsMatch = line.match(/RMS_level=\s*(-?[0-9]+(?:\.[0-9]+)?)/);
    if (rmsMatch && pendingTime !== null) {
      const rmsDb = Number(rmsMatch[1]);
      if (Number.isFinite(rmsDb) && rmsDb > -70) {
        samples.push({ timeSec: pendingTime, rmsDb });
      }
      pendingTime = null;
    }
  }

  if (samples.length === 0) {
    return [];
  }

  const avgDb = samples.reduce((sum, s) => sum + s.rmsDb, 0) / samples.length;
  const thresholdDb = avgDb + 3.5;

  const peaks: number[] = [];
  for (let i = 0; i < samples.length; i += 1) {
    const curr = samples[i]!;
    const prevDb = i > 0 ? samples[i - 1]!.rmsDb : -Infinity;
    const nextDb = i < samples.length - 1 ? samples[i + 1]!.rmsDb : -Infinity;

    if (curr.rmsDb >= thresholdDb && curr.rmsDb >= prevDb && curr.rmsDb >= nextDb) {
      const lastPeak = peaks[peaks.length - 1];
      if (lastPeak === undefined || curr.timeSec - lastPeak >= minGapSec) {
        peaks.push(Number(curr.timeSec.toFixed(3)));
      }
    }
  }

  return peaks.slice(0, 60);
}

export function buildShotWindows(
  cutTimesSec: number[],
  durationSec: number,
  audioPeaksSec: number[],
): ShotWindow[] {
  if (durationSec <= 0) {
    return [{ shotIndex: 0, startSec: 0, endSec: 0, durationSec: 0 }];
  }

  const filteredCuts: number[] = [];
  let prevBoundary = 0;
  for (const cut of cutTimesSec) {
    if (cut - prevBoundary >= MIN_SHOT_DURATION_SEC && durationSec - cut >= MIN_SHOT_DURATION_SEC) {
      filteredCuts.push(cut);
      prevBoundary = cut;
    }
  }

  // Fallback for single-take clips (> 6s) with zero detected scene cuts
  if (filteredCuts.length === 0 && durationSec > 6.0) {
    let cursor = SINGLE_TAKE_SEGMENT_SEC;
    while (cursor < durationSec - 1.5) {
      const snappedPeak = audioPeaksSec.find((peak) => Math.abs(peak - cursor) <= 0.5);
      const boundary = snappedPeak ?? cursor;
      filteredCuts.push(Number(boundary.toFixed(3)));
      cursor = boundary + SINGLE_TAKE_SEGMENT_SEC;
    }
  }

  const boundaries = [0, ...filteredCuts, durationSec];
  const windows: ShotWindow[] = [];
  for (let i = 0; i < boundaries.length - 1; i += 1) {
    const startSec = Number(boundaries[i]!.toFixed(3));
    const endSec = Number(boundaries[i + 1]!.toFixed(3));
    const len = Number((endSec - startSec).toFixed(3));
    if (len > 0) {
      windows.push({
        shotIndex: windows.length,
        startSec,
        endSec,
        durationSec: len,
      });
    }
  }

  return windows.length > 0
    ? windows
    : [{ shotIndex: 0, startSec: 0, endSec: durationSec, durationSec }];
}

export async function extractImagePreview(
  filePath: string,
  shotId: string,
  keyframeDir: string,
): Promise<string> {
  await mkdir(keyframeDir, { recursive: true });
  const outPath = path.join(keyframeDir, `${shotId}.jpg`);
  await execFileAsync('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-i',
    filePath,
    '-vf',
    "scale='min(768,iw)':'min(768,ih)':force_original_aspect_ratio=decrease",
    '-frames:v',
    '1',
    '-q:v',
    '4',
    outPath,
  ]);
  return outPath;
}

export async function extractVideoShotsAndPeaks(
  filePath: string,
  assetId: string,
  durationSec: number,
  hasAudio: boolean,
  keyframeDir: string,
): Promise<{
  shots: Array<ShotWindow & { keyframePath: string }>;
  audioPeaksSec: number[];
}> {
  await mkdir(keyframeDir, { recursive: true });

  const sceneRes = await execFileAsync(
    'ffmpeg',
    [
      '-nostats',
      '-i',
      filePath,
      '-vf',
      "select='gt(scene,0.28)',showinfo",
      '-an',
      '-f',
      'null',
      '-',
    ],
    { maxBuffer: 20 * 1024 * 1024 },
  );
  const rawCuts = parseSceneShowinfoStderr(sceneRes.stderr);

  let audioPeaksSec: number[] = [];
  if (hasAudio) {
    const audioRes = await execFileAsync(
      'ffmpeg',
      [
        '-nostats',
        '-i',
        filePath,
        '-vn',
        '-af',
        'asetnsamples=n=4410,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level',
        '-f',
        'null',
        '-',
      ],
      { maxBuffer: 20 * 1024 * 1024 },
    );
    audioPeaksSec = parseAstatsRmsPeaks(audioRes.stderr);
  }

  const windows = buildShotWindows(rawCuts, durationSec, audioPeaksSec);
  const shots: Array<ShotWindow & { keyframePath: string }> = [];

  for (const win of windows) {
    const midpointSec = Number(((win.startSec + win.endSec) / 2).toFixed(3));
    const shotId = `${assetId}_s${win.shotIndex}`;
    const outPath = path.join(keyframeDir, `${shotId}.jpg`);
    await execFileAsync('ffmpeg', [
      '-y',
      '-v',
      'error',
      '-ss',
      String(midpointSec),
      '-i',
      filePath,
      '-vf',
      "scale='min(768,iw)':'min(768,ih)':force_original_aspect_ratio=decrease",
      '-frames:v',
      '1',
      '-q:v',
      '4',
      outPath,
    ]);
    shots.push({ ...win, keyframePath: outPath });
  }

  return { shots, audioPeaksSec };
}
