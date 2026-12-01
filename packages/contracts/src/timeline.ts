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
