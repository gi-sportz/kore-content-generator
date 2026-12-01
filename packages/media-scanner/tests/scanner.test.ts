import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContentSuggestion, ScanProgressEvent, TimelinePlan } from '@kore/contracts';
import {
  MediaScanner,
  MediaSqliteStore,
  type EmbeddingGenerator,
  type VisionAnalyzer,
} from '../src/index.js';

const execFileAsync = promisify(execFile);

describe('MediaSqliteStore & MediaScanner', () => {
  let tempRoot = '';
  let mediaRoot = '';
  let dataDir = '';

  beforeEach(async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'kore-scanner-test-'));
    mediaRoot = path.join(tempRoot, 'Kore World Cup Sample');
    dataDir = path.join(tempRoot, '.kore');
    await mkdir(path.join(mediaRoot, 'Houston Heat'), { recursive: true });

    // Generate a real 1-second 360x640 test image via ffmpeg
    await execFileAsync('ffmpeg', [
      '-y',
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=c=red:s=360x640:d=0.1',
      '-frames:v',
      '1',
      path.join(mediaRoot, 'Houston Heat', 'sample.jpg'),
    ]);
  });

  afterEach(async () => {
    if (tempRoot) {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  it('indexes media, supports hybrid FTS5 + cosine search, and skips unchanged files on rescan', async () => {
    const store = new MediaSqliteStore(path.join(dataDir, 'index.sqlite'));

    const analyzeMock = vi.fn(async () => ({
      caption: 'Houston Heat snake player wearing JT Proflex goggles diving into bunker',
      teamName: 'Houston Heat',
      subjects: ['snake player'],
      detectedGear: ['JT Proflex goggles', 'paintball marker'],
      shotFraming: 'closeup' as const,
      actionScore: 9,
      dominantColors: ['#FF0000'],
      qualityFlags: ['sharp' as const, 'vertical_native' as const],
    }));

    const vision: VisionAnalyzer = { analyzeShot: analyzeMock };
    const embeddings: EmbeddingGenerator = {
      embed: async (text) =>
        text.toLowerCase().includes('proflex')
          ? new Float32Array([1, 0, 0, 0])
          : new Float32Array([0, 1, 0, 0]),
    };

    const scanner = new MediaScanner({ store, dataDir });
    const firstRun = await scanner.scanDirectory(mediaRoot, { vision, embeddings });

    expect(firstRun.indexedAssets).toBe(1);
    expect(firstRun.skippedCachedAssets).toBe(0);
    expect(analyzeMock).toHaveBeenCalledTimes(1);

    const results = store.searchShots({
      queryText: 'Proflex',
      queryEmbedding: new Float32Array([1, 0, 0, 0]),
      minActionScore: 8,
    });
    expect(results).toHaveLength(1);
    expect(results[0]?.shot.analysis?.detectedGear).toContain('JT Proflex goggles');

    // Second scan on identical file should skip vision & ffprobe via fingerprint cache
    const secondRun = await scanner.scanDirectory(mediaRoot, { vision, embeddings });
    expect(secondRun.indexedAssets).toBe(0);
    expect(secondRun.skippedCachedAssets).toBe(1);
    expect(analyzeMock).toHaveBeenCalledTimes(1);

    store.close();
  });

  it('scans video files, upgrades un-analyzed assets when vision is added, and records warnings without crashing', async () => {
    const store = new MediaSqliteStore(path.join(dataDir, 'index.sqlite'));
    const scanner = new MediaScanner({ store, dataDir });

    await mkdir(path.join(mediaRoot, 'SD Dynasty'), { recursive: true });
    const videoPath = path.join(mediaRoot, 'SD Dynasty', 'breakout.mp4');
    await execFileAsync('ffmpeg', [
      '-y',
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=c=blue:s=360x640:d=1.2:r=24',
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
      videoPath,
    ]);

    // Hidden files should be ignored; corrupt media should produce a warning without aborting
    await writeFile(path.join(mediaRoot, '.hidden.jpg'), 'ignored');
    await writeFile(path.join(mediaRoot, 'corrupt.mp4'), 'not-a-valid-mp4');

    const progressEvents: ScanProgressEvent[] = [];
    const metadataOnlyRun = await scanner.scanDirectory(mediaRoot, {
      embeddings: { embed: async () => new Float32Array([0, 1, 0, 0]) },
      onProgress: (ev) => progressEvents.push(ev),
    });

    expect(metadataOnlyRun.totalDiscovered).toBe(3);
    expect(metadataOnlyRun.indexedAssets).toBe(2);
    expect(metadataOnlyRun.warnings).toHaveLength(1);
    expect(metadataOnlyRun.warnings[0]?.filePath).toContain('corrupt.mp4');
    expect(progressEvents.some((e) => e.stage === 'discovered')).toBe(true);
    expect(progressEvents.some((e) => e.stage === 'embedding')).toBe(true);
    expect(progressEvents.some((e) => e.stage === 'warning')).toBe(true);
    expect(progressEvents.some((e) => e.stage === 'completed')).toBe(true);

    // Running later WITH vision should re-index assets that previously had analysis_complete = 0
    await rm(path.join(mediaRoot, 'corrupt.mp4'));
    const visionRun = await scanner.scanDirectory(mediaRoot, {
      vision: {
        analyzeShot: async ({ folderTags }) => ({
          caption: `${folderTags.join(' ')} action clip`,
          teamName: folderTags[0] ?? null,
          subjects: ['player'],
          detectedGear: ['Empire Axe'],
          shotFraming: 'wide',
          actionScore: 8,
          dominantColors: ['#0000FF'],
          qualityFlags: ['sharp'],
        }),
      },
    });
    expect(visionRun.indexedAssets).toBe(2);
    expect(visionRun.skippedCachedAssets).toBe(0);

    // Filter queries on store
    const videoOnly = store.searchShots({ kind: 'video', teamName: 'Dynasty', gear: 'Empire' });
    expect(videoOnly).toHaveLength(1);
    expect(videoOnly[0]?.asset.kind).toBe('video');

    const textOnlyMiss = store.searchShots({ queryText: 'nonexistenttokenxyz' });
    expect(textOnlyMiss).toHaveLength(0);

    store.close();
  });

  it('persists and retrieves assets, shots, pattern suggestions, and timeline plans', () => {
    const store = new MediaSqliteStore(path.join(dataDir, 'index.sqlite'));
    const now = '2026-12-01T00:00:00.000Z';

    store.upsertAssetWithShots(
      mediaRoot,
      {
        id: 'asset_1',
        filePath: path.join(mediaRoot, 'Houston Heat', 'sample.jpg'),
        relativePath: 'Houston Heat/sample.jpg',
        folderTags: ['Houston Heat'],
        kind: 'image',
        fingerprint: '123:456',
        width: 360,
        height: 640,
        aspectRatio: 0.5625,
        durationSec: 0,
        fps: null,
        videoCodec: null,
        hasAudio: false,
        audioPeaksSec: [],
        createdAt: now,
        indexedAt: now,
      },
      [
        {
          id: 'asset_1_s0',
          assetId: 'asset_1',
          shotIndex: 0,
          startSec: 0,
          endSec: 0,
          durationSec: 0,
          keyframePath: path.join(dataDir, 'cache', 'keyframes', 'asset_1_s0.jpg'),
          analysis: null,
        },
      ],
      new Map([['asset_1_s0', new Float32Array([0.6, 0.8])]]),
      false,
    );

    expect(store.listAssets(mediaRoot)).toHaveLength(1);
    expect(store.listAssets()).toHaveLength(1);
    expect(store.getAssetById('asset_1')?.relativePath).toBe('Houston Heat/sample.jpg');
    expect(store.getAssetById('missing')).toBeNull();
    expect(store.getShotById('asset_1_s0')?.asset.id).toBe('asset_1');
    expect(store.getShotById('missing')).toBeNull();
    expect(store.listShotsForAsset('asset_1')).toHaveLength(1);

    const suggestion: ContentSuggestion = {
      id: 'sug_1',
      mode: 'hype_reel',
      title: 'Houston Heat Hype Reel',
      rationale: 'High action vertical shots',
      recommendedAspectRatio: '9:16',
      targetDurationSec: 15,
      candidateShotIds: ['asset_1_s0'],
      suggestedWebQueries: ['Houston Heat World Cup'],
    };
    store.saveSuggestions(mediaRoot, [suggestion]);
    expect(store.listSuggestions(mediaRoot)).toEqual([suggestion]);
    expect(store.listSuggestions()).toEqual([suggestion]);

    const plan: TimelinePlan = {
      id: 'plan_1',
      title: 'Heat Vertical Cut',
      createdAt: now,
      mode: 'hype_reel',
      fps: 30,
      width: 1080,
      height: 1920,
      durationInFrames: 90,
      theme: {
        primaryColor: '#FF3B30',
        accentColor: '#FFD60A',
        backgroundColor: '#09090B',
        headingFont: 'Inter',
        bodyFont: 'Inter',
      },
      directorNotes: 'Fast cut',
      citations: [],
      blocks: [],
      tracks: [
        {
          id: 'track_v1',
          trackType: 'video_or_photo',
          items: [
            {
              id: 'item_1',
              startFrame: 0,
              durationInFrames: 90,
              enterTransition: 'cut',
              exitTransition: 'none',
              keyframes: [],
              payload: {
                kind: 'photo_motion',
                assetId: 'asset_1',
                shotId: 'asset_1_s0',
                motionPreset: 'ken_burns_in',
                fit: 'cover',
                frameStyle: 'full',
              },
            },
          ],
        },
      ],
    };
    store.savePlan(plan);
    expect(store.getPlan('plan_1')?.title).toBe('Heat Vertical Cut');
    store.savePlan({ ...plan, title: 'Updated Heat Vertical Cut' });
    expect(store.getPlan('plan_1')?.title).toBe('Updated Heat Vertical Cut');
    expect(store.getPlan('missing')).toBeNull();

    store.close();
  });

  it('batches all vision calls before embeddings on multi-shot assets, prunes deleted/renamed files on rescan, and sanitizes invalid concurrency', async () => {
    const store = new MediaSqliteStore(path.join(dataDir, 'index.sqlite'));
    const scanner = new MediaScanner({ store, dataDir });

    // Create a 2-shot video with a hard black -> white scene change (scene=1.0 > 0.28) so multiple shots are extracted
    const multiShotVideo = path.join(mediaRoot, 'Houston Heat', 'two_scene.mp4');
    await execFileAsync('ffmpeg', [
      '-y',
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=c=black:s=160x160:d=1.2:r=24',
      '-f',
      'lavfi',
      '-i',
      'color=c=white:s=160x160:d=1.2:r=24',
      '-filter_complex',
      '[0:v][1:v]concat=n=2:v=1:a=0[outv]',
      '-map',
      '[outv]',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      multiShotVideo,
    ]);

    // Remove sample.jpg first so only two_scene.mp4 is scanned in the ordering check
    const sampleImg = path.join(mediaRoot, 'Houston Heat', 'sample.jpg');
    await rm(sampleImg);

    const callOrder: string[] = [];
    const firstSummary = await scanner.scanDirectory(mediaRoot, {
      concurrency: Number.NaN, // Verify NaN concurrency sanitizes cleanly to 1 instead of skipping work
      vision: {
        analyzeShot: async ({ keyframePath }) => {
          callOrder.push(`vision:${path.basename(keyframePath)}`);
          return {
            caption: 'Two-scene paintball clip',
            teamName: 'Houston Heat',
            subjects: ['breakout'],
            detectedGear: ['JT Proflex'],
            shotFraming: 'wide',
            actionScore: 8,
            dominantColors: ['#FF0000'],
            qualityFlags: ['sharp'],
          };
        },
      },
      embeddings: {
        embed: async () => {
          callOrder.push('embed');
          return new Float32Array([1, 0, 0, 0]);
        },
      },
    });

    expect(firstSummary.indexedAssets).toBe(1);
    expect(firstSummary.totalShotsIndexed).toBeGreaterThanOrEqual(2);

    // Every vision call for the asset must precede every embed call for that asset
    const firstEmbedIdx = callOrder.indexOf('embed');
    const lastVisionIdx = callOrder.reduce(
      (acc, entry, idx) => (entry.startsWith('vision:') ? idx : acc),
      -1
    );
    expect(firstEmbedIdx).toBeGreaterThan(0);
    expect(lastVisionIdx).toBeLessThan(firstEmbedIdx);

    // Insert an asset under a DIFFERENT scanRoot to verify pruning is scoped to resolvedRoot
    const otherRoot = path.join(tempRoot, 'Other Event');
    store.upsertAssetWithShots(
      otherRoot,
      {
        id: 'other_root_asset',
        filePath: path.join(otherRoot, 'keep.jpg'),
        relativePath: 'keep.jpg',
        folderTags: [],
        kind: 'image',
        fingerprint: '1:1',
        width: 360,
        height: 640,
        aspectRatio: 0.5625,
        durationSec: 0,
        fps: null,
        videoCodec: null,
        hasAudio: false,
        audioPeaksSec: [],
        createdAt: '2026-12-01T00:00:00.000Z',
        indexedAt: '2026-12-01T00:00:00.000Z',
      },
      [
        {
          id: 'other_root_asset_s0',
          assetId: 'other_root_asset',
          shotIndex: 0,
          startSec: 0,
          endSec: 0,
          durationSec: 0,
          keyframePath: '/tmp/keep.jpg',
          analysis: null,
        },
      ],
      new Map(),
      false
    );

    // Delete two_scene.mp4 from mediaRoot and rescan with out-of-range concurrency (999 -> clamped to 16)
    await rm(multiShotVideo);
    const prunedSummary = await scanner.scanDirectory(mediaRoot, { concurrency: 999 });
    expect(prunedSummary.totalDiscovered).toBe(0);
    expect(store.listAssets(mediaRoot)).toHaveLength(0);
    expect(store.searchShots({ scanRoot: mediaRoot, queryText: 'paintball' })).toHaveLength(0);
    expect(store.listAssets(otherRoot)).toHaveLength(1);

    store.close();
  });
});
