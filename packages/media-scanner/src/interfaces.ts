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
