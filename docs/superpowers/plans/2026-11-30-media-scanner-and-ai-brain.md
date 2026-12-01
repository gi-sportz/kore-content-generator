# Sub-project 1: Media Scanner & Swappable AI Brain Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the scene-aware local media scanner, SQLite hybrid vector/FTS5 index, swappable LM Studio + cloud AI model router, pluggable internet search, cross-folder pattern engine, self-healing 4-mode Remotion `TimelinePlan` compiler/director, and HTTP/SSE + CLI runner.

**Architecture:** An `npm` workspaces TypeScript monorepo (`@kore/contracts`, `@kore/media-scanner`, `@kore/ai-brain`, `@kore/server`) using ESM, Zod contracts, `ffprobe`/`ffmpeg` subprocess pipelines, `better-sqlite3` for incremental local caching and hybrid search, Vercel AI SDK with a local-model JSON-repair/ReAct fallback layer, and Hono for HTTP/SSE + HTTP `Range` media streaming.

**Tech Stack:** Node.js `>=22` (ESM), TypeScript `5.x`, `zod`, `better-sqlite3`, `ai` (Vercel AI SDK v4), `@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/google`, `@ai-sdk/openai-compatible`, `hono`, `@hono/node-server`, `tsx`, `vitest`, local `ffmpeg` & `ffprobe`.

## Global Constraints

- Node.js `>=22` with `"type": "module"` across workspace packages; relative imports must include `.js` extensions.
- Keep all `import` declarations at the top of every file (`no-inline-imports` workspace rule — never use inline `import()` inside functions or type annotations).
- Every `switch` statement over discriminated unions or enum-like string unions must use an exhaustive `assertNever(value)` check in the `default` branch (`typescript-exhaustive-switch` workspace rule).
- Never mutate source media files in scanned directories; write all thumbnails, keyframes, and SQLite files inside `<workspace>/.kore/` (or configured data directory).
- Default LM Studio base URL: `http://localhost:1234/v1`. Default server port: `4310`.
- Leave zero `TODO`s, placeholders, or unimplemented stubs anywhere in source or tests.

## File Map

- Create: `package.json` — root workspace manifest and scripts (`test`, `typecheck`, `server`, `cli`)
- Create: `tsconfig.base.json` — shared strict TypeScript configuration
- Create: `vitest.config.ts` — workspace test runner configuration
- Create: `.gitignore` — ignore `node_modules/`, `.kore/`, `.env`, `dist/`
- Create: `.env.example` — documented optional cloud AI and search API keys
- Create: `packages/contracts/package.json` — `@kore/contracts` package manifest
- Create: `packages/contracts/tsconfig.json` — `@kore/contracts` tsconfig
- Create: `packages/contracts/src/media.ts` — `MediaAsset`, `VideoShot`, `VisualAnalysis`, `ScanProgressEvent`, and `assertNever`
- Create: `packages/contracts/src/models.ts` — `ProviderId`, `ModelDescriptor`, `ModelRoleConfig`
- Create: `packages/contracts/src/timeline.ts` — `EngineMode`, `ContentSuggestion`, `SemanticBlock`, `TimelineTrack`, `TimelinePlan`
- Create: `packages/contracts/src/index.ts` — public barrel export for `@kore/contracts`
- Create: `packages/contracts/tests/contracts.test.ts` — contract schema and exhaustive union tests
- Create: `packages/media-scanner/package.json` — `@kore/media-scanner` package manifest
- Create: `packages/media-scanner/tsconfig.json` — `@kore/media-scanner` tsconfig
- Create: `packages/media-scanner/src/interfaces.ts` — `VisionAnalyzer`, `EmbeddingGenerator`, `ShotSearchQuery`, `ShotSearchResult`
- Create: `packages/media-scanner/src/ffprobe-parser.ts` — `ffprobe` JSON parser (including rotation tags) and binary runner
- Create: `packages/media-scanner/src/scene-audio-parser.ts` — `ffmpeg` `showinfo` scene parser, single-take fallback, `astats` audio peak parser, and keyframe extractor
- Create: `packages/media-scanner/src/sqlite-store.ts` — `MediaSqliteStore` (`assets`, `shots`, `shots_fts`, `shot_embeddings`, `pattern_suggestions`, `saved_plans`)
- Create: `packages/media-scanner/src/scanner.ts` — `MediaScanner` incremental crawler + bounded vision/embedding pipeline
- Create: `packages/media-scanner/src/index.ts` — public barrel export for `@kore/media-scanner`
- Create: `packages/media-scanner/tests/parsers.test.ts` — unit tests for `ffprobe`, scene cut, single-take fallback, and audio peak parsers
- Create: `packages/media-scanner/tests/scanner.test.ts` — integration tests for SQLite delta-skip, FTS5 + cosine search, and `MediaScanner`
- Create: `packages/ai-brain/package.json` — `@kore/ai-brain` package manifest
- Create: `packages/ai-brain/tsconfig.json` — `@kore/ai-brain` tsconfig
- Create: `packages/ai-brain/src/json-resilience.ts` — markdown/fenced JSON extractor, Zod repair helper, and compact ReAct action parser
- Create: `packages/ai-brain/src/model-registry.ts` — LM Studio `/v1/models` live discovery + cloud provider router + `VisionAnalyzer` & `EmbeddingGenerator` adapters
- Create: `packages/ai-brain/src/web-search.ts` — `WebSearchService` (Tavily, Brave, Exa, DuckDuckGo keyless default + `fetchPage`)
- Create: `packages/ai-brain/src/pattern-engine.ts` — cross-folder SQL/tag pattern detector & `ContentSuggestion` generator for Modes A, B, C
- Create: `packages/ai-brain/src/plan-compiler.ts` — deterministic `compileBlocksToTracks` + `validateTimelinePlan` bounds & asset checker
- Create: `packages/ai-brain/src/director-agent.ts` — 4-mode `DirectorAgent` with media/web tools and 1-turn self-healing validation retry
- Create: `packages/ai-brain/src/index.ts` — public barrel export for `@kore/ai-brain`
- Create: `packages/ai-brain/tests/model-registry.test.ts` — tests for LM Studio discovery, capability heuristics, role swapping, and JSON repair
- Create: `packages/ai-brain/tests/web-search.test.ts` — tests for provider fallback chain, HTML readability stripping, and offline resilience
- Create: `packages/ai-brain/tests/director-and-compiler.test.ts` — tests for `PatternEngine`, `compileBlocksToTracks`, `validateTimelinePlan`, and `DirectorAgent`
- Create: `apps/server/package.json` — `@kore/server` package manifest
- Create: `apps/server/tsconfig.json` — `@kore/server` tsconfig
- Create: `apps/server/src/runtime.ts` — shared service container wiring SQLite, Scanner, Registry, Search, Patterns, and Director
- Create: `apps/server/src/app.ts` — Hono REST/SSE routes + HTTP `Range` video/image streaming
- Create: `apps/server/src/index.ts` — HTTP server entrypoint
- Create: `apps/server/src/cli.ts` — CLI commands (`scan`, `models`, `patterns`, `search`, `plan`)
- Create: `apps/server/tests/server.test.ts` — API integration tests including model hot-swapping, HTTP `Range` streaming, and plan generation

---

### Task 1: Workspace Bootstrap & Shared Contracts (`@kore/contracts`)

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `packages/contracts/package.json`
- Create: `packages/contracts/tsconfig.json`
- Create: `packages/contracts/src/media.ts`
- Create: `packages/contracts/src/models.ts`
- Create: `packages/contracts/src/timeline.ts`
- Create: `packages/contracts/src/index.ts`
- Test: `packages/contracts/tests/contracts.test.ts`

**Interfaces:**
- Consumes: `zod`
- Produces:
  - `assertNever(value: never, message?: string): never`
  - `MediaAsset`, `MediaAssetSchema`, `VideoShot`, `VideoShotSchema`, `VisualAnalysis`, `VisualAnalysisSchema`, `ScanProgressEvent`, `ScanProgressEventSchema`
  - `ProviderId`, `ProviderIdSchema`, `ModelDescriptor`, `ModelDescriptorSchema`, `ModelRoleConfig`, `ModelRoleConfigSchema`
  - `EngineMode`, `EngineModeSchema`, `AspectRatio`, `AspectRatioSchema`, `ContentSuggestion`, `ContentSuggestionSchema`, `SemanticBlock`, `SemanticBlockSchema`, `TrackItem`, `TrackItemSchema`, `TimelineTrack`, `TimelineTrackSchema`, `TimelinePlan`, `TimelinePlanSchema`, `NormalizedRect`

- [ ] **Step 1: Create root workspace configuration files**

Create `package.json`:
```json
{
  "name": "kore-content-generator",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "engines": {
    "node": ">=22.0.0"
  },
  "workspaces": [
    "packages/*",
    "apps/*"
  ],
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit -p packages/contracts/tsconfig.json && tsc --noEmit -p packages/media-scanner/tsconfig.json && tsc --noEmit -p packages/ai-brain/tsconfig.json && tsc --noEmit -p apps/server/tsconfig.json",
    "server": "tsx apps/server/src/index.ts",
    "cli": "tsx apps/server/src/cli.ts"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.12",
    "@types/node": "^22.10.2",
    "tsx": "^4.19.2",
    "typescript": "^5.7.2",
    "vitest": "^2.1.8"
  }
}
```

Create `tsconfig.base.json`:
```json
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2023", "DOM"],
    "strict": true,
    "noImplicitOverride": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": false,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "sourceMap": true
  }
}
```

Create `vitest.config.ts`:
```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['packages/**/tests/**/*.test.ts', 'apps/**/tests/**/*.test.ts'],
    testTimeout: 15000,
  },
});
```

Create `.gitignore`:
```text
node_modules/
dist/
.kore/
.env
*.tsbuildinfo
```

Create `.env.example`:
```bash
# Local LM Studio OpenAI-compatible server
LM_STUDIO_BASE_URL=http://localhost:1234/v1

# Commercial Cloud AI Providers (optional — enable any you use)
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GOOGLE_GENERATIVE_AI_API_KEY=
OPENROUTER_API_KEY=

# Internet Search Providers (optional — falls back to DuckDuckGo keyless search)
TAVILY_API_KEY=
BRAVE_SEARCH_API_KEY=
EXA_API_KEY=

# Server & Storage
KORE_PORT=4310
KORE_DATA_DIR=.kore
```

Create `packages/contracts/package.json`:
```json
{
  "name": "@kore/contracts",
  "version": "0.1.0",
  "type": "module",
  "main": "./src/index.ts",
  "exports": {
    ".": "./src/index.ts"
  },
  "dependencies": {
    "zod": "^3.24.1"
  }
}
```

Create `packages/contracts/tsconfig.json`:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "noEmit": true
  },
  "include": ["src/**/*.ts", "tests/**/*.ts"]
}
```

- [ ] **Step 2: Install workspace dependencies and write failing contract tests**

Run: `npm install`

Create `packages/contracts/tests/contracts.test.ts`:
```typescript
import { describe, expect, it } from 'vitest';
import {
  assertNever,
  EngineModeSchema,
  MediaAssetSchema,
  ModelRoleConfigSchema,
  TimelinePlanSchema,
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
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run packages/contracts/tests/contracts.test.ts`
Expected: FAIL with cannot find module `../src/index.js`.

- [ ] **Step 4: Implement `@kore/contracts` schemas**

Create `packages/contracts/src/media.ts`:
```typescript
import { z } from 'zod';

/**
 * Enforces compile-time exhaustiveness in switch statements over unions.
 */
export function assertNever(value: never, message?: string): never {
  throw new Error(message ?? `Unhandled discriminated union member: ${JSON.stringify(value)}`);
}

export const ShotFramingSchema = z.enum([
  'extreme_closeup',
  'closeup',
  'medium',
  'wide',
  'crowd_or_venue',
]);
export type ShotFraming = z.infer<typeof ShotFramingSchema>;

export const QualityFlagSchema = z.enum([
  'sharp',
  'motion_blur',
  'underexposed',
  'vertical_native',
  'horizontal_native',
]);
export type QualityFlag = z.infer<typeof QualityFlagSchema>;

export const VisualAnalysisSchema = z.object({
  caption: z.string().min(1),
  teamName: z.string().nullable().default(null),
  subjects: z.array(z.string()).default([]),
  detectedGear: z.array(z.string()).default([]),
  shotFraming: ShotFramingSchema.default('medium'),
  actionScore: z.number().int().min(1).max(10).default(5),
  dominantColors: z.array(z.string()).default([]),
  qualityFlags: z.array(QualityFlagSchema).default([]),
});
export type VisualAnalysis = z.infer<typeof VisualAnalysisSchema>;

export const MediaKindSchema = z.enum(['video', 'image']);
export type MediaKind = z.infer<typeof MediaKindSchema>;

export const MediaAssetSchema = z.object({
  id: z.string().min(1),
  filePath: z.string().min(1),
  relativePath: z.string().min(1),
  folderTags: z.array(z.string()),
  kind: MediaKindSchema,
  fingerprint: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  aspectRatio: z.number().positive(),
  durationSec: z.number().nonnegative(),
  fps: z.number().positive().nullable(),
  videoCodec: z.string().nullable(),
  hasAudio: z.boolean(),
  audioPeaksSec: z.array(z.number().nonnegative()).default([]),
  createdAt: z.string(),
  indexedAt: z.string(),
});
export type MediaAsset = z.infer<typeof MediaAssetSchema>;

export const VideoShotSchema = z.object({
  id: z.string().min(1),
  assetId: z.string().min(1),
  shotIndex: z.number().int().nonnegative(),
  startSec: z.number().nonnegative(),
  endSec: z.number().nonnegative(),
  durationSec: z.number().nonnegative(),
  keyframePath: z.string().min(1),
  analysis: VisualAnalysisSchema.nullable().default(null),
});
export type VideoShot = z.infer<typeof VideoShotSchema>;

export const ScanStageSchema = z.enum([
  'discovered',
  'skipped_cached',
  'probing',
  'extracting_shots',
  'analyzing_vision',
  'embedding',
  'completed',
  'warning',
]);
export type ScanStage = z.infer<typeof ScanStageSchema>;

export const ScanProgressEventSchema = z.object({
  stage: ScanStageSchema,
  message: z.string(),
  processedFiles: z.number().int().nonnegative(),
  totalFiles: z.number().int().nonnegative(),
  filePath: z.string().optional(),
});
export type ScanProgressEvent = z.infer<typeof ScanProgressEventSchema>;
```

Create `packages/contracts/src/models.ts`:
```typescript
import { z } from 'zod';

export const ProviderIdSchema = z.enum([
  'lmstudio',
  'openai',
  'anthropic',
  'gemini',
  'openrouter',
]);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export const ModelCapabilitiesSchema = z.object({
  vision: z.boolean(),
  toolCalling: z.boolean(),
  embeddings: z.boolean(),
});
export type ModelCapabilities = z.infer<typeof ModelCapabilitiesSchema>;

export const ModelDescriptorSchema = z.object({
  provider: ProviderIdSchema,
  modelId: z.string().min(1),
  displayName: z.string().min(1),
  capabilities: ModelCapabilitiesSchema,
});
export type ModelDescriptor = z.infer<typeof ModelDescriptorSchema>;

export const RoleTargetSchema = z.object({
  provider: ProviderIdSchema,
  modelId: z.string().min(1),
  temperature: z.number().min(0).max(2).optional(),
});
export type RoleTarget = z.infer<typeof RoleTargetSchema>;

export const ModelRoleConfigSchema = z.object({
  vision: RoleTargetSchema,
  embeddings: RoleTargetSchema,
  director: RoleTargetSchema,
  lmStudioBaseUrl: z.string().url().default('http://localhost:1234/v1'),
});
export type ModelRoleConfig = z.infer<typeof ModelRoleConfigSchema>;
```

Create `packages/contracts/src/timeline.ts`:
```typescript
import { z } from 'zod';
import { assertNever } from './media.js';

export const EngineModeSchema = z.enum([
  'hype_reel',
  'gear_showcase',
  'event_recap',
  'custom_creative',
]);
export type EngineMode = z.infer<typeof EngineModeSchema>;

export const PresetEngineModeSchema = z.enum([
  'hype_reel',
  'gear_showcase',
  'event_recap',
]);
export type PresetEngineMode = z.infer<typeof PresetEngineModeSchema>;

export const AspectRatioSchema = z.enum(['9:16', '16:9', '1:1', '4:5']);
export type AspectRatio = z.infer<typeof AspectRatioSchema>;

export const ContentSuggestionSchema = z.object({
  id: z.string().min(1),
  mode: PresetEngineModeSchema,
  title: z.string().min(1),
  rationale: z.string().min(1),
  recommendedAspectRatio: AspectRatioSchema,
  targetDurationSec: z.number().positive(),
  candidateShotIds: z.array(z.string()).min(1),
  suggestedWebQueries: z.array(z.string()).default([]),
});
export type ContentSuggestion = z.infer<typeof ContentSuggestionSchema>;

export const NormalizedRectSchema = z.object({
  xPct: z.number().min(0).max(100).default(0),
  yPct: z.number().min(0).max(100).default(0),
  widthPct: z.number().positive().max(100).default(100),
  heightPct: z.number().positive().max(100).default(100),
});
export type NormalizedRect = z.infer<typeof NormalizedRectSchema>;

export const TransitionStyleSchema = z.enum([
  'none',
  'cut',
  'crossfade',
  'flash',
  'whip_pan',
  'slide_up',
  'slide_left',
  'glitch',
]);
export type TransitionStyle = z.infer<typeof TransitionStyleSchema>;

export const KeyframePointSchema = z.object({
  frameOffset: z.number().int().nonnegative(),
  x: z.number().optional(),
  y: z.number().optional(),
  scale: z.number().positive().optional(),
  rotationDeg: z.number().optional(),
  opacity: z.number().min(0).max(1).optional(),
  blurPx: z.number().nonnegative().optional(),
  easing: z.enum(['linear', 'spring', 'ease_out', 'ease_in_out']).default('ease_out'),
});
export type KeyframePoint = z.infer<typeof KeyframePointSchema>;

export const CitationSchema = z.object({
  title: z.string().min(1),
  url: z.string().url(),
  snippet: z.string(),
  retrievedAt: z.string(),
});
export type Citation = z.infer<typeof CitationSchema>;

export const StatItemSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
});
export type StatItem = z.infer<typeof StatItemSchema>;

export const MontageCutSchema = z.object({
  shotId: z.string().min(1),
  durationSec: z.number().positive(),
  captionText: z.string().optional(),
});
export type MontageCut = z.infer<typeof MontageCutSchema>;

export const SemanticBlockSchema = z.discriminatedUnion('blockType', [
  z.object({
    blockType: z.literal('hero_intro'),
    shotId: z.string().min(1),
    headline: z.string().min(1),
    subtitle: z.string().optional(),
    badgeText: z.string().optional(),
    durationSec: z.number().positive().default(3),
  }),
  z.object({
    blockType: z.literal('beat_montage'),
    cuts: z.array(MontageCutSchema).min(1),
    transitionStyle: TransitionStyleSchema.default('flash'),
  }),
  z.object({
    blockType: z.literal('gear_callout'),
    shotId: z.string().min(1),
    gearName: z.string().min(1),
    teamBadge: z.string().optional(),
    highlightLabel: z.string().optional(),
    anchorXPct: z.number().min(0).max(100).default(50),
    anchorYPct: z.number().min(0).max(100).default(65),
    durationSec: z.number().positive().default(3.5),
  }),
  z.object({
    blockType: z.literal('stat_story_card'),
    shotId: z.string().min(1),
    headline: z.string().min(1),
    stats: z.array(StatItemSchema).min(1),
    citationUrl: z.string().url().optional(),
    durationSec: z.number().positive().default(4),
  }),
  z.object({
    blockType: z.literal('team_spotlight'),
    shotId: z.string().min(1),
    supportingShotIds: z.array(z.string()).default([]),
    teamName: z.string().min(1),
    subtitle: z.string().optional(),
    durationSec: z.number().positive().default(4),
  }),
  z.object({
    blockType: z.literal('outro_cta'),
    shotId: z.string().min(1),
    headline: z.string().min(1),
    ctaText: z.string().min(1),
    eventTag: z.string().optional(),
    durationSec: z.number().positive().default(3),
  }),
]);
export type SemanticBlock = z.infer<typeof SemanticBlockSchema>;

export const TrackItemPayloadSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('video_clip'),
    assetId: z.string().min(1),
    shotId: z.string().optional(),
    trimStartSec: z.number().nonnegative(),
    trimEndSec: z.number().positive(),
    playbackRate: z.number().positive().default(1),
    volume: z.number().min(0).max(2).default(1),
    fit: z.enum(['cover', 'contain']).default('cover'),
    layoutRect: NormalizedRectSchema.optional(),
  }),
  z.object({
    kind: z.literal('photo_motion'),
    assetId: z.string().min(1),
    shotId: z.string().optional(),
    motionPreset: z
      .enum(['ken_burns_in', 'ken_burns_out', 'pan_right', 'pan_left', 'custom_keyframes'])
      .default('ken_burns_in'),
    fit: z.enum(['cover', 'contain']).default('cover'),
    frameStyle: z.enum(['full', 'polaroid', 'rounded_card']).default('full'),
    layoutRect: NormalizedRectSchema.optional(),
  }),
  z.object({
    kind: z.literal('kinetic_text'),
    text: z.string().min(1),
    animationStyle: z
      .enum(['word_pop', 'stagger_lines', 'typewriter', 'slam', 'minimal_fade'])
      .default('word_pop'),
    fontSizePx: z.number().positive().default(72),
    color: z.string().default('#FFFFFF'),
    strokeColor: z.string().optional(),
    align: z.enum(['left', 'center', 'right']).default('center'),
    position: z.object({
      xPct: z.number().min(0).max(100).default(50),
      yPct: z.number().min(0).max(100).default(50),
    }),
  }),
  z.object({
    kind: z.literal('graphic_badge'),
    variant: z.enum([
      'lower_third',
      'gear_pointer',
      'stat_bar',
      'scoreboard',
      'glass_card',
      'divider_flash',
    ]),
    primaryText: z.string().min(1),
    secondaryText: z.string().optional(),
    stats: z.array(StatItemSchema).optional(),
    accentColor: z.string().optional(),
    position: z.object({
      xPct: z.number().min(0).max(100).default(50),
      yPct: z.number().min(0).max(100).default(82),
    }),
  }),
  z.object({
    kind: z.literal('audio_cue'),
    sourceAssetId: z.string().optional(),
    builtInCue: z.enum(['whoosh', 'sub_drop', 'camera_shutter', 'riser']).optional(),
    trimStartSec: z.number().nonnegative().optional(),
    volume: z.number().min(0).max(2).default(0.8),
    duckBackgroundTo: z.number().min(0).max(1).optional(),
  }),
]);
export type TrackItemPayload = z.infer<typeof TrackItemPayloadSchema>;

export const TrackItemSchema = z.object({
  id: z.string().min(1),
  startFrame: z.number().int().nonnegative(),
  durationInFrames: z.number().int().positive(),
  enterTransition: TransitionStyleSchema.default('cut'),
  exitTransition: TransitionStyleSchema.default('none'),
  keyframes: z.array(KeyframePointSchema).default([]),
  payload: TrackItemPayloadSchema,
});
export type TrackItem = z.infer<typeof TrackItemSchema>;

export const TrackTypeSchema = z.enum([
  'video_or_photo',
  'overlay_graphic',
  'typography',
  'audio',
]);
export type TrackType = z.infer<typeof TrackTypeSchema>;

export const TimelineTrackSchema = z.object({
  id: z.string().min(1),
  trackType: TrackTypeSchema,
  items: z.array(TrackItemSchema),
});
export type TimelineTrack = z.infer<typeof TimelineTrackSchema>;

export const ThemeConfigSchema = z.object({
  primaryColor: z.string().default('#FF3B30'),
  accentColor: z.string().default('#FFD60A'),
  backgroundColor: z.string().default('#09090B'),
  headingFont: z.string().default('Inter'),
  bodyFont: z.string().default('Inter'),
});
export type ThemeConfig = z.infer<typeof ThemeConfigSchema>;

export const TimelinePlanSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  createdAt: z.string(),
  mode: EngineModeSchema,
  fps: z.union([z.literal(24), z.literal(30), z.literal(60)]).default(30),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  durationInFrames: z.number().int().positive(),
  theme: ThemeConfigSchema,
  directorNotes: z.string().default(''),
  citations: z.array(CitationSchema).default([]),
  blocks: z.array(SemanticBlockSchema).default([]),
  tracks: z.array(TimelineTrackSchema).min(1),
});
export type TimelinePlan = z.infer<typeof TimelinePlanSchema>;

export function dimensionsForAspectRatio(aspectRatio: AspectRatio): { width: number; height: number } {
  switch (aspectRatio) {
    case '9:16':
      return { width: 1080, height: 1920 };
    case '16:9':
      return { width: 1920, height: 1080 };
    case '1:1':
      return { width: 1080, height: 1080 };
    case '4:5':
      return { width: 1080, height: 1350 };
    default:
      return assertNever(aspectRatio);
  }
}
```

Create `packages/contracts/src/index.ts`:
```typescript
export * from './media.js';
export * from './models.js';
export * from './timeline.js';
```

- [ ] **Step 5: Run contract tests and commit**

Run: `npx vitest run packages/contracts/tests/contracts.test.ts`
Expected: PASS (2 tests passing).

```bash
git add package.json package-lock.json tsconfig.base.json vitest.config.ts .gitignore .env.example packages/contracts
git commit -m "feat(contracts): initialize monorepo and shared Zod contracts"
```

---

### Task 2: FFprobe, Scene Cut & Audio Peak Parsers (`@kore/media-scanner` Part 1)

**Files:**
- Create: `packages/media-scanner/package.json`
- Create: `packages/media-scanner/tsconfig.json`
- Create: `packages/media-scanner/src/ffprobe-parser.ts`
- Create: `packages/media-scanner/src/scene-audio-parser.ts`
- Test: `packages/media-scanner/tests/parsers.test.ts`

**Interfaces:**
- Consumes: `@kore/contracts` (`MediaKind`)
- Produces:
  - `ParsedProbeMetadata`: `{ kind: MediaKind; width: number; height: number; durationSec: number; fps: number | null; videoCodec: string | null; hasAudio: boolean }`
  - `parseFfprobeOutput(rawJson: string, kind: MediaKind): ParsedProbeMetadata`
  - `probeMediaFile(filePath: string, kind: MediaKind): Promise<ParsedProbeMetadata>`
  - `ensureMediaBinaries(): Promise<{ ffmpegPath: string; ffprobePath: string }>`
  - `ShotWindow`: `{ shotIndex: number; startSec: number; endSec: number; durationSec: number }`
  - `parseSceneShowinfoStderr(stderr: string): number[]`
  - `parseAstatsRmsPeaks(stderr: string, minGapSec?: number): number[]`
  - `buildShotWindows(cutTimesSec: number[], durationSec: number, audioPeaksSec: number[]): ShotWindow[]`
  - `extractVideoShotsAndPeaks(filePath: string, assetId: string, durationSec: number, hasAudio: boolean, keyframeDir: string): Promise<{ shots: Array<ShotWindow & { keyframePath: string }>; audioPeaksSec: number[] }>`
  - `extractImagePreview(filePath: string, shotId: string, keyframeDir: string): Promise<string>`

- [ ] **Step 1: Create `@kore/media-scanner` manifest and write failing parser tests**

Create `packages/media-scanner/package.json`:
```json
{
  "name": "@kore/media-scanner",
  "version": "0.1.0",
  "type": "module",
  "main": "./src/index.ts",
  "exports": {
    ".": "./src/index.ts"
  },
  "dependencies": {
    "@kore/contracts": "*",
    "better-sqlite3": "^11.7.0"
  }
}
```

Create `packages/media-scanner/tsconfig.json`:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "noEmit": true
  },
  "include": ["src/**/*.ts", "tests/**/*.ts"]
}
```

Run: `npm install`

Create `packages/media-scanner/tests/parsers.test.ts`:
```typescript
import { describe, expect, it } from 'vitest';
import { parseFfprobeOutput } from '../src/ffprobe-parser.js';
import {
  buildShotWindows,
  parseAstatsRmsPeaks,
  parseSceneShowinfoStderr,
} from '../src/scene-audio-parser.js';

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
});
```

- [ ] **Step 2: Run parser tests to verify they fail**

Run: `npx vitest run packages/media-scanner/tests/parsers.test.ts`
Expected: FAIL with cannot find module `../src/ffprobe-parser.js`.

- [ ] **Step 3: Implement `ffprobe-parser.ts` and `scene-audio-parser.ts`**

Create `packages/media-scanner/src/ffprobe-parser.ts`:
```typescript
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { MediaKind } from '@kore/contracts';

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
  const durationSec =
    kind === 'image' ? 0 : Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0;

  return {
    kind,
    width,
    height,
    durationSec,
    fps: kind === 'image' ? null : parseFrameRate(videoStream.r_frame_rate),
    videoCodec: kind === 'image' ? null : (videoStream.codec_name ?? null),
    hasAudio: kind === 'image' ? false : hasAudio,
  };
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
      'Required media tools ffmpeg and ffprobe were not found on PATH. Install via `brew install ffmpeg`.'
    );
  }
}

export async function probeMediaFile(
  filePath: string,
  kind: MediaKind
): Promise<ParsedProbeMetadata> {
  const { stdout } = await execFileAsync(
    'ffprobe',
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', filePath],
    { maxBuffer: 10 * 1024 * 1024 }
  );
  return parseFfprobeOutput(stdout, kind);
}
```

Create `packages/media-scanner/src/scene-audio-parser.ts`:
```typescript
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
  audioPeaksSec: number[]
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
  keyframeDir: string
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
  keyframeDir: string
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
    { maxBuffer: 20 * 1024 * 1024 }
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
      { maxBuffer: 20 * 1024 * 1024 }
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
```

- [ ] **Step 4: Run parser tests and commit**

Run: `npx vitest run packages/media-scanner/tests/parsers.test.ts`
Expected: PASS (4 tests passing).

```bash
git add packages/media-scanner package-lock.json
git commit -m "feat(media-scanner): add ffprobe, scene-cut, single-take, and audio-peak parsers"
```

---

### Task 3: SQLite Hybrid Index & Incremental `MediaScanner` (`@kore/media-scanner` Part 2)

**Files:**
- Create: `packages/media-scanner/src/interfaces.ts`
- Create: `packages/media-scanner/src/sqlite-store.ts`
- Create: `packages/media-scanner/src/scanner.ts`
- Create: `packages/media-scanner/src/index.ts`
- Test: `packages/media-scanner/tests/scanner.test.ts`

**Interfaces:**
- Consumes: `@kore/contracts`, `./ffprobe-parser.js`, `./scene-audio-parser.js`
- Produces:
  - `VisionAnalyzer`: `{ analyzeShot(input: { keyframePath: string; relativePath: string; folderTags: string[] }): Promise<VisualAnalysis> }`
  - `EmbeddingGenerator`: `{ embed(text: string): Promise<Float32Array> }`
  - `ShotSearchQuery`: `{ queryText?: string; queryEmbedding?: Float32Array; teamName?: string; gear?: string; kind?: MediaKind; minActionScore?: number; limit?: number }`
  - `ShotSearchResult`: `{ shot: VideoShot; asset: MediaAsset; score: number }`
  - `MediaSqliteStore` (SQLite persistence, delta check, FTS5 + cosine hybrid search, suggestions & plans storage)
  - `MediaScanner` (`scanDirectory(rootDir, options)`)

- [ ] **Step 1: Write failing SQLite store and incremental scanner tests**

Create `packages/media-scanner/tests/scanner.test.ts`:
```typescript
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/media-scanner/tests/scanner.test.ts`
Expected: FAIL with cannot find module `../src/index.js`.

- [ ] **Step 3: Implement `interfaces.ts`, `sqlite-store.ts`, `scanner.ts`, and `index.ts`**

Create `packages/media-scanner/src/interfaces.ts`:
```typescript
import type {
  MediaAsset,
  MediaKind,
  ScanProgressEvent,
  VideoShot,
  VisualAnalysis,
} from '@kore/contracts';

export interface VisionAnalyzer {
  analyzeShot(input: {
    keyframePath: string;
    relativePath: string;
    folderTags: string[];
  }): Promise<VisualAnalysis>;
}

export interface EmbeddingGenerator {
  embed(text: string): Promise<Float32Array>;
}

export interface ShotSearchQuery {
  scanRoot?: string;
  queryText?: string;
  queryEmbedding?: Float32Array;
  teamName?: string;
  gear?: string;
  kind?: MediaKind;
  minActionScore?: number;
  limit?: number;
}

export interface ShotSearchResult {
  shot: VideoShot;
  asset: MediaAsset;
  score: number;
}

export interface ScanOptions {
  vision?: VisionAnalyzer;
  embeddings?: EmbeddingGenerator;
  concurrency?: number;
  forceRescan?: boolean;
  onProgress?: (event: ScanProgressEvent) => void;
}

export interface ScanSummary {
  scanRoot: string;
  totalDiscovered: number;
  indexedAssets: number;
  skippedCachedAssets: number;
  totalShotsIndexed: number;
  warnings: Array<{ filePath: string; error: string }>;
}
```

Create `packages/media-scanner/src/sqlite-store.ts`:
```typescript
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import {
  ContentSuggestionSchema,
  MediaAssetSchema,
  TimelinePlanSchema,
  VideoShotSchema,
  VisualAnalysisSchema,
  type ContentSuggestion,
  type MediaAsset,
  type TimelinePlan,
  type VideoShot,
} from '@kore/contracts';
import type { ShotSearchQuery, ShotSearchResult } from './interfaces.js';

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length || a.length === 0) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i]!;
    const vb = b[i]!;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export class MediaSqliteStore {
  private readonly db: Database.Database;

  constructor(dbPath: string) {
    mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS assets (
        id TEXT PRIMARY KEY,
        scan_root TEXT NOT NULL,
        file_path TEXT NOT NULL UNIQUE,
        relative_path TEXT NOT NULL,
        folder_tags_json TEXT NOT NULL,
        kind TEXT NOT NULL,
        fingerprint TEXT NOT NULL,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        aspect_ratio REAL NOT NULL,
        duration_sec REAL NOT NULL,
        fps REAL,
        video_codec TEXT,
        has_audio INTEGER NOT NULL,
        audio_peaks_json TEXT NOT NULL,
        analysis_complete INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        indexed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS shots (
        id TEXT PRIMARY KEY,
        asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
        shot_index INTEGER NOT NULL,
        start_sec REAL NOT NULL,
        end_sec REAL NOT NULL,
        duration_sec REAL NOT NULL,
        keyframe_path TEXT NOT NULL,
        analysis_json TEXT
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS shots_fts USING fts5(
        shot_id UNINDEXED,
        searchable_text
      );

      CREATE TABLE IF NOT EXISTS shot_embeddings (
        shot_id TEXT PRIMARY KEY REFERENCES shots(id) ON DELETE CASCADE,
        vector_blob BLOB NOT NULL,
        dimensions INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS pattern_suggestions (
        id TEXT PRIMARY KEY,
        scan_root TEXT NOT NULL,
        suggestion_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS saved_plans (
        id TEXT PRIMARY KEY,
        plan_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  isAssetUpToDate(filePath: string, fingerprint: string, requireAnalysis: boolean): boolean {
    const row = this.db
      .prepare(
        'SELECT fingerprint, analysis_complete FROM assets WHERE file_path = ?'
      )
      .get(filePath) as { fingerprint: string; analysis_complete: number } | undefined;

    if (!row || row.fingerprint !== fingerprint) {
      return false;
    }
    return requireAnalysis ? row.analysis_complete === 1 : true;
  }

  upsertAssetWithShots(
    scanRoot: string,
    asset: MediaAsset,
    shots: VideoShot[],
    embeddingsByShotId: Map<string, Float32Array>,
    analysisComplete: boolean
  ): void {
    const tx = this.db.transaction(() => {
      const existingShotIds = this.db
        .prepare('SELECT id FROM shots WHERE asset_id = ?')
        .all(asset.id) as Array<{ id: string }>;
      for (const s of existingShotIds) {
        this.db.prepare('DELETE FROM shots_fts WHERE shot_id = ?').run(s.id);
      }
      this.db.prepare('DELETE FROM shots WHERE asset_id = ?').run(asset.id);

      this.db
        .prepare(
          `INSERT INTO assets (
            id, scan_root, file_path, relative_path, folder_tags_json, kind, fingerprint,
            width, height, aspect_ratio, duration_sec, fps, video_codec, has_audio,
            audio_peaks_json, analysis_complete, created_at, indexed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            scan_root = excluded.scan_root,
            file_path = excluded.file_path,
            relative_path = excluded.relative_path,
            folder_tags_json = excluded.folder_tags_json,
            kind = excluded.kind,
            fingerprint = excluded.fingerprint,
            width = excluded.width,
            height = excluded.height,
            aspect_ratio = excluded.aspect_ratio,
            duration_sec = excluded.duration_sec,
            fps = excluded.fps,
            video_codec = excluded.video_codec,
            has_audio = excluded.has_audio,
            audio_peaks_json = excluded.audio_peaks_json,
            analysis_complete = excluded.analysis_complete,
            indexed_at = excluded.indexed_at`
        )
        .run(
          asset.id,
          scanRoot,
          asset.filePath,
          asset.relativePath,
          JSON.stringify(asset.folderTags),
          asset.kind,
          asset.fingerprint,
          asset.width,
          asset.height,
          asset.aspectRatio,
          asset.durationSec,
          asset.fps,
          asset.videoCodec,
          asset.hasAudio ? 1 : 0,
          JSON.stringify(asset.audioPeaksSec),
          analysisComplete ? 1 : 0,
          asset.createdAt,
          asset.indexedAt
        );

      for (const shot of shots) {
        this.db
          .prepare(
            `INSERT INTO shots (
              id, asset_id, shot_index, start_sec, end_sec, duration_sec, keyframe_path, analysis_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            shot.id,
            shot.assetId,
            shot.shotIndex,
            shot.startSec,
            shot.endSec,
            shot.durationSec,
            shot.keyframePath,
            shot.analysis ? JSON.stringify(shot.analysis) : null
          );

        const searchableParts = [
          asset.relativePath,
          ...asset.folderTags,
          shot.analysis?.teamName ?? '',
          shot.analysis?.caption ?? '',
          ...(shot.analysis?.subjects ?? []),
          ...(shot.analysis?.detectedGear ?? []),
          shot.analysis?.shotFraming ?? '',
        ].filter(Boolean);

        this.db
          .prepare('INSERT INTO shots_fts (shot_id, searchable_text) VALUES (?, ?)')
          .run(shot.id, searchableParts.join(' '));

        const vec = embeddingsByShotId.get(shot.id);
        if (vec && vec.length > 0) {
          const buf = Buffer.from(vec.buffer, vec.byteOffset, vec.byteLength);
          this.db
            .prepare(
              'INSERT INTO shot_embeddings (shot_id, vector_blob, dimensions) VALUES (?, ?, ?)'
            )
            .run(shot.id, buf, vec.length);
        }
      }
    });

    tx();
  }

  private hydrateAsset(row: Record<string, unknown>): MediaAsset {
    return MediaAssetSchema.parse({
      id: row.id,
      filePath: row.file_path,
      relativePath: row.relative_path,
      folderTags: JSON.parse(String(row.folder_tags_json)),
      kind: row.kind,
      fingerprint: row.fingerprint,
      width: row.width,
      height: row.height,
      aspectRatio: row.aspect_ratio,
      durationSec: row.duration_sec,
      fps: row.fps ?? null,
      videoCodec: row.video_codec ?? null,
      hasAudio: Number(row.has_audio) === 1,
      audioPeaksSec: JSON.parse(String(row.audio_peaks_json)),
      createdAt: row.created_at,
      indexedAt: row.indexed_at,
    });
  }

  private hydrateShot(row: Record<string, unknown>): VideoShot {
    return VideoShotSchema.parse({
      id: row.id,
      assetId: row.asset_id,
      shotIndex: row.shot_index,
      startSec: row.start_sec,
      endSec: row.end_sec,
      durationSec: row.duration_sec,
      keyframePath: row.keyframe_path,
      analysis: row.analysis_json
        ? VisualAnalysisSchema.parse(JSON.parse(String(row.analysis_json)))
        : null,
    });
  }

  listAssets(scanRoot?: string): MediaAsset[] {
    const rows = scanRoot
      ? (this.db
          .prepare('SELECT * FROM assets WHERE scan_root = ? ORDER BY relative_path ASC')
          .all(path.resolve(scanRoot)) as Array<Record<string, unknown>>)
      : (this.db
          .prepare('SELECT * FROM assets ORDER BY relative_path ASC')
          .all() as Array<Record<string, unknown>>);
    return rows.map((r) => this.hydrateAsset(r));
  }

  getAssetById(assetId: string): MediaAsset | null {
    const row = this.db.prepare('SELECT * FROM assets WHERE id = ?').get(assetId) as
      | Record<string, unknown>
      | undefined;
    return row ? this.hydrateAsset(row) : null;
  }

  getShotById(shotId: string): { shot: VideoShot; asset: MediaAsset } | null {
    const shotRow = this.db.prepare('SELECT * FROM shots WHERE id = ?').get(shotId) as
      | Record<string, unknown>
      | undefined;
    if (!shotRow) {
      return null;
    }
    const shot = this.hydrateShot(shotRow);
    const asset = this.getAssetById(shot.assetId);
    return asset ? { shot, asset } : null;
  }

  listShotsForAsset(assetId: string): VideoShot[] {
    const rows = this.db
      .prepare('SELECT * FROM shots WHERE asset_id = ? ORDER BY shot_index ASC')
      .all(assetId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.hydrateShot(r));
  }

  listAllShotsWithAssets(scanRoot?: string): Array<{ shot: VideoShot; asset: MediaAsset }> {
    const assets = this.listAssets(scanRoot);
    const assetMap = new Map(assets.map((a) => [a.id, a]));
    if (assetMap.size === 0) {
      return [];
    }
    const rows = this.db
      .prepare('SELECT * FROM shots ORDER BY asset_id ASC, shot_index ASC')
      .all() as Array<Record<string, unknown>>;
    const out: Array<{ shot: VideoShot; asset: MediaAsset }> = [];
    for (const r of rows) {
      const shot = this.hydrateShot(r);
      const asset = assetMap.get(shot.assetId);
      if (asset) {
        out.push({ shot, asset });
      }
    }
    return out;
  }

  searchShots(query: ShotSearchQuery): ShotSearchResult[] {
    const candidates = this.listAllShotsWithAssets(query.scanRoot);
    const ftsMatches = new Set<string>();

    if (query.queryText && query.queryText.trim().length > 0) {
      const sanitized = query.queryText
        .replace(/[^a-zA-Z0-9\s]/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((token) => `"${token}"*`)
        .join(' OR ');

      if (sanitized.length > 0) {
        const rows = this.db
          .prepare('SELECT shot_id FROM shots_fts WHERE shots_fts MATCH ?')
          .all(sanitized) as Array<{ shot_id: string }>;
        for (const r of rows) {
          ftsMatches.add(r.shot_id);
        }
      }
    }

    const vectorMap = new Map<string, Float32Array>();
    if (query.queryEmbedding) {
      const embRows = this.db
        .prepare('SELECT shot_id, vector_blob, dimensions FROM shot_embeddings')
        .all() as Array<{ shot_id: string; vector_blob: Buffer; dimensions: number }>;
      for (const r of embRows) {
        const copy = new Uint8Array(r.vector_blob).slice();
        vectorMap.set(
          r.shot_id,
          new Float32Array(copy.buffer, copy.byteOffset, r.dimensions)
        );
      }
    }

    const scored: ShotSearchResult[] = [];
    for (const { shot, asset } of candidates) {
      if (query.kind && asset.kind !== query.kind) {
        continue;
      }
      if (query.minActionScore !== undefined) {
        const action = shot.analysis?.actionScore ?? 5;
        if (action < query.minActionScore) {
          continue;
        }
      }
      if (query.teamName) {
        const needle = query.teamName.toLowerCase();
        const folderHit = asset.folderTags.some((t) => t.toLowerCase().includes(needle));
        const analysisHit = shot.analysis?.teamName?.toLowerCase().includes(needle) ?? false;
        if (!folderHit && !analysisHit) {
          continue;
        }
      }
      if (query.gear) {
        const gearNeedle = query.gear.toLowerCase();
        const gearHit =
          shot.analysis?.detectedGear.some((g) => g.toLowerCase().includes(gearNeedle)) ?? false;
        const folderGearHit = asset.folderTags.some((t) => t.toLowerCase().includes(gearNeedle));
        if (!gearHit && !folderGearHit) {
          continue;
        }
      }

      let score = (shot.analysis?.actionScore ?? 5) * 0.05;
      if (ftsMatches.has(shot.id)) {
        score += 0.55;
      }
      if (query.queryEmbedding) {
        const vec = vectorMap.get(shot.id);
        if (vec) {
          score += Math.max(0, cosineSimilarity(query.queryEmbedding, vec)) * 0.45;
        }
      }

      if (query.queryText && !query.queryEmbedding && !ftsMatches.has(shot.id)) {
        continue;
      }

      scored.push({ shot, asset, score: Number(score.toFixed(4)) });
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, query.limit ?? 25);
  }

  saveSuggestions(scanRoot: string, suggestions: ContentSuggestion[]): void {
    const resolved = path.resolve(scanRoot);
    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM pattern_suggestions WHERE scan_root = ?').run(resolved);
      for (const s of suggestions) {
        this.db
          .prepare(
            'INSERT INTO pattern_suggestions (id, scan_root, suggestion_json, created_at) VALUES (?, ?, ?, ?)'
          )
          .run(s.id, resolved, JSON.stringify(s), now);
      }
    });
    tx();
  }

  listSuggestions(scanRoot?: string): ContentSuggestion[] {
    const rows = scanRoot
      ? (this.db
          .prepare('SELECT suggestion_json FROM pattern_suggestions WHERE scan_root = ?')
          .all(path.resolve(scanRoot)) as Array<{ suggestion_json: string }>)
      : (this.db
          .prepare('SELECT suggestion_json FROM pattern_suggestions')
          .all() as Array<{ suggestion_json: string }>);
    return rows.map((r) => ContentSuggestionSchema.parse(JSON.parse(r.suggestion_json)));
  }

  savePlan(plan: TimelinePlan): void {
    this.db
      .prepare(
        `INSERT INTO saved_plans (id, plan_json, created_at) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET plan_json = excluded.plan_json`
      )
      .run(plan.id, JSON.stringify(plan), plan.createdAt);
  }

  getPlan(planId: string): TimelinePlan | null {
    const row = this.db
      .prepare('SELECT plan_json FROM saved_plans WHERE id = ?')
      .get(planId) as { plan_json: string } | undefined;
    return row ? TimelinePlanSchema.parse(JSON.parse(row.plan_json)) : null;
  }

  close(): void {
    this.db.close();
  }
}
```

Create `packages/media-scanner/src/scanner.ts`:
```typescript
import { createHash } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { MediaAsset, MediaKind, VideoShot } from '@kore/contracts';
import { ensureMediaBinaries, probeMediaFile } from './ffprobe-parser.js';
import type { ScanOptions, ScanSummary } from './interfaces.js';
import { extractImagePreview, extractVideoShotsAndPeaks } from './scene-audio-parser.js';
import type { MediaSqliteStore } from './sqlite-store.js';

const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.m4v']);
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

function classifyExtension(filePath: string): MediaKind | null {
  const ext = path.extname(filePath).toLowerCase();
  if (VIDEO_EXTENSIONS.has(ext)) {
    return 'video';
  }
  if (IMAGE_EXTENSIONS.has(ext)) {
    return 'image';
  }
  return null;
}

function hashAssetId(normalizedPath: string): string {
  return createHash('sha256').update(normalizedPath).digest('hex').slice(0, 16);
}

async function crawlMediaFiles(dirPath: string): Promise<Array<{ filePath: string; kind: MediaKind }>> {
  const entries = await readdir(dirPath, { withFileTypes: true });
  const collected: Array<{ filePath: string; kind: MediaKind }> = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.')) {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const nested = await crawlMediaFiles(fullPath);
      collected.push(...nested);
    } else if (entry.isFile()) {
      const kind = classifyExtension(fullPath);
      if (kind) {
        collected.push({ filePath: fullPath, kind });
      }
    }
  }

  return collected.sort((a, b) => a.filePath.localeCompare(b.filePath));
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>
): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.max(1, concurrency) }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      await worker(items[idx]!, idx);
    }
  });
  await Promise.all(runners);
}

export class MediaScanner {
  private readonly store: MediaSqliteStore;
  private readonly keyframeDir: string;

  constructor(config: { store: MediaSqliteStore; dataDir: string }) {
    this.store = config.store;
    this.keyframeDir = path.join(config.dataDir, 'cache', 'keyframes');
  }

  async scanDirectory(rootDir: string, options: ScanOptions = {}): Promise<ScanSummary> {
    await ensureMediaBinaries();
    const resolvedRoot = path.resolve(rootDir);
    const files = await crawlMediaFiles(resolvedRoot);

    options.onProgress?.({
      stage: 'discovered',
      message: `Discovered ${files.length} media files in ${resolvedRoot}`,
      processedFiles: 0,
      totalFiles: files.length,
    });

    let indexedAssets = 0;
    let skippedCachedAssets = 0;
    let totalShotsIndexed = 0;
    let processedFiles = 0;
    const warnings: Array<{ filePath: string; error: string }> = [];
    const concurrency = options.concurrency ?? 2;

    await runWithConcurrency(files, concurrency, async ({ filePath, kind }) => {
      try {
        const fileStat = await stat(filePath);
        const fingerprint = `${fileStat.size}:${Math.trunc(fileStat.mtimeMs)}`;
        const requireAnalysis = Boolean(options.vision);

        if (
          !options.forceRescan &&
          this.store.isAssetUpToDate(filePath, fingerprint, requireAnalysis)
        ) {
          skippedCachedAssets += 1;
          processedFiles += 1;
          options.onProgress?.({
            stage: 'skipped_cached',
            message: `Skipped cached ${path.basename(filePath)}`,
            processedFiles,
            totalFiles: files.length,
            filePath,
          });
          return;
        }

        const relativePath = path.relative(resolvedRoot, filePath);
        const dirRel = path.dirname(relativePath);
        const folderTags =
          dirRel === '.' ? [] : dirRel.split(path.sep).filter((part) => part.length > 0);
        const assetId = hashAssetId(filePath);

        options.onProgress?.({
          stage: 'probing',
          message: `Probing ${relativePath}`,
          processedFiles,
          totalFiles: files.length,
          filePath,
        });

        const probe = await probeMediaFile(filePath, kind);
        let shots: VideoShot[] = [];
        let audioPeaksSec: number[] = [];

        options.onProgress?.({
          stage: 'extracting_shots',
          message: `Extracting keyframes/shots for ${relativePath}`,
          processedFiles,
          totalFiles: files.length,
          filePath,
        });

        if (kind === 'video') {
          const extracted = await extractVideoShotsAndPeaks(
            filePath,
            assetId,
            probe.durationSec,
            probe.hasAudio,
            this.keyframeDir
          );
          audioPeaksSec = extracted.audioPeaksSec;
          shots = extracted.shots.map((win) => ({
            id: `${assetId}_s${win.shotIndex}`,
            assetId,
            shotIndex: win.shotIndex,
            startSec: win.startSec,
            endSec: win.endSec,
            durationSec: win.durationSec,
            keyframePath: win.keyframePath,
            analysis: null,
          }));
        } else {
          const shotId = `${assetId}_s0`;
          const keyframePath = await extractImagePreview(filePath, shotId, this.keyframeDir);
          shots = [
            {
              id: shotId,
              assetId,
              shotIndex: 0,
              startSec: 0,
              endSec: 0,
              durationSec: 0,
              keyframePath,
              analysis: null,
            },
          ];
        }

        const embeddingsByShotId = new Map<string, Float32Array>();

        if (options.vision) {
          options.onProgress?.({
            stage: 'analyzing_vision',
            message: `Analyzing ${shots.length} shot(s) in ${relativePath}`,
            processedFiles,
            totalFiles: files.length,
            filePath,
          });

          for (const shot of shots) {
            const analysis = await options.vision.analyzeShot({
              keyframePath: shot.keyframePath,
              relativePath,
              folderTags,
            });
            shot.analysis = analysis;

            if (options.embeddings) {
              const docText = [
                relativePath,
                ...folderTags,
                analysis.teamName ?? '',
                analysis.caption,
                ...analysis.subjects,
                ...analysis.detectedGear,
                analysis.shotFraming,
              ]
                .filter(Boolean)
                .join(' ');
              const vec = await options.embeddings.embed(docText);
              embeddingsByShotId.set(shot.id, vec);
            }
          }
        } else if (options.embeddings) {
          options.onProgress?.({
            stage: 'embedding',
            message: `Embedding metadata for ${relativePath}`,
            processedFiles,
            totalFiles: files.length,
            filePath,
          });
          for (const shot of shots) {
            const vec = await options.embeddings.embed([relativePath, ...folderTags].join(' '));
            embeddingsByShotId.set(shot.id, vec);
          }
        }

        const nowIso = new Date().toISOString();
        const asset: MediaAsset = {
          id: assetId,
          filePath,
          relativePath,
          folderTags,
          kind,
          fingerprint,
          width: probe.width,
          height: probe.height,
          aspectRatio: Number((probe.width / probe.height).toFixed(4)),
          durationSec: probe.durationSec,
          fps: probe.fps,
          videoCodec: probe.videoCodec,
          hasAudio: probe.hasAudio,
          audioPeaksSec,
          createdAt: fileStat.birthtime.toISOString(),
          indexedAt: nowIso,
        };

        this.store.upsertAssetWithShots(
          resolvedRoot,
          asset,
          shots,
          embeddingsByShotId,
          Boolean(options.vision)
        );

        indexedAssets += 1;
        totalShotsIndexed += shots.length;
        processedFiles += 1;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        warnings.push({ filePath, error: message });
        processedFiles += 1;
        options.onProgress?.({
          stage: 'warning',
          message: `Warning on ${path.basename(filePath)}: ${message}`,
          processedFiles,
          totalFiles: files.length,
          filePath,
        });
      }
    });

    options.onProgress?.({
      stage: 'completed',
      message: `Scan finished: ${indexedAssets} indexed, ${skippedCachedAssets} cached, ${warnings.length} warnings`,
      processedFiles,
      totalFiles: files.length,
    });

    return {
      scanRoot: resolvedRoot,
      totalDiscovered: files.length,
      indexedAssets,
      skippedCachedAssets,
      totalShotsIndexed,
      warnings,
    };
  }
}
```

Create `packages/media-scanner/src/index.ts`:
```typescript
export * from './ffprobe-parser.js';
export * from './interfaces.js';
export * from './scanner.js';
export * from './scene-audio-parser.js';
export * from './sqlite-store.js';
```

- [ ] **Step 4: Run scanner tests and commit**

Run: `npx vitest run packages/media-scanner/tests/scanner.test.ts`
Expected: PASS (1 integration test passing).

```bash
git add packages/media-scanner
git commit -m "feat(media-scanner): implement SQLite hybrid FTS5/vector store and incremental MediaScanner"
```

---

### Task 4: Swappable AI Model Registry & Local-Model Resilience (`@kore/ai-brain` Part 1)

**Files:**
- Create: `packages/ai-brain/package.json`
- Create: `packages/ai-brain/tsconfig.json`
- Create: `packages/ai-brain/src/json-resilience.ts`
- Create: `packages/ai-brain/src/model-registry.ts`
- Test: `packages/ai-brain/tests/model-registry.test.ts`

**Interfaces:**
- Consumes: `@kore/contracts`, `@kore/media-scanner` (`VisionAnalyzer`, `EmbeddingGenerator`), `ai`, `@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/google`, `@ai-sdk/openai-compatible`
- Produces:
  - `extractJsonPayload(raw: string): string`
  - `parseWithZodRepair<T>(schema: ZodType<T>, rawText: string, repairFn?: (zodIssueSummary: string) => Promise<string>): Promise<T>`
  - `parseReActEnvelope(rawText: string): { kind: 'tool_call'; tool: string; args: Record<string, unknown> } | { kind: 'final'; data: unknown } | null`
  - `classifyModelCapabilities(modelId: string): { vision: boolean; toolCalling: boolean; embeddings: boolean }`
  - `ModelRegistry` (auto-discovers LM Studio `/v1/models` + configured cloud models, hot-swaps `ModelRoleConfig`, resolves `LanguageModelV1`, and provides `createVisionAnalyzer()` and `createEmbeddingGenerator()`)

- [ ] **Step 1: Create `@kore/ai-brain` package manifest and write failing tests**

Create `packages/ai-brain/package.json`:
```json
{
  "name": "@kore/ai-brain",
  "version": "0.1.0",
  "type": "module",
  "main": "./src/index.ts",
  "exports": {
    ".": "./src/index.ts"
  },
  "dependencies": {
    "@ai-sdk/anthropic": "^1.1.6",
    "@ai-sdk/google": "^1.1.9",
    "@ai-sdk/openai": "^1.1.9",
    "@ai-sdk/openai-compatible": "^0.1.9",
    "@kore/contracts": "*",
    "@kore/media-scanner": "*",
    "ai": "^4.1.16",
    "zod": "^3.24.1"
  }
}
```

Create `packages/ai-brain/tsconfig.json`:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "noEmit": true
  },
  "include": ["src/**/*.ts", "tests/**/*.ts"]
}
```

Run: `npm install`

Create `packages/ai-brain/tests/model-registry.test.ts`:
```typescript
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  classifyModelCapabilities,
  extractJsonPayload,
  parseReActEnvelope,
  parseWithZodRepair,
} from '../src/json-resilience.js';
import { deterministicFallbackEmbedding, ModelRegistry } from '../src/model-registry.js';

describe('json-resilience & ModelRegistry', () => {
  it('extracts fenced JSON with trailing commas and performs 1-turn Zod repair when needed', async () => {
    const TestSchema = z.object({
      headline: z.string(),
      actionScore: z.number().int().min(1).max(10),
    });

    const cleanRaw = 'Here is your output:\n```json\n{"headline": "Heat Win", "actionScore": 9,}\n```';
    expect(JSON.parse(extractJsonPayload(cleanRaw))).toEqual({
      headline: 'Heat Win',
      actionScore: 9,
    });

    const brokenRaw = '{"headline": "Heat Win", "actionScore": 99}';
    const repairSpy = vi.fn(async () => '{"headline": "Heat Win", "actionScore": 10}');
    const repaired = await parseWithZodRepair(TestSchema, brokenRaw, repairSpy);
    expect(repaired.actionScore).toBe(10);
    expect(repairSpy).toHaveBeenCalledTimes(1);
  });

  it('parses ReAct tool-call envelopes emitted by local models', () => {
    const raw = 'Thinking...\n```json\n{"tool": "web_search", "args": {"query": "NXL World Cup 2026"}}\n```';
    expect(parseReActEnvelope(raw)).toEqual({
      kind: 'tool_call',
      tool: 'web_search',
      args: { query: 'NXL World Cup 2026' },
    });
  });

  it('discovers LM Studio models, classifies VL & embedding models, and supports role hot-swapping', async () => {
    expect(classifyModelCapabilities('nvidia/nemotron-3.5-super-vl').vision).toBe(true);
    expect(classifyModelCapabilities('gemma-4-31b-it-qat').vision).toBe(true);
    expect(classifyModelCapabilities('text-embedding-nomic-embed-text-v1.5').embeddings).toBe(true);

    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        data: [
          { id: 'nvidia/nemotron-3.5-super-vl' },
          { id: 'openai/gpt-oss-120b' },
          { id: 'text-embedding-nomic-embed-text-v1.5' },
        ],
      }),
    })) as unknown as typeof fetch;

    const registry = new ModelRegistry({
      env: { OPENAI_API_KEY: 'sk-test-key' },
      fetchImpl: mockFetch,
    });

    const models = await registry.discoverModels();
    expect(models.some((m) => m.provider === 'lmstudio' && m.modelId === 'nvidia/nemotron-3.5-super-vl')).toBe(true);
    expect(models.some((m) => m.provider === 'openai' && m.modelId === 'gpt-4.1')).toBe(true);

    expect(registry.getRoles().vision.modelId).toBe('nvidia/nemotron-3.5-super-vl');
    expect(registry.getRoles().embeddings.modelId).toBe('text-embedding-nomic-embed-text-v1.5');

    registry.updateRoles({
      director: { provider: 'openai', modelId: 'gpt-4.1', temperature: 0.2 },
    });
    expect(registry.getRoles().director).toEqual({
      provider: 'openai',
      modelId: 'gpt-4.1',
      temperature: 0.2,
    });

    const vec = deterministicFallbackEmbedding('JT Proflex goggles Houston Heat');
    expect(vec).toHaveLength(64);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/ai-brain/tests/model-registry.test.ts`
Expected: FAIL with cannot find module `../src/json-resilience.js`.

- [ ] **Step 3: Implement `json-resilience.ts` and `model-registry.ts`**

Create `packages/ai-brain/src/json-resilience.ts`:
```typescript
import type { ZodType } from 'zod';
import type { ModelCapabilities } from '@kore/contracts';

/**
 * Classifies capabilities for LM Studio / OpenRouter model IDs.
 */
export function classifyModelCapabilities(modelId: string): ModelCapabilities {
  const lower = modelId.toLowerCase();
  const isEmbedding = lower.includes('embed') || lower.includes('nomic') || lower.includes('bge-');
  const isImageGenOnly = lower.startsWith('flux') || lower.includes('stable-diffusion');
  const isVision =
    !isEmbedding &&
    !isImageGenOnly &&
    (lower.includes('-vl') ||
      lower.includes('vision') ||
      lower.includes('gemma-4') ||
      lower.includes('gemma-3') ||
      lower.includes('pixtral') ||
      lower.includes('llava') ||
      lower.includes('gpt-4o') ||
      lower.includes('gpt-4.1') ||
      lower.includes('claude-3') ||
      lower.includes('claude-sonnet-4') ||
      lower.includes('gemini-'));

  return {
    vision: isVision,
    toolCalling: !isEmbedding && !isImageGenOnly,
    embeddings: isEmbedding,
  };
}

/**
 * Extracts a JSON object or array from LLM output, stripping markdown fences,
 * <think>...</think> blocks, and trailing commas.
 */
export function extractJsonPayload(raw: string): string {
  const strippedThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

  const fenceMatch = strippedThink.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1]!.trim() : strippedThink;

  const firstObj = candidate.indexOf('{');
  const firstArr = candidate.indexOf('[');
  let start = -1;
  if (firstObj !== -1 && firstArr !== -1) {
    start = Math.min(firstObj, firstArr);
  } else {
    start = Math.max(firstObj, firstArr);
  }

  if (start === -1) {
    return candidate;
  }

  const openChar = candidate[start];
  const closeChar = openChar === '[' ? ']' : '}';
  const end = candidate.lastIndexOf(closeChar);
  const sliced = end > start ? candidate.slice(start, end + 1) : candidate.slice(start);

  // Remove trailing commas before closing braces/brackets
  return sliced.replace(/,\s*([}\]])/g, '$1');
}

export async function parseWithZodRepair<T>(
  schema: ZodType<T>,
  rawText: string,
  repairFn?: (zodIssueSummary: string) => Promise<string>
): Promise<T> {
  const tryParse = (input: string): { ok: true; data: T } | { ok: false; error: string } => {
    try {
      const jsonStr = extractJsonPayload(input);
      const parsedJson = JSON.parse(jsonStr) as unknown;
      const result = schema.safeParse(parsedJson);
      if (result.success) {
        return { ok: true, data: result.data };
      }
      const issues = result.error.issues
        .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
        .join('; ');
      return { ok: false, error: issues };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  };

  const firstAttempt = tryParse(rawText);
  if (firstAttempt.ok) {
    return firstAttempt.data;
  }

  if (!repairFn) {
    throw new Error(`Structured JSON validation failed: ${firstAttempt.error}`);
  }

  const repairedRaw = await repairFn(firstAttempt.error);
  const secondAttempt = tryParse(repairedRaw);
  if (secondAttempt.ok) {
    return secondAttempt.data;
  }

  throw new Error(`Structured JSON validation failed after repair: ${secondAttempt.error}`);
}

export type ReActStep =
  | { kind: 'tool_call'; tool: string; args: Record<string, unknown> }
  | { kind: 'final'; data: unknown };

export function parseReActEnvelope(rawText: string): ReActStep | null {
  try {
    const extracted = extractJsonPayload(rawText);
    const parsed = JSON.parse(extracted) as Record<string, unknown>;
    if (typeof parsed.tool === 'string' && parsed.tool.length > 0) {
      const args =
        parsed.args && typeof parsed.args === 'object' && !Array.isArray(parsed.args)
          ? (parsed.args as Record<string, unknown>)
          : {};
      return { kind: 'tool_call', tool: parsed.tool, args };
    }
    if ('finalPlan' in parsed) {
      return { kind: 'final', data: parsed.finalPlan };
    }
    return { kind: 'final', data: parsed };
  } catch {
    return null;
  }
}
```

Create `packages/ai-brain/src/model-registry.ts`:
```typescript
import { readFile } from 'node:fs/promises';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { embed, generateText, type LanguageModelV1 } from 'ai';
import {
  assertNever,
  VisualAnalysisSchema,
  type ModelDescriptor,
  type ModelRoleConfig,
  type ProviderId,
  type RoleTarget,
} from '@kore/contracts';
import type { EmbeddingGenerator, VisionAnalyzer } from '@kore/media-scanner';
import { classifyModelCapabilities, parseWithZodRepair } from './json-resilience.js';

export function deterministicFallbackEmbedding(text: string, dims = 64): Float32Array {
  const vec = new Float32Array(dims);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (const tok of tokens) {
    let hash = 2166136261;
    for (let i = 0; i < tok.length; i += 1) {
      hash ^= tok.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const idx = Math.abs(hash) % dims;
    const sign = (hash & 1) === 0 ? 1 : -1;
    vec[idx] = (vec[idx] ?? 0) + sign;
  }

  let norm = 0;
  for (let i = 0; i < dims; i += 1) {
    norm += vec[i]! * vec[i]!;
  }
  const mag = Math.sqrt(norm);
  if (mag > 0) {
    for (let i = 0; i < dims; i += 1) {
      vec[i] = vec[i]! / mag;
    }
  }
  return vec;
}

export interface ModelRegistryOptions {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  initialRoles?: Partial<ModelRoleConfig>;
}

export class ModelRegistry {
  private readonly env: Record<string, string | undefined>;
  private readonly fetchImpl: typeof fetch;
  private roles: ModelRoleConfig;
  private cachedModels: ModelDescriptor[] = [];
  private rolesAutoBootstrapped = false;

  constructor(options: ModelRegistryOptions = {}) {
    this.env = options.env ?? process.env;
    this.fetchImpl = options.fetchImpl ?? fetch;
    const baseUrl =
      options.initialRoles?.lmStudioBaseUrl ??
      this.env.LM_STUDIO_BASE_URL ??
      'http://localhost:1234/v1';

    this.roles = {
      lmStudioBaseUrl: baseUrl,
      vision: options.initialRoles?.vision ?? {
        provider: 'lmstudio',
        modelId: 'nvidia/nemotron-3.5-super-vl',
      },
      embeddings: options.initialRoles?.embeddings ?? {
        provider: 'lmstudio',
        modelId: 'text-embedding-nomic-embed-text-v1.5',
      },
      director: options.initialRoles?.director ?? {
        provider: 'lmstudio',
        modelId: 'openai/gpt-oss-120b',
        temperature: 0.3,
      },
    };
    if (options.initialRoles?.vision || options.initialRoles?.director) {
      this.rolesAutoBootstrapped = true;
    }
  }

  getRoles(): ModelRoleConfig {
    return structuredClone(this.roles);
  }

  updateRoles(patch: Partial<ModelRoleConfig>): ModelRoleConfig {
    this.roles = {
      ...this.roles,
      ...patch,
    };
    this.rolesAutoBootstrapped = true;
    return this.getRoles();
  }

  async discoverModels(): Promise<ModelDescriptor[]> {
    const discovered: ModelDescriptor[] = [];

    // 1. Live LM Studio discovery
    try {
      const response = await this.fetchImpl(`${this.roles.lmStudioBaseUrl}/models`, {
        signal: AbortSignal.timeout(2500),
      });
      if (response.ok) {
        const body = (await response.json()) as { data?: Array<{ id: string }> };
        for (const item of body.data ?? []) {
          discovered.push({
            provider: 'lmstudio',
            modelId: item.id,
            displayName: `LM Studio · ${item.id}`,
            capabilities: classifyModelCapabilities(item.id),
          });
        }
      }
    } catch {
      // LM Studio offline — continue with cloud providers
    }

    // 2. Commercial cloud providers when keys are present
    if (this.env.OPENAI_API_KEY) {
      discovered.push(
        {
          provider: 'openai',
          modelId: 'gpt-4.1',
          displayName: 'OpenAI · GPT-4.1',
          capabilities: { vision: true, toolCalling: true, embeddings: false },
        },
        {
          provider: 'openai',
          modelId: 'gpt-4.1-mini',
          displayName: 'OpenAI · GPT-4.1 Mini',
          capabilities: { vision: true, toolCalling: true, embeddings: false },
        },
        {
          provider: 'openai',
          modelId: 'text-embedding-3-small',
          displayName: 'OpenAI · text-embedding-3-small',
          capabilities: { vision: false, toolCalling: false, embeddings: true },
        }
      );
    }

    if (this.env.ANTHROPIC_API_KEY) {
      discovered.push({
        provider: 'anthropic',
        modelId: 'claude-sonnet-4-5',
        displayName: 'Anthropic · Claude Sonnet 4.5',
        capabilities: { vision: true, toolCalling: true, embeddings: false },
      });
    }

    if (this.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      discovered.push(
        {
          provider: 'gemini',
          modelId: 'gemini-2.5-pro',
          displayName: 'Google · Gemini 2.5 Pro',
          capabilities: { vision: true, toolCalling: true, embeddings: false },
        },
        {
          provider: 'gemini',
          modelId: 'gemini-2.5-flash',
          displayName: 'Google · Gemini 2.5 Flash',
          capabilities: { vision: true, toolCalling: true, embeddings: false },
        }
      );
    }

    if (this.env.OPENROUTER_API_KEY) {
      discovered.push({
        provider: 'openrouter',
        modelId: 'anthropic/claude-sonnet-4.5',
        displayName: 'OpenRouter · Claude Sonnet 4.5',
        capabilities: { vision: true, toolCalling: true, embeddings: false },
      });
    }

    this.cachedModels = discovered;

    // Auto-select available models on first discovery if defaults aren't loaded
    if (!this.rolesAutoBootstrapped && discovered.length > 0) {
      const vl = discovered.find((m) => m.capabilities.vision);
      const emb = discovered.find((m) => m.capabilities.embeddings);
      const dir =
        discovered.find(
          (m) => m.capabilities.toolCalling && !m.capabilities.embeddings && m.modelId === this.roles.director.modelId
        ) ??
        discovered.find((m) => m.capabilities.toolCalling && !m.capabilities.embeddings);

      if (vl) {
        this.roles.vision = { provider: vl.provider, modelId: vl.modelId };
      }
      if (emb) {
        this.roles.embeddings = { provider: emb.provider, modelId: emb.modelId };
      }
      if (dir) {
        this.roles.director = {
          provider: dir.provider,
          modelId: dir.modelId,
          temperature: 0.3,
        };
      }
      this.rolesAutoBootstrapped = true;
    }

    return discovered;
  }

  getLanguageModel(target: RoleTarget): LanguageModelV1 {
    const provider: ProviderId = target.provider;
    switch (provider) {
      case 'lmstudio': {
        const lmstudio = createOpenAICompatible({
          name: 'lmstudio',
          baseURL: this.roles.lmStudioBaseUrl,
          apiKey: 'lm-studio',
        });
        return lmstudio.chatModel(target.modelId);
      }
      case 'openai': {
        const openai = createOpenAI({ apiKey: this.env.OPENAI_API_KEY });
        return openai(target.modelId);
      }
      case 'anthropic': {
        const anthropic = createAnthropic({ apiKey: this.env.ANTHROPIC_API_KEY });
        return anthropic(target.modelId);
      }
      case 'gemini': {
        const google = createGoogleGenerativeAI({
          apiKey: this.env.GOOGLE_GENERATIVE_AI_API_KEY,
        });
        return google(target.modelId);
      }
      case 'openrouter': {
        const openrouter = createOpenAICompatible({
          name: 'openrouter',
          baseURL: 'https://openrouter.ai/api/v1',
          apiKey: this.env.OPENROUTER_API_KEY ?? '',
        });
        return openrouter.chatModel(target.modelId);
      }
      default:
        return assertNever(provider);
    }
  }

  assertVisionModelCapable(): void {
    const active = this.roles.vision;
    const known = this.cachedModels.find(
      (m) => m.provider === active.provider && m.modelId === active.modelId
    );
    const caps = known?.capabilities ?? classifyModelCapabilities(active.modelId);
    if (!caps.vision) {
      const availableVl = this.cachedModels
        .filter((m) => m.capabilities.vision)
        .map((m) => `${m.provider}:${m.modelId}`);
      throw new Error(
        `Configured vision model "${active.provider}:${active.modelId}" does not appear to support image inputs. Available vision models: ${availableVl.join(', ') || 'none detected'}`
      );
    }
  }

  createVisionAnalyzer(): VisionAnalyzer {
    return {
      analyzeShot: async ({ keyframePath, relativePath, folderTags }) => {
        this.assertVisionModelCapable();
        const model = this.getLanguageModel(this.roles.vision);
        const imageBytes = await readFile(keyframePath);

        const prompt = [
          'Analyze this sports/event media frame and return ONLY a valid JSON object matching this exact structure:',
          '{',
          '  "caption": "1-2 sentence vivid visual description",',
          '  "teamName": "inferred team name or null",',
          '  "subjects": ["player diving", "bunker action"],',
          '  "detectedGear": ["JT Proflex goggles", "paintball marker", "jersey"],',
          '  "shotFraming": "extreme_closeup" | "closeup" | "medium" | "wide" | "crowd_or_venue",',
          '  "actionScore": 1-10 integer (10 = peak action/dive/celebration),',
          '  "dominantColors": ["#HEX"],',
          '  "qualityFlags": ["sharp", "vertical_native" | "horizontal_native"]',
          '}',
          `File relative path: "${relativePath}". Folder hierarchy tags: ${JSON.stringify(folderTags)}.`,
        ].join('\n');

        const result = await generateText({
          model,
          temperature: 0.1,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image', image: imageBytes, mimeType: 'image/jpeg' },
              ],
            },
          ],
        });

        return parseWithZodRepair(VisualAnalysisSchema, result.text, async (issues) => {
          const repairRes = await generateText({
            model,
            temperature: 0,
            prompt: `Fix this JSON so it satisfies these validation errors (${issues}). Return ONLY valid JSON:\n${result.text}`,
          });
          return repairRes.text;
        });
      },
    };
  }

  createEmbeddingGenerator(): EmbeddingGenerator {
    return {
      embed: async (text: string) => {
        const target = this.roles.embeddings;
        try {
          if (target.provider === 'lmstudio') {
            const lmstudio = createOpenAICompatible({
              name: 'lmstudio',
              baseURL: this.roles.lmStudioBaseUrl,
              apiKey: 'lm-studio',
            });
            const res = await embed({
              model: lmstudio.textEmbeddingModel(target.modelId),
              value: text,
            });
            return new Float32Array(res.embedding);
          }
          if (target.provider === 'openai' && this.env.OPENAI_API_KEY) {
            const openai = createOpenAI({ apiKey: this.env.OPENAI_API_KEY });
            const res = await embed({
              model: openai.embedding(target.modelId),
              value: text,
            });
            return new Float32Array(res.embedding);
          }
        } catch {
          // Graceful fallback to deterministic normalized token vector
        }
        return deterministicFallbackEmbedding(text);
      },
    };
  }
}
```

- [ ] **Step 4: Run tests and commit**

Run: `npx vitest run packages/ai-brain/tests/model-registry.test.ts`
Expected: PASS (3 tests passing).

```bash
git add packages/ai-brain package-lock.json
git commit -m "feat(ai-brain): implement swappable LM Studio + cloud ModelRegistry and JSON/ReAct resilience"
```

---

### Task 5: Pluggable Internet Search & Page Reader (`@kore/ai-brain` Part 2)

**Files:**
- Create: `packages/ai-brain/src/web-search.ts`
- Test: `packages/ai-brain/tests/web-search.test.ts`

**Interfaces:**
- Consumes: `fetch`
- Produces:
  - `WebSearchResult`: `{ title: string; url: string; snippet: string; sourceProvider: 'tavily' | 'brave' | 'exa' | 'duckduckgo' }`
  - `WebSearchResponse`: `{ results: WebSearchResult[]; offline?: boolean; warning?: string }`
  - `stripHtmlToReadableText(html: string, maxChars?: number): { title: string; text: string }`
  - `WebSearchService` (`search(query, maxResults?)`, `fetchPage(url, maxChars?)`)

- [ ] **Step 1: Write failing web search and HTML readability tests**

Create `packages/ai-brain/tests/web-search.test.ts`:
```typescript
import { describe, expect, it, vi } from 'vitest';
import { stripHtmlToReadableText, WebSearchService } from '../src/web-search.js';

describe('WebSearchService', () => {
  it('strips scripts/styles and extracts clean title + body text from HTML', () => {
    const html = `
      <html>
        <head><title>NXL World Cup 2026 Finals</title><style>.x{color:red}</style></head>
        <body>
          <script>alert(1)</script>
          <main><h1>Pro Champions</h1><p>Houston Heat battled San Diego Dynasty in Kissimmee.</p></main>
        </body>
      </html>
    `;
    const parsed = stripHtmlToReadableText(html, 500);
    expect(parsed.title).toBe('NXL World Cup 2026 Finals');
    expect(parsed.text).toContain('Houston Heat battled San Diego Dynasty');
    expect(parsed.text).not.toContain('alert(1)');
  });

  it('uses Tavily when TAVILY_API_KEY is set and falls back to DuckDuckGo when primary fails', async () => {
    const ddgHtml = `
      <a class="result__a" href="https://nxlpaintball.com/worldcup2026">NXL World Cup 2026 Results</a>
      <a class="result__snippet">Official pro standings and brackets from World Cup 2026.</a>
    `;

    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('tavily.com')) {
        return { ok: false, status: 503, json: async () => ({}), text: async () => '' } as Response;
      }
      return {
        ok: true,
        status: 200,
        text: async () => ddgHtml,
        json: async () => ({}),
      } as Response;
    });

    const service = new WebSearchService({
      env: { TAVILY_API_KEY: 'tvly-broken' },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const res = await service.search('NXL World Cup 2026 standings', 3);
    expect(res.offline).toBeFalsy();
    expect(res.results).toHaveLength(1);
    expect(res.results[0]).toMatchObject({
      title: 'NXL World Cup 2026 Results',
      url: 'https://nxlpaintball.com/worldcup2026',
      sourceProvider: 'duckduckgo',
    });
  });

  it('returns offline: true instead of throwing when network is unreachable', async () => {
    const service = new WebSearchService({
      env: {},
      fetchImpl: vi.fn(async () => {
        throw new Error('ENOTFOUND');
      }) as unknown as typeof fetch,
    });

    const res = await service.search('NXL World Cup');
    expect(res.offline).toBe(true);
    expect(res.results).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/ai-brain/tests/web-search.test.ts`
Expected: FAIL with cannot find module `../src/web-search.js`.

- [ ] **Step 3: Implement `web-search.ts`**

Create `packages/ai-brain/src/web-search.ts`:
```typescript
export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  sourceProvider: 'tavily' | 'brave' | 'exa' | 'duckduckgo';
}

export interface WebSearchResponse {
  results: WebSearchResult[];
  offline?: boolean;
  warning?: string;
}

const SEARCH_TIMEOUT_MS = 8000;
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

export function stripHtmlToReadableText(
  html: string,
  maxChars = 6000
): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]!.replace(/\s+/g, ' ').trim()) : '';

  const cleaned = decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );

  return {
    title,
    text: cleaned.slice(0, maxChars),
  };
}

function unwrapDuckDuckGoRedirect(rawHref: string): string {
  try {
    if (rawHref.includes('uddg=')) {
      const parsed = new URL(rawHref, 'https://html.duckduckgo.com');
      const uddg = parsed.searchParams.get('uddg');
      if (uddg) {
        return decodeURIComponent(uddg);
      }
    }
  } catch {
    // Keep rawHref
  }
  return rawHref;
}

export function parseDuckDuckGoHtml(html: string, maxResults: number): WebSearchResult[] {
  const linkRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex = /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;

  const links = [...html.matchAll(linkRegex)];
  const snippets = [...html.matchAll(snippetRegex)];
  const results: WebSearchResult[] = [];

  for (let i = 0; i < links.length && results.length < maxResults; i += 1) {
    const rawHref = decodeHtmlEntities(links[i]![1]!);
    const url = unwrapDuckDuckGoRedirect(rawHref);
    const title = decodeHtmlEntities(links[i]![2]!.replace(/<[^>]+>/g, '').trim());
    const snippet = snippets[i]
      ? decodeHtmlEntities(snippets[i]![1]!.replace(/<[^>]+>/g, '').trim())
      : '';

    if (url.startsWith('http') && title.length > 0) {
      results.push({
        title,
        url,
        snippet,
        sourceProvider: 'duckduckgo',
      });
    }
  }

  return results;
}

export class WebSearchService {
  private readonly env: Record<string, string | undefined>;
  private readonly fetchImpl: typeof fetch;

  constructor(options: { env?: Record<string, string | undefined>; fetchImpl?: typeof fetch } = {}) {
    this.env = options.env ?? process.env;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async search(query: string, maxResults = 5): Promise<WebSearchResponse> {
    const adapters: Array<() => Promise<WebSearchResult[]>> = [];

    if (this.env.TAVILY_API_KEY) {
      adapters.push(async () => {
        const res = await this.fetchImpl('https://api.tavily.com/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: this.env.TAVILY_API_KEY,
            query,
            max_results: maxResults,
          }),
          signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
        });
        if (!res.ok) {
          throw new Error(`Tavily HTTP ${res.status}`);
        }
        const json = (await res.json()) as {
          results?: Array<{ title: string; url: string; content: string }>;
        };
        return (json.results ?? []).slice(0, maxResults).map((r) => ({
          title: r.title,
          url: r.url,
          snippet: r.content,
          sourceProvider: 'tavily' as const,
        }));
      });
    }

    if (this.env.BRAVE_SEARCH_API_KEY) {
      adapters.push(async () => {
        const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${maxResults}`;
        const res = await this.fetchImpl(url, {
          headers: {
            Accept: 'application/json',
            'X-Subscription-Token': this.env.BRAVE_SEARCH_API_KEY!,
          },
          signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
        });
        if (!res.ok) {
          throw new Error(`Brave HTTP ${res.status}`);
        }
        const json = (await res.json()) as {
          web?: { results?: Array<{ title: string; url: string; description: string }> };
        };
        return (json.web?.results ?? []).slice(0, maxResults).map((r) => ({
          title: r.title,
          url: r.url,
          snippet: r.description,
          sourceProvider: 'brave' as const,
        }));
      });
    }

    if (this.env.EXA_API_KEY) {
      adapters.push(async () => {
        const res = await this.fetchImpl('https://api.exa.ai/search', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': this.env.EXA_API_KEY!,
          },
          body: JSON.stringify({ query, numResults: maxResults, contents: { text: true } }),
          signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
        });
        if (!res.ok) {
          throw new Error(`Exa HTTP ${res.status}`);
        }
        const json = (await res.json()) as {
          results?: Array<{ title?: string; url: string; text?: string }>;
        };
        return (json.results ?? []).slice(0, maxResults).map((r) => ({
          title: r.title ?? r.url,
          url: r.url,
          snippet: (r.text ?? '').slice(0, 300),
          sourceProvider: 'exa' as const,
        }));
      });
    }

    // Zero-key DuckDuckGo HTML fallback
    adapters.push(async () => {
      const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
      const res = await this.fetchImpl(ddgUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      });
      if (!res.ok) {
        throw new Error(`DuckDuckGo HTTP ${res.status}`);
      }
      const html = await res.text();
      return parseDuckDuckGoHtml(html, maxResults);
    });

    const errors: string[] = [];
    for (const runAdapter of adapters) {
      try {
        const results = await runAdapter();
        if (results.length > 0) {
          return { results };
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }

    if (errors.length === adapters.length) {
      return {
        results: [],
        offline: true,
        warning: `All search providers failed (${errors.join('; ')})`,
      };
    }

    return { results: [] };
  }

  async fetchPage(
    url: string,
    maxChars = 6000
  ): Promise<{ url: string; title: string; text: string; error?: string }> {
    try {
      const res = await this.fetchImpl(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      });
      if (!res.ok) {
        return { url, title: '', text: '', error: `HTTP ${res.status}` };
      }
      const html = await res.text();
      const parsed = stripHtmlToReadableText(html, maxChars);
      return { url, title: parsed.title, text: parsed.text };
    } catch (err) {
      return {
        url,
        title: '',
        text: '',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
```

- [ ] **Step 4: Run web search tests and commit**

Run: `npx vitest run packages/ai-brain/tests/web-search.test.ts`
Expected: PASS (3 tests passing).

```bash
git add packages/ai-brain
git commit -m "feat(ai-brain): add pluggable WebSearchService with DuckDuckGo keyless fallback and page reader"
```

---

### Task 6: Pattern Engine, Plan Compiler & Self-Healing 4-Mode Director Agent (`@kore/ai-brain` Part 3)

**Files:**
- Create: `packages/ai-brain/src/pattern-engine.ts`
- Create: `packages/ai-brain/src/plan-compiler.ts`
- Create: `packages/ai-brain/src/director-agent.ts`
- Create: `packages/ai-brain/src/index.ts`
- Test: `packages/ai-brain/tests/director-and-compiler.test.ts`

**Interfaces:**
- Consumes: `@kore/contracts`, `@kore/media-scanner`, `./model-registry.js`, `./web-search.js`, `./json-resilience.js`
- Produces:
  - `PatternEngine` (`generateSuggestions(scanRoot, options?) => Promise<ContentSuggestion[]>`)
  - `compileBlocksToTracks(blocks: SemanticBlock[], fps: 24 | 30 | 60, store: MediaSqliteStore): { tracks: TimelineTrack[]; durationInFrames: number }`
  - `validateAndNormalizeTimelinePlan(candidate: unknown, store: MediaSqliteStore): { valid: true; plan: TimelinePlan } | { valid: false; errors: string[] }`
  - `DirectorAgent` (`generatePlan(request, onStep?) => Promise<TimelinePlan>`)

- [ ] **Step 1: Write failing tests for PatternEngine, PlanCompiler, TimelineValidator, and DirectorAgent**

Create `packages/ai-brain/tests/director-and-compiler.test.ts`:
```typescript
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
                      trimEndSec: 4,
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/ai-brain/tests/director-and-compiler.test.ts`
Expected: FAIL with cannot find module `../src/index.js`.

- [ ] **Step 3: Implement `pattern-engine.ts`, `plan-compiler.ts`, `director-agent.ts`, and `index.ts`**

Create `packages/ai-brain/src/pattern-engine.ts`:
```typescript
import { randomUUID } from 'node:crypto';
import type { ContentSuggestion } from '@kore/contracts';
import type { MediaSqliteStore } from '@kore/media-scanner';

function titleCase(input: string): string {
  return input
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ');
}

export class PatternEngine {
  private readonly store: MediaSqliteStore;

  constructor(config: { store: MediaSqliteStore }) {
    this.store = config.store;
  }

  async generateSuggestions(scanRoot?: string): Promise<ContentSuggestion[]> {
    const entries = this.store.listAllShotsWithAssets(scanRoot);
    if (entries.length === 0) {
      return [];
    }

    const suggestions: ContentSuggestion[] = [];

    // Group shots by inferred team / top-level folder
    const byTeam = new Map<string, typeof entries>();
    const byGear = new Map<string, { shots: typeof entries; teams: Set<string> }>();

    for (const entry of entries) {
      const team =
        entry.shot.analysis?.teamName ??
        entry.asset.folderTags[0] ??
        'Featured Event';
      const teamBucket = byTeam.get(team) ?? [];
      teamBucket.push(entry);
      byTeam.set(team, teamBucket);

      const gearCandidates = new Set<string>(
        (entry.shot.analysis?.detectedGear ?? []).map((g) => g.trim().toLowerCase())
      );
      for (const folderTag of entry.asset.folderTags) {
        if (/goggle|proflex|marker|jersey|jt\b/i.test(folderTag)) {
          gearCandidates.add(folderTag.trim().toLowerCase());
        }
      }

      for (const gearKey of gearCandidates) {
        if (!gearKey) {
          continue;
        }
        const curr = byGear.get(gearKey) ?? { shots: [], teams: new Set<string>() };
        curr.shots.push(entry);
        curr.teams.add(team);
        byGear.set(gearKey, curr);
      }
    }

    // Engine A: Social Hype Reels & Team Spotlights
    const sortedTeams = [...byTeam.entries()].sort((a, b) => {
      const scoreA = a[1].reduce((s, x) => s + (x.shot.analysis?.actionScore ?? 6), 0);
      const scoreB = b[1].reduce((s, x) => s + (x.shot.analysis?.actionScore ?? 6), 0);
      return scoreB - scoreA;
    });

    for (const [teamName, teamEntries] of sortedTeams.slice(0, 2)) {
      const topShots = [...teamEntries]
        .sort((a, b) => (b.shot.analysis?.actionScore ?? 5) - (a.shot.analysis?.actionScore ?? 5))
        .slice(0, 8);
      if (topShots.length > 0) {
        const videoCount = topShots.filter((s) => s.asset.kind === 'video').length;
        suggestions.push({
          id: `sug_hype_${randomUUID().slice(0, 8)}`,
          mode: 'hype_reel',
          title: `${teamName} — High-Intensity Hype Reel`,
          rationale: `Found ${teamEntries.length} indexed shot(s) (${videoCount} video cut(s)) for ${teamName} sorted by peak action energy and audio impacts.`,
          recommendedAspectRatio: '9:16',
          targetDurationSec: 20,
          candidateShotIds: topShots.map((s) => s.shot.id),
          suggestedWebQueries: [`${teamName} paintball World Cup 2026 results`],
        });
      }
    }

    // Engine B: Brand & Gear Pattern Cuts
    const gearClusters = [...byGear.entries()]
      .filter(([, val]) => val.teams.size >= 2 || val.shots.length >= 3)
      .sort((a, b) => b[1].teams.size - a[1].teams.size || b[1].shots.length - a[1].shots.length);

    if (gearClusters.length > 0) {
      for (const [gearKey, cluster] of gearClusters.slice(0, 2)) {
        const topGearShots = [...cluster.shots]
          .sort((a, b) => (b.shot.analysis?.actionScore ?? 5) - (a.shot.analysis?.actionScore ?? 5))
          .slice(0, 10);
        const label = titleCase(gearKey);
        const teamList = [...cluster.teams].slice(0, 4).join(', ');
        suggestions.push({
          id: `sug_gear_${randomUUID().slice(0, 8)}`,
          mode: 'gear_showcase',
          title: `${label} Across ${cluster.teams.size} Teams — Pro Gear Cut`,
          rationale: `Pattern detected: ${label} appears in ${cluster.shots.length} shots spanning ${teamList}.`,
          recommendedAspectRatio: '9:16',
          targetDurationSec: 24,
          candidateShotIds: topGearShots.map((s) => s.shot.id),
          suggestedWebQueries: [`${label} pro paintball World Cup`],
        });
      }
    }

    // Engine C: Event Recaps & Stat Stories
    if (sortedTeams.length >= 2) {
      const recapShots: string[] = [];
      for (const [, teamEntries] of sortedTeams.slice(0, 6)) {
        const best = [...teamEntries].sort(
          (a, b) => (b.shot.analysis?.actionScore ?? 5) - (a.shot.analysis?.actionScore ?? 5)
        )[0];
        if (best) {
          recapShots.push(best.shot.id);
        }
      }
      const featuredNames = sortedTeams
        .slice(0, 4)
        .map(([name]) => name)
        .join(', ');
      suggestions.push({
        id: `sug_recap_${randomUUID().slice(0, 8)}`,
        mode: 'event_recap',
        title: `World Cup 2026 Multi-Team Event Recap (${sortedTeams.length} Teams)`,
        rationale: `Combines top highlight moments across ${featuredNames} with web-researched tournament standings and lower-thirds.`,
        recommendedAspectRatio: '9:16',
        targetDurationSec: 30,
        candidateShotIds: recapShots,
        suggestedWebQueries: [
          'NXL World Cup 2026 pro division standings winners',
          'World Cup 2026 paintball tournament results',
        ],
      });
    }

    if (scanRoot) {
      this.store.saveSuggestions(scanRoot, suggestions);
    }

    return suggestions;
  }
}
```

Create `packages/ai-brain/src/plan-compiler.ts`:
```typescript
import {
  assertNever,
  TimelinePlanSchema,
  type SemanticBlock,
  type TimelinePlan,
  type TimelineTrack,
  type TrackItem,
} from '@kore/contracts';
import type { MediaSqliteStore } from '@kore/media-scanner';

function createMediaTrackItem(
  id: string,
  shotId: string,
  startFrame: number,
  durationInFrames: number,
  fps: number,
  enterTransition: TrackItem['enterTransition'],
  store: MediaSqliteStore
): TrackItem {
  const found = store.getShotById(shotId);
  if (!found) {
    throw new Error(`Referenced shotId "${shotId}" was not found in SQLite media index`);
  }

  const { shot, asset } = found;
  if (asset.kind === 'video') {
    const desiredSec = durationInFrames / fps;
    const trimStartSec = shot.startSec;
    const maxEnd = asset.durationSec > 0 ? asset.durationSec : shot.endSec;
    const trimEndSec = Math.min(maxEnd, Math.max(trimStartSec + 0.5, trimStartSec + desiredSec));
    const effectiveFrames = Math.max(
      1,
      Math.min(durationInFrames, Math.floor((trimEndSec - trimStartSec) * fps))
    );

    return {
      id,
      startFrame,
      durationInFrames: effectiveFrames,
      enterTransition,
      exitTransition: 'none',
      keyframes: [],
      payload: {
        kind: 'video_clip',
        assetId: asset.id,
        shotId: shot.id,
        trimStartSec: Number(trimStartSec.toFixed(3)),
        trimEndSec: Number(trimEndSec.toFixed(3)),
        playbackRate: 1,
        volume: 0.9,
        fit: 'cover',
      },
    };
  }

  return {
    id,
    startFrame,
    durationInFrames,
    enterTransition,
    exitTransition: 'none',
    keyframes: [],
    payload: {
      kind: 'photo_motion',
      assetId: asset.id,
      shotId: shot.id,
      motionPreset: 'ken_burns_in',
      fit: 'cover',
      frameStyle: 'full',
    },
  };
}

export function compileBlocksToTracks(
  blocks: SemanticBlock[],
  fps: 24 | 30 | 60,
  store: MediaSqliteStore
): { tracks: TimelineTrack[]; durationInFrames: number } {
  const mediaItems: TrackItem[] = [];
  const graphicItems: TrackItem[] = [];
  const textItems: TrackItem[] = [];
  const audioItems: TrackItem[] = [];

  let cursorFrame = 0;
  let itemSeq = 0;

  for (const block of blocks) {
    switch (block.blockType) {
      case 'hero_intro': {
        const frames = Math.max(15, Math.round(block.durationSec * fps));
        const mediaItem = createMediaTrackItem(
          `m_${(itemSeq += 1)}`,
          block.shotId,
          cursorFrame,
          frames,
          fps,
          'flash',
          store
        );
        mediaItems.push(mediaItem);
        textItems.push({
          id: `t_${(itemSeq += 1)}`,
          startFrame: cursorFrame,
          durationInFrames: mediaItem.durationInFrames,
          enterTransition: 'slide_up',
          exitTransition: 'crossfade',
          keyframes: [],
          payload: {
            kind: 'kinetic_text',
            text: block.headline,
            animationStyle: 'slam',
            fontSizePx: 84,
            color: '#FFFFFF',
            align: 'center',
            position: { xPct: 50, yPct: 45 },
          },
        });
        if (block.subtitle || block.badgeText) {
          graphicItems.push({
            id: `g_${(itemSeq += 1)}`,
            startFrame: cursorFrame + Math.min(8, mediaItem.durationInFrames - 1),
            durationInFrames: Math.max(1, mediaItem.durationInFrames - 8),
            enterTransition: 'crossfade',
            exitTransition: 'none',
            keyframes: [],
            payload: {
              kind: 'graphic_badge',
              variant: 'glass_card',
              primaryText: block.subtitle ?? block.badgeText ?? '',
              secondaryText: block.badgeText,
              position: { xPct: 50, yPct: 60 },
            },
          });
        }
        cursorFrame += mediaItem.durationInFrames;
        break;
      }

      case 'beat_montage': {
        for (const cut of block.cuts) {
          const frames = Math.max(12, Math.round(cut.durationSec * fps));
          const mediaItem = createMediaTrackItem(
            `m_${(itemSeq += 1)}`,
            cut.shotId,
            cursorFrame,
            frames,
            fps,
            block.transitionStyle,
            store
          );
          mediaItems.push(mediaItem);
          audioItems.push({
            id: `a_${(itemSeq += 1)}`,
            startFrame: cursorFrame,
            durationInFrames: Math.min(15, mediaItem.durationInFrames),
            enterTransition: 'none',
            exitTransition: 'none',
            keyframes: [],
            payload: {
              kind: 'audio_cue',
              builtInCue: 'whoosh',
              volume: 0.5,
            },
          });
          if (cut.captionText) {
            textItems.push({
              id: `t_${(itemSeq += 1)}`,
              startFrame: cursorFrame,
              durationInFrames: mediaItem.durationInFrames,
              enterTransition: 'cut',
              exitTransition: 'none',
              keyframes: [],
              payload: {
                kind: 'kinetic_text',
                text: cut.captionText,
                animationStyle: 'word_pop',
                fontSizePx: 60,
                color: '#FFFFFF',
                align: 'center',
                position: { xPct: 50, yPct: 80 },
              },
            });
          }
          cursorFrame += mediaItem.durationInFrames;
        }
        break;
      }

      case 'gear_callout': {
        const frames = Math.max(15, Math.round(block.durationSec * fps));
        const mediaItem = createMediaTrackItem(
          `m_${(itemSeq += 1)}`,
          block.shotId,
          cursorFrame,
          frames,
          fps,
          'whip_pan',
          store
        );
        mediaItems.push(mediaItem);
        graphicItems.push({
          id: `g_${(itemSeq += 1)}`,
          startFrame: cursorFrame,
          durationInFrames: mediaItem.durationInFrames,
          enterTransition: 'slide_left',
          exitTransition: 'crossfade',
          keyframes: [],
          payload: {
            kind: 'graphic_badge',
            variant: 'gear_pointer',
            primaryText: block.gearName,
            secondaryText: block.teamBadge ?? block.highlightLabel,
            position: { xPct: block.anchorXPct, yPct: block.anchorYPct },
          },
        });
        cursorFrame += mediaItem.durationInFrames;
        break;
      }

      case 'stat_story_card': {
        const frames = Math.max(15, Math.round(block.durationSec * fps));
        const mediaItem = createMediaTrackItem(
          `m_${(itemSeq += 1)}`,
          block.shotId,
          cursorFrame,
          frames,
          fps,
          'crossfade',
          store
        );
        mediaItems.push(mediaItem);
        graphicItems.push({
          id: `g_${(itemSeq += 1)}`,
          startFrame: cursorFrame,
          durationInFrames: mediaItem.durationInFrames,
          enterTransition: 'slide_up',
          exitTransition: 'crossfade',
          keyframes: [],
          payload: {
            kind: 'graphic_badge',
            variant: 'scoreboard',
            primaryText: block.headline,
            stats: block.stats,
            position: { xPct: 50, yPct: 78 },
          },
        });
        cursorFrame += mediaItem.durationInFrames;
        break;
      }

      case 'team_spotlight': {
        const frames = Math.max(15, Math.round(block.durationSec * fps));
        const mediaItem = createMediaTrackItem(
          `m_${(itemSeq += 1)}`,
          block.shotId,
          cursorFrame,
          frames,
          fps,
          'slide_up',
          store
        );
        mediaItems.push(mediaItem);
        graphicItems.push({
          id: `g_${(itemSeq += 1)}`,
          startFrame: cursorFrame,
          durationInFrames: mediaItem.durationInFrames,
          enterTransition: 'slide_left',
          exitTransition: 'crossfade',
          keyframes: [],
          payload: {
            kind: 'graphic_badge',
            variant: 'lower_third',
            primaryText: block.teamName,
            secondaryText: block.subtitle,
            position: { xPct: 50, yPct: 84 },
          },
        });
        cursorFrame += mediaItem.durationInFrames;
        break;
      }

      case 'outro_cta': {
        const frames = Math.max(15, Math.round(block.durationSec * fps));
        const mediaItem = createMediaTrackItem(
          `m_${(itemSeq += 1)}`,
          block.shotId,
          cursorFrame,
          frames,
          fps,
          'crossfade',
          store
        );
        mediaItems.push(mediaItem);
        textItems.push({
          id: `t_${(itemSeq += 1)}`,
          startFrame: cursorFrame,
          durationInFrames: mediaItem.durationInFrames,
          enterTransition: 'slide_up',
          exitTransition: 'none',
          keyframes: [],
          payload: {
            kind: 'kinetic_text',
            text: `${block.headline}\n${block.ctaText}`,
            animationStyle: 'stagger_lines',
            fontSizePx: 68,
            color: '#FFFFFF',
            align: 'center',
            position: { xPct: 50, yPct: 50 },
          },
        });
        cursorFrame += mediaItem.durationInFrames;
        break;
      }

      default:
        assertNever(block);
    }
  }

  const tracks: TimelineTrack[] = [{ id: 'track_media', trackType: 'video_or_photo', items: mediaItems }];
  if (graphicItems.length > 0) {
    tracks.push({ id: 'track_graphics', trackType: 'overlay_graphic', items: graphicItems });
  }
  if (textItems.length > 0) {
    tracks.push({ id: 'track_text', trackType: 'typography', items: textItems });
  }
  if (audioItems.length > 0) {
    tracks.push({ id: 'track_audio', trackType: 'audio', items: audioItems });
  }

  return {
    tracks,
    durationInFrames: Math.max(30, cursorFrame),
  };
}

export function validateAndNormalizeTimelinePlan(
  candidate: unknown,
  store: MediaSqliteStore
): { valid: true; plan: TimelinePlan } | { valid: false; errors: string[] } {
  const rawObj =
    candidate && typeof candidate === 'object' && !Array.isArray(candidate)
      ? ({ ...(candidate as Record<string, unknown>) } as Record<string, unknown>)
      : null;

  if (!rawObj) {
    return { valid: false, errors: ['Plan root must be a JSON object'] };
  }

  // If semantic blocks are supplied and tracks are omitted/empty, compile blocks into tracks first
  if (
    Array.isArray(rawObj.blocks) &&
    rawObj.blocks.length > 0 &&
    (!Array.isArray(rawObj.tracks) || rawObj.tracks.length === 0)
  ) {
    try {
      const fpsVal = rawObj.fps === 24 || rawObj.fps === 60 ? rawObj.fps : 30;
      const parsedBlocks = TimelinePlanSchema.shape.blocks.parse(rawObj.blocks);
      const compiled = compileBlocksToTracks(parsedBlocks, fpsVal, store);
      rawObj.tracks = compiled.tracks;
      rawObj.durationInFrames = compiled.durationInFrames;
    } catch (err) {
      return {
        valid: false,
        errors: [err instanceof Error ? err.message : String(err)],
      };
    }
  }

  const parsed = TimelinePlanSchema.safeParse(rawObj);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`),
    };
  }

  const plan = parsed.data;
  const errors: string[] = [];
  let maxEndFrame = plan.durationInFrames;

  for (const track of plan.tracks) {
    for (const item of track.items) {
      if (item.startFrame + item.durationInFrames > maxEndFrame) {
        maxEndFrame = item.startFrame + item.durationInFrames;
      }

      const payload = item.payload;
      switch (payload.kind) {
        case 'video_clip': {
          const asset = store.getAssetById(payload.assetId);
          if (!asset) {
            errors.push(`video_clip item "${item.id}" references unknown assetId "${payload.assetId}"`);
            break;
          }
          if (asset.kind !== 'video') {
            errors.push(
              `video_clip item "${item.id}" references image asset "${payload.assetId}" (use photo_motion instead)`
            );
            break;
          }
          if (payload.trimStartSec >= asset.durationSec) {
            errors.push(
              `video_clip "${item.id}" trimStartSec (${payload.trimStartSec}s) >= source duration (${asset.durationSec}s)`
            );
            break;
          }
          if (payload.trimEndSec > asset.durationSec + 0.5) {
            errors.push(
              `video_clip "${item.id}" trimEndSec (${payload.trimEndSec}s) exceeds source duration (${asset.durationSec}s)`
            );
            break;
          }
          payload.trimEndSec = Math.min(payload.trimEndSec, asset.durationSec);
          const neededSourceSec = (item.durationInFrames / plan.fps) * payload.playbackRate;
          const availableSec = payload.trimEndSec - payload.trimStartSec;
          if (neededSourceSec > availableSec + 0.25) {
            item.durationInFrames = Math.max(1, Math.floor((availableSec / payload.playbackRate) * plan.fps));
          }
          break;
        }

        case 'photo_motion': {
          const asset = store.getAssetById(payload.assetId);
          if (!asset) {
            errors.push(`photo_motion item "${item.id}" references unknown assetId "${payload.assetId}"`);
          }
          break;
        }

        case 'kinetic_text':
        case 'graphic_badge':
        case 'audio_cue': {
          if (payload.kind === 'audio_cue' && payload.sourceAssetId) {
            const audioAsset = store.getAssetById(payload.sourceAssetId);
            if (!audioAsset) {
              errors.push(
                `audio_cue item "${item.id}" references unknown sourceAssetId "${payload.sourceAssetId}"`
              );
            }
          }
          break;
        }

        default:
          assertNever(payload);
      }
    }
  }

  plan.durationInFrames = maxEndFrame;

  if (errors.length > 0) {
    return { valid: false, errors };
  }
  return { valid: true, plan };
}
```

Create `packages/ai-brain/src/director-agent.ts`:
```typescript
import { randomUUID } from 'node:crypto';
import { generateText, type CoreMessage } from 'ai';
import {
  dimensionsForAspectRatio,
  type AspectRatio,
  type Citation,
  type EngineMode,
  type TimelinePlan,
} from '@kore/contracts';
import type { MediaSqliteStore } from '@kore/media-scanner';
import { extractJsonPayload, parseReActEnvelope } from './json-resilience.js';
import type { ModelRegistry } from './model-registry.js';
import { validateAndNormalizeTimelinePlan } from './plan-compiler.js';
import type { WebSearchService } from './web-search.js';

export interface DirectorPlanRequest {
  prompt: string;
  scanRoot?: string;
  suggestionId?: string;
  mode?: EngineMode;
  aspectRatio?: AspectRatio;
  targetDurationSec?: number;
}

export interface DirectorStepEvent {
  phase: 'thinking' | 'tool_call' | 'tool_result' | 'validating' | 'repairing' | 'completed';
  detail: string;
}

export class DirectorAgent {
  private readonly store: MediaSqliteStore;
  private readonly registry: ModelRegistry;
  private readonly webSearch: WebSearchService;
  private readonly chatCompletionOverride?: (messages: CoreMessage[]) => Promise<string>;

  constructor(config: {
    store: MediaSqliteStore;
    registry: ModelRegistry;
    webSearch: WebSearchService;
    chatCompletionOverride?: (messages: CoreMessage[]) => Promise<string>;
  }) {
    this.store = config.store;
    this.registry = config.registry;
    this.webSearch = config.webSearch;
    this.chatCompletionOverride = config.chatCompletionOverride;
  }

  private async completeMessages(messages: CoreMessage[]): Promise<string> {
    if (this.chatCompletionOverride) {
      return this.chatCompletionOverride(messages);
    }
    const role = this.registry.getRoles().director;
    const model = this.registry.getLanguageModel(role);
    const res = await generateText({
      model,
      temperature: role.temperature ?? 0.3,
      messages,
    });
    return res.text;
  }

  private buildMediaInventorySummary(scanRoot?: string): string {
    const allShots = this.store.listAllShotsWithAssets(scanRoot);
    const preview = allShots.slice(0, 40).map(({ shot, asset }) => ({
      shotId: shot.id,
      assetId: asset.id,
      kind: asset.kind,
      team: shot.analysis?.teamName ?? asset.folderTags[0] ?? null,
      folderTags: asset.folderTags,
      startSec: shot.startSec,
      endSec: shot.endSec,
      assetDurationSec: asset.durationSec,
      actionScore: shot.analysis?.actionScore ?? 5,
      gear: shot.analysis?.detectedGear ?? [],
      caption: shot.analysis?.caption ?? asset.relativePath,
    }));
    return JSON.stringify(
      {
        totalIndexedShots: allShots.length,
        sampleShots: preview,
      },
      null,
      2
    );
  }

  private async executeTool(
    toolName: string,
    args: Record<string, unknown>,
    scanRoot: string | undefined,
    collectedCitations: Citation[]
  ): Promise<string> {
    if (toolName === 'search_shots') {
      const queryText = typeof args.query === 'string' ? args.query : undefined;
      const embGen = this.registry.createEmbeddingGenerator();
      const queryEmbedding = queryText ? await embGen.embed(queryText) : undefined;
      const hits = this.store.searchShots({
        scanRoot,
        queryText,
        queryEmbedding,
        teamName: typeof args.teamName === 'string' ? args.teamName : undefined,
        gear: typeof args.gear === 'string' ? args.gear : undefined,
        kind: args.kind === 'video' || args.kind === 'image' ? args.kind : undefined,
        minActionScore: typeof args.minActionScore === 'number' ? args.minActionScore : undefined,
        limit: typeof args.limit === 'number' ? args.limit : 15,
      });
      return JSON.stringify(
        hits.map((h) => ({
          shotId: h.shot.id,
          assetId: h.asset.id,
          kind: h.asset.kind,
          startSec: h.shot.startSec,
          endSec: h.shot.endSec,
          assetDurationSec: h.asset.durationSec,
          audioPeaksSec: h.asset.audioPeaksSec.slice(0, 8),
          analysis: h.shot.analysis,
          score: h.score,
        }))
      );
    }

    if (toolName === 'get_asset_details') {
      const assetId = String(args.assetId ?? '');
      const asset = this.store.getAssetById(assetId);
      if (!asset) {
        return JSON.stringify({ error: `Asset "${assetId}" not found` });
      }
      const shots = this.store.listShotsForAsset(assetId);
      return JSON.stringify({ asset, shots });
    }

    if (toolName === 'web_search') {
      const query = String(args.query ?? '');
      const res = await this.webSearch.search(query, 5);
      const now = new Date().toISOString();
      for (const item of res.results) {
        if (!collectedCitations.some((c) => c.url === item.url)) {
          collectedCitations.push({
            title: item.title,
            url: item.url,
            snippet: item.snippet,
            retrievedAt: now,
          });
        }
      }
      return JSON.stringify(res);
    }

    if (toolName === 'fetch_page') {
      const url = String(args.url ?? '');
      const page = await this.webSearch.fetchPage(url, 4000);
      return JSON.stringify(page);
    }

    return JSON.stringify({ error: `Unknown tool "${toolName}"` });
  }

  async generatePlan(
    request: DirectorPlanRequest,
    onStep?: (event: DirectorStepEvent) => void
  ): Promise<TimelinePlan> {
    const mode: EngineMode = request.mode ?? 'hype_reel';
    const aspectRatio: AspectRatio = request.aspectRatio ?? '9:16';
    const { width, height } = dimensionsForAspectRatio(aspectRatio);
    const targetSec = request.targetDurationSec ?? 20;
    const fps = 30 as const;
    const planId = `plan_${randomUUID().slice(0, 8)}`;

    let suggestionContext = '';
    if (request.suggestionId) {
      const matched = this.store
        .listSuggestions(request.scanRoot)
        .find((s) => s.id === request.suggestionId);
      if (matched) {
        suggestionContext = `\nSelected Suggestion Card: ${JSON.stringify(matched)}`;
      }
    }

    const systemPrompt = [
      'You are the Kore AI Video Director Brain driving a Remotion composition engine.',
      'You can call tools one step at a time by replying ONLY with JSON: {"tool": "<tool_name>", "args": {...}}',
      'Available tools:',
      '- search_shots: {"query"?: string, "teamName"?: string, "gear"?: string, "kind"?: "video"|"image", "minActionScore"?: number, "limit"?: number}',
      '- get_asset_details: {"assetId": string}',
      '- web_search: {"query": string} (use when tournament standings, rosters, or live facts improve the video)',
      '- fetch_page: {"url": string}',
      '',
      'When ready to output the Remotion edit plan, reply ONLY with JSON: {"finalPlan": { ... }}',
      `Target parameters: id="${planId}", mode="${mode}", fps=${fps}, width=${width}, height=${height}, targetDurationSec=${targetSec}.`,
      'Rules for finalPlan:',
      '1. Every referenced assetId and shotId MUST come from the indexed media inventory.',
      '2. For modes "hype_reel", "gear_showcase", or "event_recap", you may populate `blocks` (using blockType: "hero_intro" | "beat_montage" | "gear_callout" | "stat_story_card" | "team_spotlight" | "outro_cta") and set `tracks: []` so the deterministic Plan Compiler builds frame-accurate tracks.',
      '3. For mode "custom_creative" (or whenever custom multi-layer animations are needed), populate `tracks` directly with trackType ("video_or_photo" | "overlay_graphic" | "typography" | "audio") and items using payload.kind ("video_clip" | "photo_motion" | "kinetic_text" | "graphic_badge" | "audio_cue") plus keyframes.',
      '4. Never use video_clip on an image asset (use photo_motion for images). Ensure trimEndSec <= assetDurationSec.',
    ].join('\n');

    const inventory = this.buildMediaInventorySummary(request.scanRoot);
    const messages: CoreMessage[] = [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `User Instruction: ${request.prompt}${suggestionContext}\n\nIndexed Media Inventory:\n${inventory}`,
      },
    ];

    const collectedCitations: Citation[] = [];
    let candidatePlan: unknown = null;

    for (let step = 0; step < 5; step += 1) {
      onStep?.({ phase: 'thinking', detail: `Director reasoning step ${step + 1}` });
      const rawReply = await this.completeMessages(messages);
      messages.push({ role: 'assistant', content: rawReply });

      const envelope = parseReActEnvelope(rawReply);
      if (envelope?.kind === 'tool_call') {
        onStep?.({
          phase: 'tool_call',
          detail: `Calling ${envelope.tool}(${JSON.stringify(envelope.args)})`,
        });
        const toolResult = await this.executeTool(
          envelope.tool,
          envelope.args,
          request.scanRoot,
          collectedCitations
        );
        onStep?.({
          phase: 'tool_result',
          detail: `Completed ${envelope.tool}`,
        });
        messages.push({
          role: 'user',
          content: `Tool result for ${envelope.tool}:\n${toolResult}\nContinue researching or emit {"finalPlan": ...}.`,
        });
        continue;
      }

      if (envelope?.kind === 'final') {
        candidatePlan = envelope.data;
        break;
      }

      // Ask model to emit valid JSON envelope
      messages.push({
        role: 'user',
        content: 'Reply ONLY with valid JSON: either {"tool": "...", "args": {...}} or {"finalPlan": {...}}.',
      });
    }

    if (!candidatePlan) {
      messages.push({
        role: 'user',
        content: 'Tool budget reached. Emit {"finalPlan": {...}} now using the shots already available.',
      });
      const forced = await this.completeMessages(messages);
      const parsedForced = parseReActEnvelope(forced);
      candidatePlan = parsedForced?.kind === 'final' ? parsedForced.data : JSON.parse(extractJsonPayload(forced));
    }

    const enrichCandidateDefaults = (raw: unknown): Record<string, unknown> => {
      const obj =
        raw && typeof raw === 'object' && !Array.isArray(raw)
          ? ({ ...(raw as Record<string, unknown>) } as Record<string, unknown>)
          : {};
      obj.id = typeof obj.id === 'string' && obj.id.length > 0 ? obj.id : planId;
      obj.createdAt =
        typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString();
      obj.mode = obj.mode ?? mode;
      obj.fps = obj.fps === 24 || obj.fps === 60 ? obj.fps : fps;
      obj.width = typeof obj.width === 'number' ? obj.width : width;
      obj.height = typeof obj.height === 'number' ? obj.height : height;
      obj.theme = obj.theme ?? {
        primaryColor: '#FF3B30',
        accentColor: '#FFD60A',
        backgroundColor: '#09090B',
        headingFont: 'Inter',
        bodyFont: 'Inter',
      };
      if (!Array.isArray(obj.citations) || obj.citations.length === 0) {
        obj.citations = collectedCitations;
      }
      return obj;
    };

    onStep?.({ phase: 'validating', detail: 'Validating TimelinePlan against schema and asset bounds' });
    let check = validateAndNormalizeTimelinePlan(enrichCandidateDefaults(candidatePlan), this.store);

    if (!check.valid) {
      onStep?.({
        phase: 'repairing',
        detail: `Self-healing validation errors: ${check.errors.join('; ')}`,
      });
      messages.push({
        role: 'user',
        content: `Your finalPlan failed TimelineValidator checks:\n- ${check.errors.join('\n- ')}\nFix every listed issue using real shotIds/assetIds from the inventory and reply ONLY with {"finalPlan": {...}}.`,
      });
      const repairedRaw = await this.completeMessages(messages);
      const repairedEnv = parseReActEnvelope(repairedRaw);
      const repairedCandidate =
        repairedEnv?.kind === 'final'
          ? repairedEnv.data
          : JSON.parse(extractJsonPayload(repairedRaw));
      check = validateAndNormalizeTimelinePlan(enrichCandidateDefaults(repairedCandidate), this.store);
    }

    if (!check.valid) {
      throw new Error(`TimelinePlan validation failed after self-repair: ${check.errors.join('; ')}`);
    }

    this.store.savePlan(check.plan);
    onStep?.({ phase: 'completed', detail: `Generated valid plan "${check.plan.id}"` });
    return check.plan;
  }
}
```

Create `packages/ai-brain/src/index.ts`:
```typescript
export * from './director-agent.js';
export * from './json-resilience.js';
export * from './model-registry.js';
export * from './pattern-engine.js';
export * from './plan-compiler.js';
export * from './web-search.js';
```

- [ ] **Step 4: Run AI Brain tests and commit**

Run: `npx vitest run packages/ai-brain/tests/director-and-compiler.test.ts`
Expected: PASS (3 tests passing).

```bash
git add packages/ai-brain
git commit -m "feat(ai-brain): add PatternEngine, PlanCompiler, TimelineValidator, and 4-mode DirectorAgent"
```

---

### Task 7: HTTP/SSE Server, HTTP `Range` Streaming & Standalone CLI (`@kore/server`)

**Files:**
- Create: `apps/server/package.json`
- Create: `apps/server/tsconfig.json`
- Create: `apps/server/src/runtime.ts`
- Create: `apps/server/src/app.ts`
- Create: `apps/server/src/index.ts`
- Create: `apps/server/src/cli.ts`
- Test: `apps/server/tests/server.test.ts`

**Interfaces:**
- Consumes: `@kore/contracts`, `@kore/media-scanner`, `@kore/ai-brain`, `hono`, `@hono/node-server`
- Produces:
  - `createStudioRuntime(options?)`: initialized container `{ store, scanner, registry, webSearch, patternEngine, directorAgent, dataDir, close() }`
  - `createServerApp(runtime)`: Hono app exposing `/api/health`, `/api/models`, `/api/models/roles`, `/api/scan`, `/api/assets`, `/api/assets/:id/file`, `/api/shots/:id/keyframe`, `/api/shots/search`, `/api/patterns`, `/api/patterns/generate`, `/api/search/web`, `/api/plans/generate`, `/api/plans/:id`
  - `npm run cli -- <scan|models|patterns|search|plan>`

- [ ] **Step 1: Create `@kore/server` manifest and write failing API & Range-streaming tests**

Create `apps/server/package.json`:
```json
{
  "name": "@kore/server",
  "version": "0.1.0",
  "type": "module",
  "main": "./src/index.ts",
  "dependencies": {
    "@hono/node-server": "^1.13.7",
    "@kore/ai-brain": "*",
    "@kore/contracts": "*",
    "@kore/media-scanner": "*",
    "hono": "^4.6.16"
  }
}
```

Create `apps/server/tsconfig.json`:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "noEmit": true
  },
  "include": ["src/**/*.ts", "tests/**/*.ts"]
}
```

Run: `npm install`

Create `apps/server/tests/server.test.ts`:
```typescript
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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

    const now = '2026-11-30T00:00:00.000Z';
    runtime.store.upsertAssetWithShots(
      tempDir,
      {
        id: 'asset_range_1',
        filePath: dummyVideo,
        relativePath: 'clip.mp4',
        folderTags: [],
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
      [],
      new Map(),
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/server/tests/server.test.ts`
Expected: FAIL with cannot find module `../src/app.js`.

- [ ] **Step 3: Implement `runtime.ts`, `app.ts`, `index.ts`, and `cli.ts`**

Create `apps/server/src/runtime.ts`:
```typescript
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  DirectorAgent,
  ModelRegistry,
  PatternEngine,
  WebSearchService,
} from '@kore/ai-brain';
import { ModelRoleConfigSchema, type ModelRoleConfig } from '@kore/contracts';
import { MediaScanner, MediaSqliteStore } from '@kore/media-scanner';

export interface StudioRuntime {
  dataDir: string;
  store: MediaSqliteStore;
  scanner: MediaScanner;
  registry: ModelRegistry;
  webSearch: WebSearchService;
  patternEngine: PatternEngine;
  directorAgent: DirectorAgent;
  persistRoles(roles: ModelRoleConfig): void;
  close(): void;
}

export function createStudioRuntime(options: { dataDir?: string } = {}): StudioRuntime {
  const dataDir = path.resolve(options.dataDir ?? process.env.KORE_DATA_DIR ?? '.kore');
  mkdirSync(dataDir, { recursive: true });

  const rolesPath = path.join(dataDir, 'model-roles.json');
  let persistedRoles: Partial<ModelRoleConfig> | undefined;
  if (existsSync(rolesPath)) {
    try {
      persistedRoles = ModelRoleConfigSchema.parse(
        JSON.parse(readFileSync(rolesPath, 'utf8'))
      );
    } catch {
      persistedRoles = undefined;
    }
  }

  const store = new MediaSqliteStore(path.join(dataDir, 'index.sqlite'));
  const scanner = new MediaScanner({ store, dataDir });
  const registry = new ModelRegistry({ initialRoles: persistedRoles });
  const webSearch = new WebSearchService();
  const patternEngine = new PatternEngine({ store });
  const directorAgent = new DirectorAgent({ store, registry, webSearch });

  return {
    dataDir,
    store,
    scanner,
    registry,
    webSearch,
    patternEngine,
    directorAgent,
    persistRoles(roles: ModelRoleConfig) {
      writeFileSync(rolesPath, JSON.stringify(roles, null, 2), 'utf8');
    },
    close() {
      store.close();
    },
  };
}
```

Create `apps/server/src/app.ts`:
```typescript
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import { AspectRatioSchema, EngineModeSchema, RoleTargetSchema } from '@kore/contracts';
import { ensureMediaBinaries } from '@kore/media-scanner';
import type { StudioRuntime } from './runtime.js';

function mimeTypeForPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.mp4':
    case '.m4v':
      return 'video/mp4';
    case '.mov':
      return 'video/quicktime';
    case '.webm':
      return 'video/webm';
    case '.mkv':
      return 'video/x-matroska';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    default:
      return 'image/jpeg';
  }
}

async function serveFileWithRange(filePath: string, rangeHeader?: string): Promise<Response> {
  const fileStat = await stat(filePath);
  const total = fileStat.size;
  const contentType = mimeTypeForPath(filePath);

  if (rangeHeader && rangeHeader.startsWith('bytes=')) {
    const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
    const start = Number(startStr);
    const end = endStr ? Math.min(total - 1, Number(endStr)) : total - 1;

    if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && start < total) {
      const chunkSize = end - start + 1;
      const nodeStream = createReadStream(filePath, { start, end });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;
      return new Response(webStream, {
        status: 206,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(chunkSize),
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Accept-Ranges': 'bytes',
        },
      });
    }
  }

  const nodeStream = createReadStream(filePath);
  const webStream = Readable.toWeb(nodeStream) as ReadableStream;
  return new Response(webStream, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(total),
      'Accept-Ranges': 'bytes',
    },
  });
}

export function createServerApp(runtime: StudioRuntime): Hono {
  const app = new Hono();
  app.use('*', cors());

  app.get('/api/health', async (c) => {
    let mediaToolsOk = false;
    try {
      await ensureMediaBinaries();
      mediaToolsOk = true;
    } catch {
      mediaToolsOk = false;
    }
    const models = await runtime.registry.discoverModels();
    return c.json({
      ok: true,
      mediaToolsOk,
      roles: runtime.registry.getRoles(),
      discoveredModelCount: models.length,
    });
  });

  app.get('/api/models', async (c) => {
    const models = await runtime.registry.discoverModels();
    return c.json({
      roles: runtime.registry.getRoles(),
      models,
    });
  });

  app.put('/api/models/roles', async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const patch: Record<string, unknown> = {};
    if (body.vision) {
      patch.vision = RoleTargetSchema.parse(body.vision);
    }
    if (body.embeddings) {
      patch.embeddings = RoleTargetSchema.parse(body.embeddings);
    }
    if (body.director) {
      patch.director = RoleTargetSchema.parse(body.director);
    }
    if (typeof body.lmStudioBaseUrl === 'string') {
      patch.lmStudioBaseUrl = body.lmStudioBaseUrl;
    }
    const updated = runtime.registry.updateRoles(patch);
    runtime.persistRoles(updated);
    return c.json({ roles: updated });
  });

  app.post('/api/scan', async (c) => {
    const body = (await c.req.json()) as {
      folderPath: string;
      skipVision?: boolean;
      forceRescan?: boolean;
      concurrency?: number;
      stream?: boolean;
    };

    await runtime.registry.discoverModels();
    const vision = body.skipVision ? undefined : runtime.registry.createVisionAnalyzer();
    const embeddings = runtime.registry.createEmbeddingGenerator();

    if (body.stream) {
      return streamSSE(c, async (stream) => {
        const summary = await runtime.scanner.scanDirectory(body.folderPath, {
          vision,
          embeddings,
          forceRescan: body.forceRescan,
          concurrency: body.concurrency,
          onProgress: (ev) => {
            void stream.writeSSE({ event: 'progress', data: JSON.stringify(ev) });
          },
        });
        await stream.writeSSE({ event: 'done', data: JSON.stringify(summary) });
      });
    }

    const summary = await runtime.scanner.scanDirectory(body.folderPath, {
      vision,
      embeddings,
      forceRescan: body.forceRescan,
      concurrency: body.concurrency,
    });
    return c.json(summary);
  });

  app.get('/api/assets', (c) => {
    const scanRoot = c.req.query('scanRoot');
    const assets = runtime.store.listAssets(scanRoot);
    return c.json({ assets });
  });

  app.get('/api/assets/:id/file', async (c) => {
    const asset = runtime.store.getAssetById(c.req.param('id'));
    if (!asset) {
      return c.json({ error: 'Asset not found' }, 404);
    }
    return serveFileWithRange(asset.filePath, c.req.header('Range'));
  });

  app.get('/api/shots/:id/keyframe', async (c) => {
    const found = runtime.store.getShotById(c.req.param('id'));
    if (!found) {
      return c.json({ error: 'Shot not found' }, 404);
    }
    return serveFileWithRange(found.shot.keyframePath, c.req.header('Range'));
  });

  app.get('/api/shots/search', async (c) => {
    const queryText = c.req.query('q');
    const embGen = runtime.registry.createEmbeddingGenerator();
    const queryEmbedding = queryText ? await embGen.embed(queryText) : undefined;
    const results = runtime.store.searchShots({
      scanRoot: c.req.query('scanRoot'),
      queryText,
      queryEmbedding,
      teamName: c.req.query('team'),
      gear: c.req.query('gear'),
      minActionScore: c.req.query('minAction') ? Number(c.req.query('minAction')) : undefined,
      limit: c.req.query('limit') ? Number(c.req.query('limit')) : 25,
    });
    return c.json({ results });
  });

  app.post('/api/patterns/generate', async (c) => {
    const body = (await c.req.json()) as { scanRoot?: string };
    const suggestions = await runtime.patternEngine.generateSuggestions(body.scanRoot);
    return c.json({ suggestions });
  });

  app.get('/api/patterns', (c) => {
    const suggestions = runtime.store.listSuggestions(c.req.query('scanRoot'));
    return c.json({ suggestions });
  });

  app.post('/api/search/web', async (c) => {
    const body = (await c.req.json()) as { query: string; maxResults?: number };
    const response = await runtime.webSearch.search(body.query, body.maxResults ?? 5);
    return c.json(response);
  });

  app.post('/api/plans/generate', async (c) => {
    const body = (await c.req.json()) as {
      prompt: string;
      scanRoot?: string;
      suggestionId?: string;
      mode?: string;
      aspectRatio?: string;
      targetDurationSec?: number;
      stream?: boolean;
    };

    const reqPayload = {
      prompt: body.prompt,
      scanRoot: body.scanRoot,
      suggestionId: body.suggestionId,
      mode: body.mode ? EngineModeSchema.parse(body.mode) : undefined,
      aspectRatio: body.aspectRatio ? AspectRatioSchema.parse(body.aspectRatio) : undefined,
      targetDurationSec: body.targetDurationSec,
    };

    if (body.stream) {
      return streamSSE(c, async (stream) => {
        const plan = await runtime.directorAgent.generatePlan(reqPayload, (step) => {
          void stream.writeSSE({ event: 'step', data: JSON.stringify(step) });
        });
        await stream.writeSSE({ event: 'plan', data: JSON.stringify(plan) });
      });
    }

    const plan = await runtime.directorAgent.generatePlan(reqPayload);
    return c.json({ plan });
  });

  app.get('/api/plans/:id', (c) => {
    const plan = runtime.store.getPlan(c.req.param('id'));
    if (!plan) {
      return c.json({ error: 'Plan not found' }, 404);
    }
    return c.json({ plan });
  });

  return app;
}
```

Create `apps/server/src/index.ts`:
```typescript
import { serve } from '@hono/node-server';
import { createServerApp } from './app.js';
import { createStudioRuntime } from './runtime.js';

const port = Number(process.env.KORE_PORT ?? 4310);
const runtime = createStudioRuntime();
const app = createServerApp(runtime);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Kore Content Generator API listening on http://localhost:${info.port}`);
});
```

Create `apps/server/src/cli.ts`:
```typescript
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  AspectRatioSchema,
  EngineModeSchema,
  ProviderIdSchema,
  type RoleTarget,
} from '@kore/contracts';
import { createStudioRuntime } from './runtime.js';

function parseProviderModelPair(spec: string): RoleTarget {
  const idx = spec.indexOf(':');
  if (idx === -1) {
    return { provider: 'lmstudio', modelId: spec };
  }
  const provider = ProviderIdSchema.parse(spec.slice(0, idx));
  const modelId = spec.slice(idx + 1);
  return { provider, modelId };
}

function readFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];
  const runtime = createStudioRuntime();

  try {
    await runtime.registry.discoverModels();

    if (command === 'models') {
      if (args[1] === 'set') {
        const visionSpec = readFlag(args, '--vision');
        const directorSpec = readFlag(args, '--director');
        const embSpec = readFlag(args, '--embeddings');
        const updated = runtime.registry.updateRoles({
          ...(visionSpec ? { vision: parseProviderModelPair(visionSpec) } : {}),
          ...(directorSpec ? { director: parseProviderModelPair(directorSpec) } : {}),
          ...(embSpec ? { embeddings: parseProviderModelPair(embSpec) } : {}),
        });
        runtime.persistRoles(updated);
        console.log('Updated active model roles:\n', JSON.stringify(updated, null, 2));
        return;
      }

      const models = await runtime.registry.discoverModels();
      console.log('Active Roles:\n', JSON.stringify(runtime.registry.getRoles(), null, 2));
      console.log(`\nDiscovered Models (${models.length}):`);
      for (const m of models) {
        const caps = [
          m.capabilities.vision ? 'vision' : null,
          m.capabilities.toolCalling ? 'tools' : null,
          m.capabilities.embeddings ? 'embeddings' : null,
        ]
          .filter(Boolean)
          .join(', ');
        console.log(`  - ${m.provider}:${m.modelId} [${caps}]`);
      }
      return;
    }

    if (command === 'scan') {
      const folderPath = args[1];
      if (!folderPath) {
        throw new Error('Usage: npm run cli -- scan "<folderPath>" [--no-vision] [--force] [--concurrency N]');
      }
      const skipVision = args.includes('--no-vision');
      const forceRescan = args.includes('--force');
      const concurrency = readFlag(args, '--concurrency')
        ? Number(readFlag(args, '--concurrency'))
        : 2;

      const summary = await runtime.scanner.scanDirectory(folderPath, {
        vision: skipVision ? undefined : runtime.registry.createVisionAnalyzer(),
        embeddings: runtime.registry.createEmbeddingGenerator(),
        forceRescan,
        concurrency,
        onProgress: (ev) => {
          console.log(`[${ev.stage}] (${ev.processedFiles}/${ev.totalFiles}) ${ev.message}`);
        },
      });
      console.log('\nScan Summary:\n', JSON.stringify(summary, null, 2));
      return;
    }

    if (command === 'patterns') {
      const folderPath = args[1];
      const suggestions = await runtime.patternEngine.generateSuggestions(folderPath);
      console.log(JSON.stringify(suggestions, null, 2));
      return;
    }

    if (command === 'search') {
      const query = args[1];
      if (!query) {
        throw new Error('Usage: npm run cli -- search "<query>"');
      }
      const res = await runtime.webSearch.search(query, 5);
      console.log(JSON.stringify(res, null, 2));
      return;
    }

    if (command === 'plan') {
      const instruction = args[1];
      if (!instruction) {
        throw new Error(
          'Usage: npm run cli -- plan "<instruction>" [--root <dir>] [--mode hype_reel|gear_showcase|event_recap|custom_creative] [--aspect 9:16|16:9|1:1|4:5] [--duration 20] [--out plan.json]'
        );
      }
      const modeRaw = readFlag(args, '--mode');
      const aspectRaw = readFlag(args, '--aspect');
      const durRaw = readFlag(args, '--duration');
      const scanRoot = readFlag(args, '--root');
      const outPath = readFlag(args, '--out');

      const plan = await runtime.directorAgent.generatePlan(
        {
          prompt: instruction,
          scanRoot,
          mode: modeRaw ? EngineModeSchema.parse(modeRaw) : undefined,
          aspectRatio: aspectRaw ? AspectRatioSchema.parse(aspectRaw) : undefined,
          targetDurationSec: durRaw ? Number(durRaw) : undefined,
        },
        (step) => {
          console.error(`[${step.phase}] ${step.detail}`);
        }
      );

      const serialized = JSON.stringify(plan, null, 2);
      if (outPath) {
        await writeFile(path.resolve(outPath), serialized, 'utf8');
        console.log(`Saved validated TimelinePlan (${plan.id}) to ${path.resolve(outPath)}`);
      } else {
        console.log(serialized);
      }
      return;
    }

    console.log(
      [
        'Kore Content Generator CLI (Sub-project 1)',
        'Commands:',
        '  npm run cli -- models',
        '  npm run cli -- models set [--vision provider:model] [--director provider:model] [--embeddings provider:model]',
        '  npm run cli -- scan "<folderPath>" [--no-vision] [--force] [--concurrency 2]',
        '  npm run cli -- patterns ["<folderPath>"]',
        '  npm run cli -- search "<query>"',
        '  npm run cli -- plan "<instruction>" [--root "<folderPath>"] [--mode hype_reel|gear_showcase|event_recap|custom_creative] [--out plan.json]',
      ].join('\n')
    );
  } finally {
    runtime.close();
  }
}

void main().catch((err) => {
  console.error('CLI Error:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
```

- [ ] **Step 4: Run full workspace test suite, typecheck, and live LM Studio + `Kore World Cup 2026` smoke check**

Run: `npm test`
Expected: PASS (all unit and integration tests across `@kore/contracts`, `@kore/media-scanner`, `@kore/ai-brain`, and `@kore/server` green).

Run: `npx tsc --noEmit -p packages/contracts/tsconfig.json && npx tsc --noEmit -p packages/media-scanner/tsconfig.json && npx tsc --noEmit -p packages/ai-brain/tsconfig.json && npx tsc --noEmit -p apps/server/tsconfig.json`
Expected: Exit code `0` with zero TypeScript errors.

Run live smoke verification on LM Studio discovery + World Cup sample folder:
```bash
npm run cli -- models
npm run cli -- scan "/Users/koreai/Downloads/Kore World Cup 2026/Houston Heat"
npm run cli -- patterns "/Users/koreai/Downloads/Kore World Cup 2026/Houston Heat"
```
Expected: Lists live LM Studio models, indexes `Houston Heat` video shots + photos into `.kore/index.sqlite` (and skips cached assets if run a second time), and outputs valid `ContentSuggestion` JSON.

- [ ] **Step 5: Commit server & CLI**

```bash
git add apps/server package-lock.json
git commit -m "feat(server): add Hono HTTP/SSE server, Range media streaming, and CLI runner"
```


