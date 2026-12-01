import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DirectorAgent, deterministicFallbackEmbedding } from '@kore/ai-brain';
import { createServerApp } from '../src/app.js';
import { createStudioRuntime, type StudioRuntime } from '../src/runtime.js';

describe('@kore/server HTTP API & Range media streaming', () => {
  let tempDir = '';
  let runtime: StudioRuntime;

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), 'kore-server-test-'));
    runtime = createStudioRuntime({ dataDir: path.join(tempDir, '.kore') });

    const dummyVideo = path.join(tempDir, 'clip.mp4');
    await writeFile(dummyVideo, Buffer.from('0123456789ABCDEF'));

    const dummyKeyframe = path.join(tempDir, 'keyframe_0.jpg');
    await writeFile(dummyKeyframe, Buffer.from('JPEGDATA'));

    const now = '2026-11-30T00:00:00.000Z';
    const shotVec = deterministicFallbackEmbedding('Houston Heat JT Proflex dive bunker');
    runtime.store.upsertAssetWithShots(
      tempDir,
      {
        id: 'asset_range_1',
        filePath: dummyVideo,
        relativePath: 'Houston Heat/clip.mp4',
        folderTags: ['Houston Heat'],
        kind: 'video',
        fingerprint: '16:1',
        width: 1080,
        height: 1920,
        aspectRatio: 0.5625,
        durationSec: 5,
        fps: 30,
        videoCodec: 'h264',
        hasAudio: false,
        audioPeaksSec: [],
        createdAt: now,
        indexedAt: now,
      },
      [
        {
          id: 'asset_range_1_s0',
          assetId: 'asset_range_1',
          shotIndex: 0,
          startSec: 0,
          endSec: 5,
          durationSec: 5,
          keyframePath: dummyKeyframe,
          analysis: {
            caption: 'Houston Heat player diving into snake bunker wearing JT Proflex goggles',
            teamName: 'Houston Heat',
            subjects: ['player diving', 'snake bunker'],
            detectedGear: ['JT Proflex goggles', 'paintball marker'],
            shotFraming: 'medium',
            actionScore: 9,
            dominantColors: ['#FF3B30', '#09090B'],
            qualityFlags: ['sharp', 'vertical_native'],
          },
        },
      ],
      new Map([['asset_range_1_s0', shotVec]]),
      true
    );
  });

  afterEach(async () => {
    runtime.close();
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it('serves health, hot-swaps model roles, and serves RFC 7233 206 Partial Content for media files', async () => {
    const app = createServerApp(runtime);

    const healthRes = await app.request('/api/health');
    expect(healthRes.status).toBe(200);
    const healthBody = (await healthRes.json()) as { ok: boolean };
    expect(healthBody.ok).toBe(true);

    const swapRes = await app.request('/api/models/roles', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        director: { provider: 'lmstudio', modelId: 'qwen/qwen3.8-27b', temperature: 0.2 },
      }),
    });
    expect(swapRes.status).toBe(200);
    const swapped = (await swapRes.json()) as { roles: { director: { modelId: string } } };
    expect(swapped.roles.director.modelId).toBe('qwen/qwen3.8-27b');

    // Verify byte-range request for Remotion video seeking compatibility
    const rangeRes = await app.request('/api/assets/asset_range_1/file', {
      headers: { Range: 'bytes=4-9' },
    });
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers.get('Content-Range')).toBe('bytes 4-9/16');
    expect(await rangeRes.text()).toBe('456789');
  });

  it('handles full 200 downloads, open-ended & suffix byte ranges, 416 unsatisfiable ranges, and 404s', async () => {
    const app = createServerApp(runtime);

    const fullRes = await app.request('/api/assets/asset_range_1/file');
    expect(fullRes.status).toBe(200);
    expect(fullRes.headers.get('Accept-Ranges')).toBe('bytes');
    expect(fullRes.headers.get('Content-Length')).toBe('16');
    expect(fullRes.headers.get('Content-Type')).toBe('video/mp4');
    expect(await fullRes.text()).toBe('0123456789ABCDEF');

    const openRangeRes = await app.request('/api/assets/asset_range_1/file', {
      headers: { Range: 'bytes=10-' },
    });
    expect(openRangeRes.status).toBe(206);
    expect(openRangeRes.headers.get('Content-Range')).toBe('bytes 10-15/16');
    expect(await openRangeRes.text()).toBe('ABCDEF');

    const suffixRangeRes = await app.request('/api/assets/asset_range_1/file', {
      headers: { Range: 'bytes=-4' },
    });
    expect(suffixRangeRes.status).toBe(206);
    expect(suffixRangeRes.headers.get('Content-Range')).toBe('bytes 12-15/16');
    expect(await suffixRangeRes.text()).toBe('CDEF');

    const invalidRangeRes = await app.request('/api/assets/asset_range_1/file', {
      headers: { Range: 'bytes=32-64' },
    });
    expect(invalidRangeRes.status).toBe(416);
    expect(invalidRangeRes.headers.get('Content-Range')).toBe('bytes */16');

    const keyframeRes = await app.request('/api/shots/asset_range_1_s0/keyframe');
    expect(keyframeRes.status).toBe(200);
    expect(keyframeRes.headers.get('Content-Type')).toBe('image/jpeg');
    expect(await keyframeRes.text()).toBe('JPEGDATA');

    const missingAssetRes = await app.request('/api/assets/nonexistent/file');
    expect(missingAssetRes.status).toBe(404);

    const missingShotRes = await app.request('/api/shots/nonexistent/keyframe');
    expect(missingShotRes.status).toBe(404);
  });

  it('persists updated model roles across runtime restarts and exposes assets, search, patterns, and SSE plan streaming', async () => {
    const app = createServerApp(runtime);

    await app.request('/api/models/roles', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vision: { provider: 'openai', modelId: 'gpt-4.1-mini' },
      }),
    });

    // Re-open a fresh runtime pointing to the same dataDir to verify persistence
    const reopened = createStudioRuntime({ dataDir: runtime.dataDir });
    try {
      expect(reopened.registry.getRoles().vision).toEqual({
        provider: 'openai',
        modelId: 'gpt-4.1-mini',
      });
    } finally {
      reopened.close();
    }

    const assetsRes = await app.request(`/api/assets?scanRoot=${encodeURIComponent(tempDir)}`);
    expect(assetsRes.status).toBe(200);
    const assetsBody = (await assetsRes.json()) as { assets: Array<{ id: string }> };
    expect(assetsBody.assets.map((a) => a.id)).toEqual(['asset_range_1']);

    const searchRes = await app.request('/api/shots/search?q=Proflex&team=Houston');
    expect(searchRes.status).toBe(200);
    const searchBody = (await searchRes.json()) as { results: Array<{ shot: { id: string } }> };
    expect(searchBody.results.length).toBe(1);
    expect(searchBody.results[0]?.shot.id).toBe('asset_range_1_s0');

    const genPatternsRes = await app.request('/api/patterns/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scanRoot: tempDir }),
    });
    expect(genPatternsRes.status).toBe(200);
    const genPatternsBody = (await genPatternsRes.json()) as {
      suggestions: Array<{ id: string; mode: string }>;
    };
    expect(genPatternsBody.suggestions.length).toBeGreaterThan(0);

    const listPatternsRes = await app.request(
      `/api/patterns?scanRoot=${encodeURIComponent(tempDir)}`
    );
    expect(listPatternsRes.status).toBe(200);
    const listPatternsBody = (await listPatternsRes.json()) as {
      suggestions: Array<{ id: string }>;
    };
    expect(listPatternsBody.suggestions.length).toBe(genPatternsBody.suggestions.length);

    // Wire a deterministic DirectorAgent completion to verify SSE streaming + plan lookup
    runtime.directorAgent = new DirectorAgent({
      store: runtime.store,
      registry: runtime.registry,
      webSearch: runtime.webSearch,
      chatCompletionOverride: async () =>
        JSON.stringify({
          finalPlan: {
            id: 'plan_sse_test_1',
            title: 'Houston Heat Snake Dive Hype',
            mode: 'hype_reel',
            durationInFrames: 180,
            blocks: [
              {
                blockType: 'hero_intro',
                shotId: 'asset_range_1_s0',
                headline: 'HOUSTON HEAT',
                durationSec: 3,
              },
              {
                blockType: 'outro_cta',
                shotId: 'asset_range_1_s0',
                headline: 'WORLD CUP 2026',
                ctaText: 'FOLLOW KORE',
                durationSec: 3,
              },
            ],
            tracks: [],
          },
        }),
    });

    const sseRes = await app.request('/api/plans/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Build a Houston Heat hype reel',
        scanRoot: tempDir,
        mode: 'hype_reel',
        aspectRatio: '9:16',
        targetDurationSec: 6,
        stream: true,
      }),
    });
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get('Content-Type')).toContain('text/event-stream');
    const sseText = await sseRes.text();
    expect(sseText).toContain('event: step');
    expect(sseText).toContain('event: plan');
    expect(sseText).toContain('plan_sse_test_1');

    const getPlanRes = await app.request('/api/plans/plan_sse_test_1');
    expect(getPlanRes.status).toBe(200);
    const getPlanBody = (await getPlanRes.json()) as { plan: { id: string } };
    expect(getPlanBody.plan.id).toBe('plan_sse_test_1');

    const missingPlanRes = await app.request('/api/plans/does_not_exist');
    expect(missingPlanRes.status).toBe(404);
  });

  it('covers /api/models, /api/search/web, /api/scan SSE, and 400 validation errors', async () => {
    runtime.webSearch = {
      search: async (query: string) => ({
        results: [
          {
            title: `NXL Results for ${query}`,
            url: 'https://example.com/nxl-results',
            snippet: 'Houston Heat won Pro Division.',
            sourceProvider: 'duckduckgo' as const,
          },
        ],
      }),
      fetchPage: async (url: string) => ({ url, title: 'NXL', text: 'Results' }),
    } as unknown as StudioRuntime['webSearch'];

    const app = createServerApp(runtime);

    const modelsRes = await app.request('/api/models');
    expect(modelsRes.status).toBe(200);
    const modelsBody = (await modelsRes.json()) as {
      roles: { director: { modelId: string } };
      models: unknown[];
    };
    expect(Array.isArray(modelsBody.models)).toBe(true);
    expect(modelsBody.roles.director.modelId).toBeTruthy();

    const badRoleRes = await app.request('/api/models/roles', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        director: { provider: 'invalid_provider', modelId: 'foo' },
      }),
    });
    expect(badRoleRes.status).toBe(400);

    const emptySearchRes = await app.request('/api/search/web', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '   ' }),
    });
    expect(emptySearchRes.status).toBe(400);

    const webRes = await app.request('/api/search/web', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Houston Heat World Cup 2026', maxResults: 3 }),
    });
    expect(webRes.status).toBe(200);
    const webBody = (await webRes.json()) as { results: Array<{ title: string }> };
    expect(webBody.results[0]?.title).toContain('Houston Heat');

    const scanMissingPathRes = await app.request('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(scanMissingPathRes.status).toBe(400);

    // Since asset_range_1 (clip.mp4) was already upserted, inspect SSE scan progress + done events
    const scanSseRes = await app.request('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        folderPath: tempDir,
        skipVision: true,
        stream: true,
      }),
    });
    expect(scanSseRes.status).toBe(200);
    expect(scanSseRes.headers.get('Content-Type')).toContain('text/event-stream');
    const scanSseText = await scanSseRes.text();
    expect(scanSseText).toContain('event: progress');
    expect(scanSseText).toContain('event: done');
  });
});
