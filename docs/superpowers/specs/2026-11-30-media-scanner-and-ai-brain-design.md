# Sub-project 1 Design Spec: Media Scanner & Swappable AI Director Brain

**Date:** 2026-11-30  
**Repository:** `kore-content-generator`  
**Status:** Draft for User Review  

---

## 1. Context & Overall System Roadmap

Kore Content Generator is an AI-driven video studio that scans local event and brand media libraries (such as `/Users/koreai/Downloads/Kore World Cup 2026`), spots visual and narrative patterns across teams and gear, researches live event context on the web, and drives Remotion to preview and render polished video content from text or voice instructions using swappable local (LM Studio) or cloud AI models.

The system is decomposed into three sequential sub-projects sharing one TypeScript monorepo:

1. **Sub-project 1 — Media Scanner & Swappable AI Brain *(this specification)*:** Indexes local video/photo folders with scene-cut and audio-peak precision, runs vision tagging and embeddings cached in SQLite, detects cross-folder patterns, performs internet searches, exposes hot-swappable LM Studio + cloud model routing, and compiles validated `TimelinePlan` JSON documents via a local HTTP/SSE API and CLI.
2. **Sub-project 2 — Remotion Composition & Render Engine:** Consumes `TimelinePlan` JSON to render frame-accurate video cuts, photo motion, kinetic typography, branded graphics, and transitions inside `@remotion/player` (live preview) and `@remotion/renderer` (MP4 export).
3. **Sub-project 3 — Multimodal Studio Interface (Text + Voice):** Web studio combining folder/shot exploration, suggestion cards, voice + text director chat, live model switcher, interactive plan adjustments, and embedded Remotion preview.

---

## 2. Goals & Non-Goals (Sub-project 1)

### Goals
- Crawl arbitrary local directories containing videos (`.mp4`, `.mov`, `.mkv`, `.webm`) and photos (`.jpg`, `.jpeg`, `.png`, `.webp`) without mutating source files.
- Extract stream metadata via `ffprobe`, split videos into scene-accurate shots with representative keyframes and audio RMS energy peaks via `ffmpeg`, and cache all results incrementally in SQLite so unchanged files are skipped on repeat scans.
- Analyze keyframes and photos with a configurable vision model and index semantic embeddings locally so assets and shots are searchable by gear, team, action intensity, framing, and natural-language queries.
- Support seamless runtime model swapping across **LM Studio** (`http://localhost:1234/v1` auto-discovery) and **commercial cloud providers** (**OpenAI**, **Anthropic**, **Google Gemini**, **OpenRouter**) with independent model assignments for `vision`, `embeddings`, and `director` roles.
- Provide built-in internet search (`web_search` + `fetch_page`) that works out of the box with zero API keys (DuckDuckGo HTML search + Readability text extraction) and upgrades automatically when `TAVILY_API_KEY`, `BRAVE_SEARCH_API_KEY`, or `EXA_API_KEY` is configured.
- Detect cross-folder visual and metadata patterns to generate ready-to-run **Content Suggestions** across three preset engines (**A: Social Hype Reels & Team Spotlights**, **B: Brand & Gear Pattern Cuts**, **C: Event Recaps & Stat Stories**), while supporting a fourth **Freeform Creative Director (`custom_creative`)** mode built from composable visual primitives.
- Output self-validated, frame-accurate `TimelinePlan` JSON guaranteed to reference real indexed assets within valid source clip durations.
- Ship an HTTP/SSE server (`apps/server`) and CLI (`npm run cli -- <command>`) so Sub-project 1 can be exercised end-to-end immediately.

### Non-Goals (Deferred to Sub-projects 2 & 3)
- Rendering React Remotion compositions, `@remotion/player` browser previews, or MP4 exports (Sub-project 2).
- Browser UI workspace, microphone capture, and voice STT/TTS controls (Sub-project 3).

---

## 3. Monorepo Layout & Module Boundaries

The repository uses `npm` workspaces with strict TypeScript (`strict: true`, Node `>=22`, ESM):

```text
kore-content-generator/
├── package.json
├── tsconfig.base.json
├── .env.example
├── packages/
│   ├── contracts/         # @kore/contracts — Shared Zod schemas & TypeScript types
│   ├── media-scanner/     # @kore/media-scanner — ffprobe/ffmpeg pipeline + SQLite index
│   └── ai-brain/          # @kore/ai-brain — Model router, web search, pattern engine, planner
└── apps/
    └── server/            # @kore/server — Hono HTTP/SSE API + standalone CLI runner
```

*(Sub-project 2 will add `packages/remotion-engine`, and Sub-project 3 will add `apps/studio-web`.)*

### Module Responsibilities & Dependencies
- **`@kore/contracts`:** Zero runtime dependencies besides `zod`. Defines every wire type, database projection, model configuration, pattern suggestion, and `TimelinePlan` schema.
- **`@kore/media-scanner`:** Depends on `@kore/contracts` and `better-sqlite3`. Accepts narrow `VisionAnalyzer` and `EmbeddingGenerator` interfaces injected by the caller so the scanner has zero direct dependency on specific LLM SDKs and can be unit-tested with deterministic mocks.
- **`@kore/ai-brain`:** Depends on `@kore/contracts`, Vercel AI SDK (`ai`, `@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/google`, `@ai-sdk/openai-compatible`), and read-only query interfaces over the media index. Owns provider discovery, role routing, JSON-repair/ReAct fallbacks for local models, web search tools, pattern synthesis, and the 4-mode Director Agent.
- **`@kore/server`:** Depends on `@kore/contracts`, `@kore/media-scanner`, `@kore/ai-brain`, and `hono`. Wires concrete vision/embedding/director providers into the scanner and exposes both REST/SSE endpoints and CLI commands.

---

## 4. Shared Schemas & Contracts (`@kore/contracts`)

### 4.1 Indexed Media Entities

- **`MediaAsset`:**
  - `id`: deterministic string (`sha256` of normalized absolute path, 16-char hex prefix)
  - `filePath`: absolute path on disk
  - `relativePath`: path relative to scanned root (e.g., `Houston Heat/Houston Heat WC 26'.mp4` or `Other JT Teams/Teams w/JT Goggles/_31A4013.jpg`)
  - `folderTags`: string array derived from parent folder names (e.g., `["Other JT Teams", "Teams w/JT Goggles"]`)
  - `kind`: `'video' | 'image'`
  - `fingerprint`: `"{sizeBytes}:{mtimeMs}"` for O(1) incremental delta checks
  - `width`, `height`, `aspectRatio`: numeric dimensions
  - `durationSec`: number (`0` for still images)
  - `fps`: number | null
  - `videoCodec`: string | null, `hasAudio`: boolean
  - `audioPeaksSec`: `number[]` (timestamps in seconds of local RMS energy peaks for beat/impact cutting)
  - `createdAt`, `indexedAt`: ISO-8601 strings

- **`VideoShot`:** *(1-to-many per video `MediaAsset`; still images also receive 1 synthetic `shotIndex: 0` record so search and planning query a unified shot table)*
  - `id`: `"{assetId}_s{shotIndex}"`
  - `assetId`: foreign key to `MediaAsset.id`
  - `shotIndex`: integer (`0..N`)
  - `startSec`, `endSec`, `durationSec`: float timestamps
  - `keyframePath`: absolute path to cached 768px JPEG preview frame in `.kore/cache/keyframes/`
  - `analysis`: `VisualAnalysis | null`

- **`VisualAnalysis`:**
  - `caption`: concise 1–2 sentence visual description
  - `teamName`: inferred team name combining folder context + visual cues (nullable)
  - `subjects`: `string[]` (e.g., `["snake player", "breakout sprint", "coach huddle"]`)
  - `detectedGear`: `string[]` (e.g., `["JT Proflex goggles", "paintball marker", "custom jersey"]`)
  - `shotFraming`: `'extreme_closeup' | 'closeup' | 'medium' | 'wide' | 'crowd_or_venue'`
  - `actionScore`: integer `1..10` (`10` = peak mid-air dive / bunker elimination / celebration)
  - `dominantColors`: `string[]` (hex or color names for theme matching)
  - `qualityFlags`: `Array<'sharp' | 'motion_blur' | 'underexposed' | 'vertical_native' | 'horizontal_native'>`

### 4.2 Swappable Model Configuration

- **`ProviderId`:** `'lmstudio' | 'openai' | 'anthropic' | 'gemini' | 'openrouter'`
- **`ModelDescriptor`:**
  - `provider`: `ProviderId`
  - `modelId`: string (e.g., `nvidia/nemotron-3.5-super-vl`, `openai/gpt-oss-120b`, `claude-sonnet-4-5`, `gpt-4.1`, `gemini-2.5-pro`)
  - `capabilities`: `{ vision: boolean; toolCalling: boolean; embeddings: boolean }`
- **`ModelRoleConfig`:**
  - `vision`: `{ provider: ProviderId; modelId: string }`
  - `embeddings`: `{ provider: ProviderId; modelId: string }`
  - `director`: `{ provider: ProviderId; modelId: string; temperature?: number }`
  - `lmStudioBaseUrl`: string (default `http://localhost:1234/v1`)

### 4.3 Pattern Clusters & Content Suggestions

- **`EngineMode`:** `'hype_reel' | 'gear_showcase' | 'event_recap' | 'custom_creative'`
- **`ContentSuggestion`:**
  - `id`: string
  - `mode`: `'hype_reel' | 'gear_showcase' | 'event_recap'`
  - `title`: short punchy pitch (e.g., *"JT Goggles Across 6 Pro Teams — World Cup Gear Cut"*)
  - `rationale`: explanation of the detected pattern (e.g., *"Detected JT goggles in 27 shots across Outlaws AP, Houston Heat, X-Factor, and Chicago Aftershock with avg action score 8.2"*)
  - `recommendedAspectRatio`: `'9:16' | '16:9' | '1:1' | '4:5'`
  - `targetDurationSec`: number
  - `candidateShotIds`: `string[]`
  - `suggestedWebQueries`: `string[]` (e.g., `["NXL World Cup 2026 pro division standings results"]`)

### 4.4 The Hybrid `TimelinePlan` Contract (Output to Remotion)

Every plan produced by the AI Brain conforms to `TimelinePlanSchema`:

- **Top-Level Metadata:**
  - `id`, `title`, `createdAt`, `mode` (`EngineMode`)
  - `fps`: `24 | 30 | 60` (default `30`)
  - `width`, `height`: pixel canvas (e.g., `1080x1920` for `9:16`, `1920x1080` for `16:9`, `1080x1080` for `1:1`)
  - `durationInFrames`: positive integer
  - `theme`: `{ primaryColor: string; accentColor: string; backgroundColor: string; headingFont: string; bodyFont: string }`
  - `directorNotes`: string summarizing narrative arc and pacing choices
  - `citations`: `Array<{ title: string; url: string; snippet: string; retrievedAt: string }>` for any web-sourced stats/facts

- **Semantic Blocks (`blocks[]` — Optional High-Level Authoring for Preset Engines A, B, C):**
  - Discriminated union over `blockType`:
    - `'hero_intro'` (headline, subtitle, background `shotId`, badge text)
    - `'beat_montage'` (ordered `shotIds` with `trimStartSec`/`trimEndSec`, cut cadence, transition preset)
    - `'gear_callout'` (`shotId`, gear name, team badge, callout anchor coordinates, highlight label)
    - `'stat_story_card'` (`shotId`, headline, stat items `Array<{ label: string; value: string }>`, citation URL)
    - `'team_spotlight'` (team name, division/result subtitle, primary video `shotId` + supporting photo `shotIds`)
    - `'outro_cta'` (headline, call-to-action text, brand/event tag, background `shotId`)
  - A deterministic **Plan Compiler** in `@kore/ai-brain` expands `blocks[]` into explicit `tracks[]` so Sub-project 2's Remotion engine renders **one unified track model** regardless of whether the plan originated from Preset Engines A/B/C or Path D (`custom_creative`).

- **Explicit Composable Tracks (`tracks[]` — Universal Execution Graph & Direct Authoring for Path D):**
  - Ordered bottom-to-top Z-order tracks (`trackType: 'video_or_photo' | 'overlay_graphic' | 'typography' | 'audio'`).
  - Each track contains `items[]` with `id`, `startFrame`, `durationInFrames`, `enterTransition` / `exitTransition` (`'none' | 'cut' | 'crossfade' | 'flash' | 'whip_pan' | 'slide_up' | 'slide_left' | 'glitch'`), declarative `keyframes` (`Array<{ frameOffset: number; x?: number; y?: number; scale?: number; rotationDeg?: number; opacity?: number; blurPx?: number; easing?: 'linear' | 'spring' | 'ease_out' | 'ease_in_out' }>`), optional `NormalizedRect` (`{ xPct: number; yPct: number; widthPct: number; heightPct: number }` in `0..100` canvas percentages, defaulting to full-frame `{ xPct: 0, yPct: 0, widthPct: 100, heightPct: 100 }`), and a discriminated `payload`:
    1. **`video_clip`:** `{ assetId: string; shotId?: string; trimStartSec: number; trimEndSec: number; playbackRate: number; volume: number; fit: 'cover' | 'contain'; layoutRect?: NormalizedRect }`
    2. **`photo_motion`:** `{ assetId: string; shotId?: string; motionPreset: 'ken_burns_in' | 'ken_burns_out' | 'pan_right' | 'pan_left' | 'custom_keyframes'; fit: 'cover' | 'contain'; frameStyle?: 'full' | 'polaroid' | 'rounded_card'; layoutRect?: NormalizedRect }`
    3. **`kinetic_text`:** `{ text: string; animationStyle: 'word_pop' | 'stagger_lines' | 'typewriter' | 'slam' | 'minimal_fade'; fontSizePx: number; color: string; strokeColor?: string; align: 'left' | 'center' | 'right'; position: { xPct: number; yPct: number } }`
    4. **`graphic_badge`:** `{ variant: 'lower_third' | 'gear_pointer' | 'stat_bar' | 'scoreboard' | 'glass_card' | 'divider_flash'; primaryText: string; secondaryText?: string; stats?: Array<{ label: string; value: string }>; accentColor?: string; position: { xPct: number; yPct: number } }`
    5. **`audio_cue`:** `{ sourceAssetId?: string; builtInCue?: 'whoosh' | 'sub_drop' | 'camera_shutter' | 'riser'; trimStartSec?: number; volume: number; duckBackgroundTo?: number }`

*(Per workspace rules, every `switch` over `EngineMode`, `blockType`, `trackType`, and `payload.kind` enforces an exhaustive `never` check in the `default` branch.)*

---

## 5. Subsystem Design Details

### 5.1 Media Scanner Pipeline (`@kore/media-scanner`)

1. **Directory Crawl & Delta Check:**
   - Recursively walks target directory, ignoring hidden dot-files (`.DS_Store`, `.kore`).
   - Computes `fingerprint = "${stat.size}:${stat.mtimeMs}"`. If SQLite already holds an `assets` row with matching `filePath`, `fingerprint`, and `analysis_complete = 1` (unless `forceRescan: true`), skips processing immediately.
2. **Metadata & Audio Peak Extraction (`ffprobe` + `ffmpeg`):**
   - Videos: runs `ffprobe -v error -show_format -show_streams -of json` to extract dimensions, rotation tags, codec, FPS, audio presence, and exact duration.
   - Audio Peaks: if an audio stream exists, runs `ffmpeg` `astats=metadata=1:reset=1` (100ms windows) to extract local RMS dB maxima separated by at least `0.4s`, storing top peak timestamps in `audioPeaksSec`.
3. **Scene-Aware Shot Segmentation (`ffmpeg`):**
   - Runs `ffmpeg -i <video> -vf "select='gt(scene,0.28)',showinfo" -f null -` and parses `pts_time` from `showinfo` stderr to determine shot boundaries `[0, t1, t2, ..., duration]`, merging micro-cuts shorter than `0.8s` into the adjacent shot.
   - **Single-Take Fallback:** If zero scene cuts are found on a video longer than `6s`, automatically partitions into `4.5s` segments snapped within `±0.5s` to the nearest `audioPeaksSec` timestamp.
   - Extracts one 768px-max-dimension JPEG keyframe at the midpoint of each `VideoShot` (and one 768px preview JPEG for each photo `MediaAsset`) into `<workspace>/.kore/cache/keyframes/<shotId>.jpg`.
4. **Vision Tagging & Embeddings:**
   - Processes unanalyzed shots through a bounded concurrency pool (default concurrency `2` for LM Studio local models to avoid VRAM thrashing; `6` for cloud APIs).
   - Sends the 768px JPEG + folder path context (`relativePath`, `folderTags`) to `VisionAnalyzer.analyzeShot()`, storing the structured `VisualAnalysis` JSON in SQLite.
   - Concatenates `[teamName, folderTags, caption, subjects, detectedGear, shotFraming]` into a searchable document string and calls `EmbeddingGenerator.embed()`, storing the normalized `Float32Array` vector as a SQLite `BLOB` alongside an FTS5 virtual table (`shots_fts`) for hybrid keyword + cosine-similarity search.
5. **SQLite Storage Layout (`.kore/index.sqlite`):**
   - Tables: `scan_roots`, `assets`, `shots`, `shots_fts` (SQLite FTS5), `shot_embeddings`, `pattern_suggestions`, `saved_plans`.
   - Emits real-time `ScanProgressEvent` updates (`discovered`, `probing`, `extracting_shots`, `analyzing_vision`, `embedding`, `completed`, `warning`) consumed by CLI progress bars and SSE streams.

### 5.2 Swappable AI Router & Local-Model Resilience (`@kore/ai-brain`)

1. **Provider Discovery & Role Registry:**
   - **LM Studio:** Queries `GET ${lmStudioBaseUrl}/models` with a 2-second timeout. Classifies discovered model IDs heuristically (`vl`, `vision`, `gemma-4`, `qwen2.5-vl`, `nemotron.*vl`, `pixtral`, `llava` → `vision: true`; `embed`, `nomic` → `embeddings: true`) and allows explicit user override.
   - **Cloud Providers:** Registers OpenAI, Anthropic, Google Gemini, and OpenRouter models when their respective environment variables (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENROUTER_API_KEY`) or runtime settings are supplied.
   - **Default Local Bootstrap:** When LM Studio is reachable and no cloud overrides are set, defaults `embeddings` to `text-embedding-nomic-embed-text-v1.5` (with deterministic TF-IDF/FTS5 fallback if no embedding model is loaded), `vision` to the first detected VL model (e.g., `nvidia/nemotron-3.5-super-vl` or `gemma-4-31b-it-qat`), and `director` to the strongest available reasoning/instruct model.
2. **Two-Tier Structured Output & Tool Execution:**
   - **Tier 1 (Native):** Attempts Vercel AI SDK `generateText` / `generateObject` with native tool definitions and JSON schema.
   - **Tier 2 (Local Model Fallback):** If an LM Studio model throws an unsupported `response_format` / `tools` error or emits markdown-wrapped/malformed JSON, transparently retries using a structured system-prompt protocol:
     - Extracts JSON blocks from markdown fences or `<json>...</json>` tags, strips trailing commas/comments, validates with Zod, and performs 1 targeted repair prompt containing the formatted Zod error issues if validation fails.
     - Executes tool calls via a compact JSON action envelope (`{ "tool": "web_search", "args": { ... } }`) capped at 6 agent steps so any instruction-tuned local model can search the web and query media reliably.

### 5.3 Pluggable Internet Search (`@kore/ai-brain/search`)

- Exposes two agent tools:
  - `web_search({ query: string, maxResults?: number })` → returns `Array<{ title, url, snippet, sourceProvider }>`.
  - `fetch_page({ url: string, maxChars?: number })` → fetches HTML with a clean User-Agent, strips scripts/nav/boilerplate into readable text (capped at `6,000` chars), and records the URL for citation tracking.
- **Provider Priority Chain:**
  1. `TavilySearchAdapter` (if `TAVILY_API_KEY` set)
  2. `BraveSearchAdapter` (if `BRAVE_SEARCH_API_KEY` set)
  3. `ExaSearchAdapter` (if `EXA_API_KEY` set)
  4. `DuckDuckGoLiteAdapter` (zero-key default using DuckDuckGo HTML/Lite endpoint)
- Every call enforces an `8,000ms` `AbortSignal.timeout`. If the primary adapter fails or times out, falls through to the next available adapter; if offline, returns a structured `{ offline: true, message }` result so the Director Agent continues planning with local media metadata instead of failing.

### 5.4 Pattern Recognition & 4-Mode Director Agent

1. **Pattern Engine (`generateSuggestions`):**
   - Runs deterministic SQL aggregations + cosine-similarity clustering across all indexed shots in a scan root:
     - **Engine A (`hype_reel`) detectors:** Groups high-action shots (`actionScore >= 7`) per team folder and across top rival folders, prioritizing native vertical (`9:16`) video clips with strong audio peaks.
     - **Engine B (`gear_showcase`) detectors:** Aggregates normalized `detectedGear` frequency across distinct `teamName` folders; whenever a gear item (e.g., JT Goggles, markers) spans `>= 2` teams and `>= 5` shots, creates a cross-team gear pattern cluster.
     - **Engine C (`event_recap`) detectors:** Identifies multi-team tournament coverage (`>= 3` team folders) and pairs top representative clips/photos per team with suggested web search queries for event results/standings.
   - Passes the compact cluster summaries to the `director` model to synthesize human-friendly `ContentSuggestion` cards persisted in SQLite.

2. **Director Agent & Self-Healing Timeline Validator:**
   - Accepts `{ prompt: string, scanRootId?: string, suggestionId?: string, mode?: EngineMode, aspectRatio?: '9:16' | '16:9' | '1:1' | '4:5', targetDurationSec?: number }`.
   - Agent tools available during planning:
     - `search_shots`: hybrid FTS5 + vector cosine search with filters (`teamName`, `kind`, `minActionScore`, `gear`, `aspectRatio`).
     - `list_team_summary`: folder/team counts, available video durations, and top gear tags.
     - `get_asset_details`: full shot list and `audioPeaksSec` for specific assets.
     - `web_search` & `fetch_page`: live internet research for tournament context, standings, rosters, or brand copy.
   - **Compilation & Validation Gate:**
     1. If the model authors `blocks[]` (Modes A/B/C), the **Plan Compiler** deterministically calculates frame offsets, transitions, overlays, and Ken Burns parameters to populate `tracks[]`. If Mode D (`custom_creative`), the model authors `tracks[]` directly (or mixes blocks + custom overlay tracks).
     2. **Timeline Validator** verifies:
        - `TimelinePlanSchema.safeParse(plan)` succeeds.
        - Every `assetId` and `shotId` exists in SQLite.
        - Every `video_clip` obeys `0 <= trimStartSec < trimEndSec <= asset.durationSec` and `(durationInFrames / fps) * playbackRate <= (trimEndSec - trimStartSec) + 0.05`.
        - Every item satisfies `startFrame >= 0` and `startFrame + durationInFrames <= plan.durationInFrames`.
     3. On any violation, returns exact structured error feedback to the `director` model for one self-repair turn; if any minor clip trim slightly overflows after retry, clamps `trimEndSec` safely to `asset.durationSec` rather than crashing.

### 5.5 Server API & Standalone CLI (`@kore/server`)

- **HTTP / SSE Endpoints (Default port `4310`):**
  - `GET /api/health` — `ffmpeg`/`ffprobe` check, SQLite status, LM Studio reachability, configured cloud providers.
  - `GET /api/models` & `PUT /api/models/roles` — list live LM Studio + cloud models and hot-swap `vision`, `embeddings`, and `director` assignments.
  - `POST /api/scan` (SSE stream or JSON) — start/resume incremental scan of a folder path and stream progress events.
  - `GET /api/assets`, `GET /api/assets/:id/file` (HTTP `Range`-enabled media stream for Remotion compatibility), `GET /api/shots/:id/keyframe`, & `GET /api/shots/search` — inspect indexed media, stream source files/keyframes, and run hybrid semantic shot queries.
  - `POST /api/patterns/generate` & `GET /api/patterns` — generate and list `ContentSuggestion` cards for Engines A, B, and C.
  - `POST /api/search/web` — standalone test endpoint for the pluggable web search tool.
  - `POST /api/plans/generate` & `GET /api/plans/:id` — run the 4-mode Director Agent (streaming agent reasoning/tool steps via SSE) and persist/return the validated `TimelinePlan` JSON.
- **CLI Runner (`npm run cli -- <command>`):**
  - `npm run cli -- scan "<folderPath>"` — runs incremental scan with live terminal progress summary.
  - `npm run cli -- models` / `npm run cli -- models set --vision <provider:model> --director <provider:model> --embeddings <provider:model>` — inspects and swaps LM Studio / cloud models.
  - `npm run cli -- patterns "<folderPath>"` — prints detected patterns and Suggestion Cards (A, B, C).
  - `npm run cli -- plan "<instruction>" --mode <hype_reel|gear_showcase|event_recap|custom_creative> --out plan.json` — runs full agentic research + planning and writes validated Remotion `TimelinePlan` JSON.

---

## 6. Error Handling & Edge Cases

- **Missing `ffmpeg` / `ffprobe`:** Checked at startup with clear installation message (`brew install ffmpeg`) before any scan begins.
- **Corrupt / Unreadable Media File:** Caught per-file; recorded in `scanResult.warnings[]` while remaining files continue indexing.
- **Vision Capability Mismatch:** Before scanning a batch, runs a 1x1 probe or capability check; if the configured `vision` model rejects image content parts, aborts the vision pass early with a list of valid VL models currently available in LM Studio / cloud rather than failing 100 times.
- **HEVC / Rotation Metadata:** Reads display matrix rotation tags from `ffprobe` so vertical `1080x1920` clips rotated via container metadata report accurate portrait dimensions (`width < height`) to the planner and Remotion contract.
- **Empty Web Search / Offline Machine:** Degrades cleanly to local-only context with explicit note in `directorNotes` and zero fabricated `citations`.

---

## 7. Testing & Verification Strategy

1. **Unit & Contract Tests (`vitest` across all packages):**
   - `@kore/contracts`: Zod validation coverage for all 4 `EngineMode` variants, exhaustive switch helpers, and edge-case keyframe/trim schemas.
   - `@kore/media-scanner`: Parsers for `ffprobe` JSON (including rotated portrait HEVC streams), `ffmpeg` `showinfo` scene timestamps, `astats` audio peak extraction, single-take window fallback, and SQLite incremental fingerprint skip behavior using temp fixtures.
   - `@kore/ai-brain`: Provider discovery parser (mocked LM Studio `/v1/models` payload), JSON-repair + ReAct fallback loop for local models, DuckDuckGo + API search fallback chain, pattern-clustering logic, Plan Compiler (`blocks[] -> tracks[]`), and Timeline Validator bounds checking/self-repair.
2. **End-to-End Live Verification on `/Users/koreai/Downloads/Kore World Cup 2026`:**
   - Run `npm run cli -- scan "/Users/koreai/Downloads/Kore World Cup 2026"` using local LM Studio vision + embedding models; verify `.kore/index.sqlite` populates assets, scene-cut shots, audio peaks, and vision tags, and verify a second run completes via incremental cache skip.
   - Run `npm run cli -- patterns "/Users/koreai/Downloads/Kore World Cup 2026"` and verify concrete Suggestion Cards are generated for Engine A (team hype reel), Engine B (gear pattern cut), and Engine C (World Cup recap).
   - Verify runtime model swapping (`PUT /api/models/roles` / `npm run cli -- models set`) and generate validated `TimelinePlan` JSON outputs across Preset Modes and Path D (`custom_creative`), including at least one plan using live `web_search` citations.
