import { describe, expect, it } from 'vitest';
import {
  AspectRatioSchema,
  assertNever,
  ContentSuggestionSchema,
  dimensionsForAspectRatio,
  EngineModeSchema,
  MediaAssetSchema,
  ModelDescriptorSchema,
  ModelRoleConfigSchema,
  NormalizedRectSchema,
  ProviderIdSchema,
  ScanProgressEventSchema,
  SemanticBlockSchema,
  TimelinePlanSchema,
  TrackItemSchema,
  TimelineTrackSchema,
  VideoShotSchema,
  VisualAnalysisSchema,
  type EngineMode,
} from '../src/index.js';

function describeMode(mode: EngineMode): string {
  switch (mode) {
    case 'hype_reel':
      return 'Hype Reel';
    case 'gear_showcase':
      return 'Gear Showcase';
    case 'event_recap':
      return 'Event Recap';
    case 'custom_creative':
      return 'Custom Creative';
    default:
      return assertNever(mode);
  }
}

describe('@kore/contracts', () => {
  it('validates MediaAsset and exhaustive EngineMode handling', () => {
    const asset = MediaAssetSchema.parse({
      id: 'a1b2c3d4e5f60718',
      filePath: '/Users/koreai/Downloads/Kore World Cup 2026/Houston Heat/clip.mp4',
      relativePath: 'Houston Heat/clip.mp4',
      folderTags: ['Houston Heat'],
      kind: 'video',
      fingerprint: '93515185:1763188080000',
      width: 1080,
      height: 1920,
      aspectRatio: 1080 / 1920,
      durationSec: 49.84,
      fps: 23.976,
      videoCodec: 'hevc',
      hasAudio: true,
      audioPeaksSec: [1.2, 4.8, 9.4],
      createdAt: '2026-11-30T00:00:00.000Z',
      indexedAt: '2026-11-30T00:00:00.000Z',
    });

    expect(asset.kind).toBe('video');
    expect(describeMode(EngineModeSchema.parse('custom_creative'))).toBe('Custom Creative');
  });

  it('validates ModelRoleConfig defaults and TimelinePlan with tracks and citations', () => {
    const roles = ModelRoleConfigSchema.parse({
      vision: { provider: 'lmstudio', modelId: 'nvidia/nemotron-3.5-super-vl' },
      embeddings: { provider: 'lmstudio', modelId: 'text-embedding-nomic-embed-text-v1.5' },
      director: { provider: 'lmstudio', modelId: 'openai/gpt-oss-120b', temperature: 0.3 },
    });
    expect(roles.lmStudioBaseUrl).toBe('http://localhost:1234/v1');

    const plan = TimelinePlanSchema.parse({
      id: 'plan_001',
      title: 'Houston Heat World Cup Hype',
      createdAt: '2026-11-30T00:00:00.000Z',
      mode: 'hype_reel',
      fps: 30,
      width: 1080,
      height: 1920,
      durationInFrames: 150,
      theme: {
        primaryColor: '#FF3B30',
        accentColor: '#FFD60A',
        backgroundColor: '#0A0A0C',
        headingFont: 'Inter',
        bodyFont: 'Inter',
      },
      directorNotes: 'Fast vertical cut synced to audio peaks.',
      citations: [
        {
          title: 'NXL World Cup 2026 Standings',
          url: 'https://example.com/nxl-2026',
          snippet: 'Houston Heat advanced to Sunday finals.',
          retrievedAt: '2026-11-30T00:00:00.000Z',
        },
      ],
      blocks: [],
      tracks: [
        {
          id: 'track_video_1',
          trackType: 'video_or_photo',
          items: [
            {
              id: 'item_1',
              startFrame: 0,
              durationInFrames: 150,
              enterTransition: 'flash',
              exitTransition: 'cut',
              keyframes: [{ frameOffset: 0, scale: 1, easing: 'spring' }],
              payload: {
                kind: 'video_clip',
                assetId: 'a1b2c3d4e5f60718',
                shotId: 'a1b2c3d4e5f60718_s0',
                trimStartSec: 2.0,
                trimEndSec: 7.0,
                playbackRate: 1,
                volume: 0.8,
                fit: 'cover',
              },
            },
          ],
        },
      ],
    });

    expect(plan.tracks).toHaveLength(1);
    expect(plan.tracks[0]?.items[0]?.payload.kind).toBe('video_clip');
  });

  it('validates shot analysis, scan progress, model descriptors, suggestions, semantic blocks, and aspect ratio helpers', () => {
    const analysis = VisualAnalysisSchema.parse({
      caption: 'Houston Heat player diving into snake bunker',
    });
    expect(analysis.shotFraming).toBe('medium');
    expect(analysis.actionScore).toBe(5);
    expect(analysis.teamName).toBeNull();

    const shot = VideoShotSchema.parse({
      id: 'a1b2c3d4e5f60718_s0',
      assetId: 'a1b2c3d4e5f60718',
      shotIndex: 0,
      startSec: 0,
      endSec: 4.5,
      durationSec: 4.5,
      keyframePath: '.kore/keyframes/a1b2c3d4e5f60718_s0.jpg',
      analysis,
    });
    expect(shot.analysis?.caption).toContain('Houston Heat');

    const progress = ScanProgressEventSchema.parse({
      stage: 'analyzing_vision',
      message: 'Analyzing shot 1 of 4',
      processedFiles: 1,
      totalFiles: 10,
      filePath: 'Houston Heat/clip.mp4',
    });
    expect(progress.stage).toBe('analyzing_vision');

    expect(ProviderIdSchema.parse('openrouter')).toBe('openrouter');

    const descriptor = ModelDescriptorSchema.parse({
      provider: 'openai',
      modelId: 'gpt-4o',
      displayName: 'GPT-4o',
      capabilities: { vision: true, toolCalling: true, embeddings: false },
    });
    expect(descriptor.capabilities.vision).toBe(true);

    const suggestion = ContentSuggestionSchema.parse({
      id: 'sug_1',
      mode: 'gear_showcase',
      title: 'JT Proflex Spotlight',
      rationale: 'Multiple closeup shots feature custom JT Proflex builds.',
      recommendedAspectRatio: AspectRatioSchema.parse('9:16'),
      targetDurationSec: 15,
      candidateShotIds: ['a1b2c3d4e5f60718_s0'],
    });
    expect(suggestion.suggestedWebQueries).toEqual([]);

    const block = SemanticBlockSchema.parse({
      blockType: 'gear_callout',
      shotId: 'a1b2c3d4e5f60718_s0',
      gearName: 'Dye DSR+',
    });
    if (block.blockType === 'gear_callout') {
      expect(block.anchorXPct).toBe(50);
      expect(block.anchorYPct).toBe(65);
      expect(block.durationSec).toBe(3.5);
    }

    const rect = NormalizedRectSchema.parse({});
    expect(rect).toEqual({ xPct: 0, yPct: 0, widthPct: 100, heightPct: 100 });

    const item = TrackItemSchema.parse({
      id: 'txt_1',
      startFrame: 10,
      durationInFrames: 60,
      payload: {
        kind: 'kinetic_text',
        text: 'FINALS SUNDAY',
        position: {},
      },
    });
    const track = TimelineTrackSchema.parse({
      id: 'track_typo_1',
      trackType: 'typography',
      items: [item],
    });
    expect(track.items[0]?.enterTransition).toBe('cut');

    expect(dimensionsForAspectRatio('9:16')).toEqual({ width: 1080, height: 1920 });
    expect(dimensionsForAspectRatio('16:9')).toEqual({ width: 1920, height: 1080 });
    expect(dimensionsForAspectRatio('1:1')).toEqual({ width: 1080, height: 1080 });
    expect(dimensionsForAspectRatio('4:5')).toEqual({ width: 1080, height: 1350 });

    expect(() => assertNever('unexpected' as never)).toThrow(
      'Unhandled discriminated union member: "unexpected"',
    );
  });
});
