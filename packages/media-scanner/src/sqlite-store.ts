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
      .prepare('SELECT fingerprint, analysis_complete FROM assets WHERE file_path = ?')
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
    analysisComplete: boolean,
  ): void {
    const resolvedScanRoot = path.resolve(scanRoot);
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
            indexed_at = excluded.indexed_at`,
        )
        .run(
          asset.id,
          resolvedScanRoot,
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
          asset.indexedAt,
        );

      for (const shot of shots) {
        this.db
          .prepare(
            `INSERT INTO shots (
              id, asset_id, shot_index, start_sec, end_sec, duration_sec, keyframe_path, analysis_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            shot.id,
            shot.assetId,
            shot.shotIndex,
            shot.startSec,
            shot.endSec,
            shot.durationSec,
            shot.keyframePath,
            shot.analysis ? JSON.stringify(shot.analysis) : null,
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
              'INSERT INTO shot_embeddings (shot_id, vector_blob, dimensions) VALUES (?, ?, ?)',
            )
            .run(shot.id, buf, vec.length);
        }
      }
    });

    tx();
  }

  pruneMissingAssets(scanRoot: string, discoveredFilePaths: Set<string>): number {
    const resolvedScanRoot = path.resolve(scanRoot);
    const existingAssets = this.db
      .prepare('SELECT id, file_path FROM assets WHERE scan_root = ?')
      .all(resolvedScanRoot) as Array<{ id: string; file_path: string }>;

    const staleAssets = existingAssets.filter((a) => !discoveredFilePaths.has(a.file_path));
    if (staleAssets.length === 0) {
      return 0;
    }

    const selectShotsStmt = this.db.prepare('SELECT id FROM shots WHERE asset_id = ?');
    const deleteFtsStmt = this.db.prepare('DELETE FROM shots_fts WHERE shot_id = ?');
    const deleteAssetStmt = this.db.prepare('DELETE FROM assets WHERE id = ?');

    const tx = this.db.transaction(() => {
      for (const asset of staleAssets) {
        const shotRows = selectShotsStmt.all(asset.id) as Array<{ id: string }>;
        for (const shot of shotRows) {
          deleteFtsStmt.run(shot.id);
        }
        deleteAssetStmt.run(asset.id);
      }
    });

    tx();
    return staleAssets.length;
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
          new Float32Array(copy.buffer, copy.byteOffset, r.dimensions),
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
            'INSERT INTO pattern_suggestions (id, scan_root, suggestion_json, created_at) VALUES (?, ?, ?, ?)',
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
         ON CONFLICT(id) DO UPDATE SET plan_json = excluded.plan_json`,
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
