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
    try {
      if (toolName === 'search_shots') {
        const queryText = typeof args.query === 'string' ? args.query : undefined;
        let queryEmbedding: Float32Array | undefined;
        if (queryText) {
          try {
            const embGen = this.registry.createEmbeddingGenerator();
            queryEmbedding = await embGen.embed(queryText);
          } catch {
            queryEmbedding = undefined;
          }
        }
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

      if (toolName === 'list_team_summary') {
        const allShots = this.store.listAllShotsWithAssets(scanRoot);
        const teamStats = new Map<
          string,
          {
            shotCount: number;
            videoShotCount: number;
            imageShotCount: number;
            videoDurationSec: number;
            seenVideoAssetIds: Set<string>;
            sourceVideoDurationSec: number;
            gearCounts: Map<string, number>;
          }
        >();

        for (const { shot, asset } of allShots) {
          const team = shot.analysis?.teamName ?? asset.folderTags[0] ?? 'Uncategorized';
          const stat = teamStats.get(team) ?? {
            shotCount: 0,
            videoShotCount: 0,
            imageShotCount: 0,
            videoDurationSec: 0,
            seenVideoAssetIds: new Set<string>(),
            sourceVideoDurationSec: 0,
            gearCounts: new Map<string, number>(),
          };

          stat.shotCount += 1;
          if (asset.kind === 'video') {
            stat.videoShotCount += 1;
            stat.videoDurationSec += shot.durationSec > 0 ? shot.durationSec : asset.durationSec;
            if (!stat.seenVideoAssetIds.has(asset.id)) {
              stat.seenVideoAssetIds.add(asset.id);
              stat.sourceVideoDurationSec += asset.durationSec;
            }
          } else {
            stat.imageShotCount += 1;
          }

          for (const gear of shot.analysis?.detectedGear ?? []) {
            const trimmed = gear.trim();
            if (trimmed.length > 0) {
              stat.gearCounts.set(trimmed, (stat.gearCounts.get(trimmed) ?? 0) + 1);
            }
          }

          teamStats.set(team, stat);
        }

        const summary = [...teamStats.entries()]
          .map(([teamName, stat]) => ({
            teamName,
            shotCount: stat.shotCount,
            videoShotCount: stat.videoShotCount,
            imageShotCount: stat.imageShotCount,
            videoDurationSec: Number(stat.videoDurationSec.toFixed(2)),
            sourceVideoDurationSec: Number(stat.sourceVideoDurationSec.toFixed(2)),
            topDetectedGear: [...stat.gearCounts.entries()]
              .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
              .slice(0, 5)
              .map(([gearName]) => gearName),
          }))
          .sort((a, b) => b.shotCount - a.shotCount || b.videoDurationSec - a.videoDurationSec);

        return JSON.stringify({ teams: summary });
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
        if (!page.error && page.text.length > 0) {
          if (!collectedCitations.some((c) => c.url === url)) {
            collectedCitations.push({
              title: page.title.trim() || url,
              url,
              snippet: page.text.slice(0, 240),
              retrievedAt: new Date().toISOString(),
            });
          }
        }
        return JSON.stringify(page);
      }

      return JSON.stringify({ error: `Unknown tool "${toolName}"` });
    } catch (err) {
      return JSON.stringify({ error: err instanceof Error ? err.message : String(err) });
    }
  }

  async generatePlan(
    request: DirectorPlanRequest,
    onStep?: (event: DirectorStepEvent) => void
  ): Promise<TimelinePlan> {
    const matchedSuggestion = request.suggestionId
      ? (this.store
          .listSuggestions(request.scanRoot)
          .find((s) => s.id === request.suggestionId) ??
        (request.scanRoot
          ? this.store.listSuggestions().find((s) => s.id === request.suggestionId)
          : undefined))
      : undefined;

    const mode: EngineMode = request.mode ?? matchedSuggestion?.mode ?? 'hype_reel';
    const aspectRatio: AspectRatio =
      request.aspectRatio ?? matchedSuggestion?.recommendedAspectRatio ?? '9:16';
    const { width, height } = dimensionsForAspectRatio(aspectRatio);
    const targetSec = request.targetDurationSec ?? matchedSuggestion?.targetDurationSec ?? 20;
    const fps = 30 as const;
    const planId = `plan_${randomUUID().slice(0, 8)}`;

    const suggestionContext = matchedSuggestion
      ? `\nSelected Suggestion Card: ${JSON.stringify(matchedSuggestion)}`
      : '';

    const systemPrompt = [
      'You are the Kore AI Video Director Brain driving a Remotion composition engine.',
      'You can call tools one step at a time by replying ONLY with JSON: {"tool": "<tool_name>", "args": {...}}',
      'Available tools:',
      '- search_shots: {"query"?: string, "teamName"?: string, "gear"?: string, "kind"?: "video"|"image", "minActionScore"?: number, "limit"?: number}',
      '- list_team_summary: {} (returns per-team shot counts, video durations, and top detected gear)',
      '- get_asset_details: {"assetId": string}',
      '- web_search: {"query": string} (use when tournament standings, rosters, or live facts improve the video)',
      '- fetch_page: {"url": string}',
      '',
      'When ready to output the Remotion edit plan, reply ONLY with JSON: {"finalPlan": { ... }}',
      `Target parameters: id="${planId}", mode="${mode}", fps=${fps}, width=${width}, height=${height}, targetDurationSec=${targetSec}.`,
      'Exact finalPlan top-level shape:',
      '{"title": string, "directorNotes": string, "durationInFrames": number, "blocks": [...], "tracks": [...]}',
      'Exact SemanticBlock variants for `blocks` (used in "hype_reel", "gear_showcase", "event_recap" with `tracks: []`):',
      '- {"blockType": "hero_intro", "shotId": string, "headline": string, "subtitle"?: string, "badgeText"?: string, "durationSec": number}',
      '- {"blockType": "beat_montage", "cuts": [{"shotId": string, "durationSec": number, "captionText"?: string}], "transitionStyle": "flash"|"cut"|"whip_pan"|"slide_up"|"crossfade"|"glitch"}',
      '- {"blockType": "gear_callout", "shotId": string, "gearName": string, "teamBadge"?: string, "highlightLabel"?: string, "anchorXPct": number, "anchorYPct": number, "durationSec": number}',
      '- {"blockType": "stat_story_card", "shotId": string, "headline": string, "stats": [{"label": string, "value": string}], "durationSec": number}',
      '- {"blockType": "team_spotlight", "shotId": string, "supportingShotIds"?: string[], "teamName": string, "subtitle"?: string, "durationSec": number}',
      '- {"blockType": "outro_cta", "shotId": string, "headline": string, "ctaText": string, "eventTag"?: string, "durationSec": number}',
      'Exact Track variants for `tracks` (used directly in "custom_creative"):',
      '{"id": string, "trackType": "video_or_photo"|"overlay_graphic"|"typography"|"audio", "items": [{"id": string, "startFrame": number, "durationInFrames": number, "enterTransition": "cut"|"flash"|"crossfade"|"slide_up"|"whip_pan", "exitTransition": "none"|"crossfade", "keyframes": [{"frameOffset": number, "scale"?: number, "opacity"?: number, "x"?: number, "y"?: number, "easing": "spring"|"ease_out"|"linear"}], "payload": <Payload>}]}',
      'Exact item `payload` variants:',
      '- {"kind": "video_clip", "assetId": string, "shotId"?: string, "trimStartSec": number, "trimEndSec": number, "playbackRate": 1, "volume": 1, "fit": "cover"}',
      '- {"kind": "photo_motion", "assetId": string, "shotId"?: string, "motionPreset": "ken_burns_in"|"ken_burns_out"|"pan_right"|"pan_left", "fit": "cover", "frameStyle": "full"}',
      '- {"kind": "kinetic_text", "text": string, "animationStyle": "word_pop"|"stagger_lines"|"slam"|"typewriter"|"minimal_fade", "fontSizePx": number, "color": "#FFFFFF", "align": "center", "position": {"xPct": 50, "yPct": 50}}',
      '- {"kind": "graphic_badge", "variant": "lower_third"|"gear_pointer"|"stat_bar"|"scoreboard"|"glass_card", "primaryText": string, "secondaryText"?: string, "stats"?: [{"label": string, "value": string}], "position": {"xPct": 50, "yPct": 82}}',
      '- {"kind": "audio_cue", "builtInCue": "whoosh"|"sub_drop"|"camera_shutter"|"riser", "volume": 0.7}',
      'Rules for finalPlan:',
      '1. Every referenced assetId and shotId MUST come verbatim from the indexed media inventory.',
      '2. For modes "hype_reel", "gear_showcase", or "event_recap", populate `blocks` using the exact fields above and set `tracks: []`.',
      '3. For mode "custom_creative", set `blocks: []` and populate `tracks` directly using the exact `payload` variants above.',
      '4. Never use video_clip on an image asset (use photo_motion for images) or photo_motion on a video asset (use video_clip for videos). Ensure trimStartSec < trimEndSec <= assetDurationSec.',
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
    const maxSteps = 5;

    for (let step = 0; step < maxSteps; step += 1) {
      const isLastStep = step === maxSteps - 1;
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
          content: isLastStep
            ? `Tool result for ${envelope.tool}:\n${toolResult}\nTool budget reached. Emit {"finalPlan": {...}} now using the shots already available.`
            : `Tool result for ${envelope.tool}:\n${toolResult}\nContinue researching or emit {"finalPlan": ...}.`,
        });
        continue;
      }

      if (envelope?.kind === 'final') {
        candidatePlan = envelope.data;
        break;
      }

      // Ask model to emit valid JSON envelope unless we just hit the tool budget
      if (!isLastStep) {
        messages.push({
          role: 'user',
          content:
            'Reply ONLY with valid JSON: either {"tool": "...", "args": {...}} or {"finalPlan": {...}}.',
        });
      }
    }

    if (!candidatePlan) {
      if (messages[messages.length - 1]?.role !== 'user') {
        messages.push({
          role: 'user',
          content:
            'Tool budget reached. Emit {"finalPlan": {...}} now using the shots already available.',
        });
      }
      const forced = await this.completeMessages(messages);
      messages.push({ role: 'assistant', content: forced });
      const parsedForced = parseReActEnvelope(forced);
      if (parsedForced?.kind === 'final') {
        candidatePlan = parsedForced.data;
      } else {
        try {
          candidatePlan = JSON.parse(extractJsonPayload(forced)) as unknown;
        } catch {
          candidatePlan = null;
        }
      }
    }

    const enrichCandidateDefaults = (raw: unknown): Record<string, unknown> => {
      const obj =
        raw && typeof raw === 'object' && !Array.isArray(raw)
          ? ({ ...(raw as Record<string, unknown>) } as Record<string, unknown>)
          : {};
      obj.id = typeof obj.id === 'string' && obj.id.length > 0 ? obj.id : planId;
      obj.title =
        typeof obj.title === 'string' && obj.title.trim().length > 0
          ? obj.title
          : matchedSuggestion?.title ?? request.prompt.slice(0, 80);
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
      if (collectedCitations.length === 0) {
        obj.citations = [];
      } else {
        const verifiedByUrl = new Map(collectedCitations.map((c) => [c.url, c]));
        const rawCitations = Array.isArray(obj.citations) ? obj.citations : [];
        const filtered: Citation[] = [];
        const seenUrls = new Set<string>();

        for (const item of rawCitations) {
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            const rec = item as Record<string, unknown>;
            const url = typeof rec.url === 'string' ? rec.url : '';
            const verified = verifiedByUrl.get(url);
            if (verified && !seenUrls.has(url)) {
              seenUrls.add(url);
              filtered.push({
                title:
                  typeof rec.title === 'string' && rec.title.trim().length > 0
                    ? rec.title
                    : verified.title,
                url: verified.url,
                snippet: typeof rec.snippet === 'string' ? rec.snippet : verified.snippet,
                retrievedAt:
                  typeof rec.retrievedAt === 'string' && rec.retrievedAt.trim().length > 0
                    ? rec.retrievedAt
                    : verified.retrievedAt,
              });
            }
          }
        }

        obj.citations = filtered.length > 0 ? filtered : [...collectedCitations];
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
      let repairedCandidate: unknown = null;
      if (repairedEnv?.kind === 'final') {
        repairedCandidate = repairedEnv.data;
      } else {
        try {
          repairedCandidate = JSON.parse(extractJsonPayload(repairedRaw)) as unknown;
        } catch (err) {
          check = {
            valid: false,
            errors: [
              `Failed to parse repaired JSON: ${err instanceof Error ? err.message : String(err)}`,
            ],
          };
        }
      }
      if (repairedCandidate !== null) {
        check = validateAndNormalizeTimelinePlan(
          enrichCandidateDefaults(repairedCandidate),
          this.store
        );
      }
    }

    if (!check.valid) {
      throw new Error(`TimelinePlan validation failed after self-repair: ${check.errors.join('; ')}`);
    }

    this.store.savePlan(check.plan);
    onStep?.({ phase: 'completed', detail: `Generated valid plan "${check.plan.id}"` });
    return check.plan;
  }
}
