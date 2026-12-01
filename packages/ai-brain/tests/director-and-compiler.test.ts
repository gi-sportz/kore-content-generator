import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaSqliteStore } from '@kore/media-scanner';
import {
  compileBlocksToTracks,
  DirectorAgent,
  ModelRegistry,
  PatternEngine,
  validateAndNormalizeTimelinePlan,
  WebSearchService,
} from '../src/index.js';

describe('PatternEngine, PlanCompiler & DirectorAgent', () => {
  let tempDir = '';
  let store: MediaSqliteStore;

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), 'kore-brain-test-'));
    store = new MediaSqliteStore(path.join(tempDir, 'index.sqlite'));

    const now = '2026-11-30T00:00:00.000Z';
    store.upsertAssetWithShots(
      '/media/wc26',
      {
        id: 'asset_heat_vid',
        filePath: '/media/wc26/Houston Heat/heat.mp4',
        relativePath: 'Houston Heat/heat.mp4',
        folderTags: ['Houston Heat'],
        kind: 'video',
        fingerprint: '100:1',
        width: 1080,
        height: 1920,
        aspectRatio: 0.5625,
        durationSec: 20,
        fps: 30,
        videoCodec: 'hevc',
        hasAudio: true,
        audioPeaksSec: [2.0, 6.5, 12.0],
        createdAt: now,
        indexedAt: now,
      },
      [
        {
          id: 'asset_heat_vid_s0',
          assetId: 'asset_heat_vid',
          shotIndex: 0,
          startSec: 0,
          endSec: 8,
          durationSec: 8,
          keyframePath: '/tmp/kf0.jpg',
          analysis: {
            caption: 'Houston Heat breakout sprint with JT Proflex goggles',
            teamName: 'Houston Heat',
            subjects: ['breakout sprint'],
            detectedGear: ['JT Proflex goggles', 'paintball marker'],
            shotFraming: 'wide',
            actionScore: 9,
            dominantColors: ['#FF0000'],
            qualityFlags: ['sharp', 'vertical_native'],
          },
        },
      ],
      new Map(),
      true
    );

    store.upsertAssetWithShots(
      '/media/wc26',
      {
        id: 'asset_dynasty_img',
        filePath: '/media/wc26/SD Dynasty/dynasty.jpg',
        relativePath: 'SD Dynasty/dynasty.jpg',
        folderTags: ['SD Dynasty'],
        kind: 'image',
        fingerprint: '200:1',
        width: 1600,
        height: 2400,
        aspectRatio: 0.6667,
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
          id: 'asset_dynasty_img_s0',
          assetId: 'asset_dynasty_img',
          shotIndex: 0,
          startSec: 0,
          endSec: 0,
          durationSec: 0,
          keyframePath: '/tmp/kf1.jpg',
          analysis: {
            caption: 'SD Dynasty player portrait wearing JT Proflex goggles',
            teamName: 'SD Dynasty',
            subjects: ['player portrait'],
            detectedGear: ['JT Proflex goggles'],
            shotFraming: 'closeup',
            actionScore: 8,
            dominantColors: ['#0055FF'],
            qualityFlags: ['sharp', 'vertical_native'],
          },
        },
      ],
      new Map(),
      true
    );
  });

  afterEach(async () => {
    store.close();
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it('detects Engine A (hype_reel), Engine B (gear_showcase), and Engine C (event_recap) suggestions', async () => {
    const engine = new PatternEngine({ store });
    const suggestions = await engine.generateSuggestions('/media/wc26');

    const modes = suggestions.map((s) => s.mode);
    expect(modes).toContain('hype_reel');
    expect(modes).toContain('gear_showcase');
    expect(modes).toContain('event_recap');

    const gearCard = suggestions.find((s) => s.mode === 'gear_showcase');
    expect(gearCard?.title.toLowerCase()).toContain('jt proflex goggles');
  });

  it('compiles semantic blocks to frame-accurate tracks and rejects invalid asset IDs', () => {
    const compiled = compileBlocksToTracks(
      [
        {
          blockType: 'hero_intro',
          shotId: 'asset_heat_vid_s0',
          headline: 'WORLD CUP 2026',
          subtitle: 'KISSIMMEE, FL',
          durationSec: 3,
        },
        {
          blockType: 'gear_callout',
          shotId: 'asset_dynasty_img_s0',
          gearName: 'JT Proflex Goggles',
          teamBadge: 'SD Dynasty',
          anchorXPct: 50,
          anchorYPct: 60,
          durationSec: 3,
        },
      ],
      30,
      store
    );

    expect(compiled.durationInFrames).toBe(180);
    expect(compiled.tracks.find((t) => t.trackType === 'video_or_photo')?.items).toHaveLength(2);

    const invalidCheck = validateAndNormalizeTimelinePlan(
      {
        id: 'bad_plan',
        title: 'Bad Asset Ref',
        createdAt: '2026-11-30T00:00:00.000Z',
        mode: 'custom_creative',
        fps: 30,
        width: 1080,
        height: 1920,
        durationInFrames: 90,
        theme: {
          primaryColor: '#FF0000',
          accentColor: '#FFFF00',
          backgroundColor: '#000000',
          headingFont: 'Inter',
          bodyFont: 'Inter',
        },
        directorNotes: '',
        citations: [],
        blocks: [],
        tracks: [
          {
            id: 't1',
            trackType: 'video_or_photo',
            items: [
              {
                id: 'i1',
                startFrame: 0,
                durationInFrames: 90,
                enterTransition: 'cut',
                exitTransition: 'none',
                keyframes: [],
                payload: {
                  kind: 'video_clip',
                  assetId: 'non_existent_asset',
                  trimStartSec: 0,
                  trimEndSec: 3,
                  playbackRate: 1,
                  volume: 1,
                  fit: 'cover',
                },
              },
            ],
          },
        ],
      },
      store
    );

    expect(invalidCheck.valid).toBe(false);
  });

  it('executes web_search tool call, self-heals an out-of-bounds trim, and saves a valid TimelinePlan', async () => {
    const registry = new ModelRegistry({ env: {} });
    const webSearch = new WebSearchService({
      env: {},
      fetchImpl: vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () =>
          '<a class="result__a" href="https://nxl.example.com/2026">NXL 2026 Finals</a><a class="result__snippet">Houston Heat took 1st place.</a>',
      })) as unknown as typeof fetch,
    });

    let callCount = 0;
    const mockChat = vi.fn(async () => {
      callCount += 1;
      if (callCount === 1) {
        return JSON.stringify({
          tool: 'web_search',
          args: { query: 'NXL World Cup 2026 pro winner' },
        });
      }
      if (callCount === 2) {
        // Deliberately emit a trimEndSec (95s) exceeding the 20s video to trigger 1-turn self-repair
        return JSON.stringify({
          finalPlan: {
            id: 'plan_wc26',
            title: 'World Cup Champions Edit',
            createdAt: '2026-11-30T00:00:00.000Z',
            mode: 'custom_creative',
            fps: 30,
            width: 1080,
            height: 1920,
            durationInFrames: 120,
            theme: {
              primaryColor: '#FF3B30',
              accentColor: '#FFD60A',
              backgroundColor: '#09090B',
              headingFont: 'Inter',
              bodyFont: 'Inter',
            },
            directorNotes: 'Custom creative hype intro.',
            citations: [
              {
                title: 'NXL 2026 Finals',
                url: 'https://nxl.example.com/2026',
                snippet: 'Houston Heat took 1st place.',
                retrievedAt: '2026-11-30T00:00:00.000Z',
              },
            ],
            blocks: [],
            tracks: [
              {
                id: 'v1',
                trackType: 'video_or_photo',
                items: [
                  {
                    id: 'clip1',
                    startFrame: 0,
                    durationInFrames: 120,
                    enterTransition: 'flash',
                    exitTransition: 'none',
                    keyframes: [{ frameOffset: 0, scale: 1.05, easing: 'spring' }],
                    payload: {
                      kind: 'video_clip',
                      assetId: 'missing_first_try',
                      trimStartSec: 0,
                      trimEndSec: 95,
                      playbackRate: 1,
                      volume: 1,
                      fit: 'cover',
                    },
                  },
                ],
              },
            ],
          },
        });
      }
      // Self-repaired plan referencing real asset_heat_vid
      return JSON.stringify({
        finalPlan: {
          id: 'plan_wc26',
          title: 'World Cup Champions Edit',
          createdAt: '2026-11-30T00:00:00.000Z',
          mode: 'custom_creative',
          fps: 30,
          width: 1080,
          height: 1920,
          durationInFrames: 120,
          theme: {
            primaryColor: '#FF3B30',
            accentColor: '#FFD60A',
            backgroundColor: '#09090B',
            headingFont: 'Inter',
            bodyFont: 'Inter',
          },
          directorNotes: 'Custom creative hype intro.',
          citations: [
            {
              title: 'NXL 2026 Finals',
              url: 'https://nxl.example.com/2026',
              snippet: 'Houston Heat took 1st place.',
              retrievedAt: '2026-11-30T00:00:00.000Z',
            },
          ],
          blocks: [],
          tracks: [
            {
              id: 'v1',
              trackType: 'video_or_photo',
              items: [
                {
                  id: 'clip1',
                  startFrame: 0,
                  durationInFrames: 120,
                  enterTransition: 'flash',
                  exitTransition: 'none',
                  keyframes: [{ frameOffset: 0, scale: 1.05, easing: 'spring' }],
                  payload: {
                    kind: 'video_clip',
                    assetId: 'asset_heat_vid',
                    shotId: 'asset_heat_vid_s0',
                    trimStartSec: 1,
                    trimEndSec: 5,
                    playbackRate: 1,
                    volume: 1,
                    fit: 'cover',
                  },
                },
              ],
            },
          ],
        },
      });
    });

    const agent = new DirectorAgent({
      store,
      registry,
      webSearch,
      chatCompletionOverride: mockChat,
    });

    const plan = await agent.generatePlan({
      prompt: 'Create a custom vertical intro for the NXL 2026 winners',
      scanRoot: '/media/wc26',
      mode: 'custom_creative',
      aspectRatio: '9:16',
      targetDurationSec: 4,
    });

    expect(plan.id).toBe('plan_wc26');
    expect(plan.citations).toHaveLength(1);
    expect(callCount).toBe(3);
    expect(store.getPlan('plan_wc26')?.title).toBe('World Cup Champions Edit');
  });

  it('executes list_team_summary tool and compiles semantic blocks automatically via DirectorAgent', async () => {
    const registry = new ModelRegistry({ env: {} });
    const webSearch = new WebSearchService({ env: {} });

    let capturedMessages: Array<{ role: string; content: unknown }> = [];
    let callCount = 0;
    const mockChat = vi.fn(async (messages) => {
      callCount += 1;
      capturedMessages = [...messages];
      if (callCount === 1) {
        return JSON.stringify({
          tool: 'list_team_summary',
          args: {},
        });
      }
      if (callCount === 2) {
        // Trigger trimEndSec out-of-bounds on real asset_heat_vid (95s > 20s)
        return JSON.stringify({
          finalPlan: {
            id: 'plan_recap_blocks',
            title: 'Event Recap Plan',
            mode: 'event_recap',
            fps: 30,
            width: 1080,
            height: 1920,
            durationInFrames: 90,
            blocks: [],
            tracks: [
              {
                id: 'v1',
                trackType: 'video_or_photo',
                items: [
                  {
                    id: 'clip_oob',
                    startFrame: 0,
                    durationInFrames: 90,
                    enterTransition: 'cut',
                    exitTransition: 'none',
                    keyframes: [],
                    payload: {
                      kind: 'video_clip',
                      assetId: 'asset_heat_vid',
                      trimStartSec: 0,
                      trimEndSec: 95,
                      playbackRate: 1,
                      volume: 1,
                      fit: 'cover',
                    },
                  },
                ],
              },
            ],
          },
        });
      }
      // Self-repaired using semantic blocks (tracks: [])
      return JSON.stringify({
        finalPlan: {
          id: 'plan_recap_blocks',
          title: 'Event Recap Plan',
          mode: 'event_recap',
          fps: 30,
          width: 1080,
          height: 1920,
          durationInFrames: 180,
          blocks: [
            {
              blockType: 'team_spotlight',
              shotId: 'asset_heat_vid_s0',
              supportingShotIds: [],
              teamName: 'Houston Heat',
              subtitle: 'Pro Champions',
              durationSec: 3,
            },
            {
              blockType: 'outro_cta',
              shotId: 'asset_dynasty_img_s0',
              headline: 'JT PAINTBALL',
              ctaText: 'WATCH FULL RECAP',
              durationSec: 3,
            },
          ],
          tracks: [],
        },
      });
    });

    const steps: string[] = [];
    const agent = new DirectorAgent({
      store,
      registry,
      webSearch,
      chatCompletionOverride: mockChat,
    });

    const plan = await agent.generatePlan(
      {
        prompt: 'Build a multi-team event recap',
        scanRoot: '/media/wc26',
        mode: 'event_recap',
        aspectRatio: '9:16',
        targetDurationSec: 6,
      },
      (ev) => steps.push(ev.phase)
    );

    // Verify systemPrompt advertises list_team_summary
    const sysContent = String(capturedMessages[0]?.content ?? '');
    expect(sysContent).toContain('list_team_summary');

    // Verify list_team_summary tool output included both teams, shot counts, durations, and gear
    const toolResultMsg = capturedMessages.find(
      (m) => m.role === 'user' && String(m.content).includes('Tool result for list_team_summary:')
    );
    expect(toolResultMsg).toBeDefined();
    const summaryText = String(toolResultMsg?.content ?? '');
    expect(summaryText).toContain('Houston Heat');
    expect(summaryText).toContain('SD Dynasty');
    expect(summaryText.toLowerCase()).toContain('jt proflex goggles');

    // Verify self-healing triggered and semantic blocks compiled to frame-accurate tracks
    expect(steps).toContain('tool_call');
    expect(steps).toContain('repairing');
    expect(steps).toContain('completed');
    expect(plan.durationInFrames).toBe(180);
    expect(plan.tracks.find((t) => t.trackType === 'video_or_photo')?.items).toHaveLength(2);
  });
});
