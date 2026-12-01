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
