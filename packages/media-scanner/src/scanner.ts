import { createHash } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { assertNever, type MediaAsset, type MediaKind, type VideoShot } from '@kore/contracts';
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

async function crawlMediaFiles(
  dirPath: string,
): Promise<Array<{ filePath: string; kind: MediaKind }>> {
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
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  const safeConcurrency =
    Number.isFinite(concurrency) && concurrency >= 1 ? Math.min(16, Math.trunc(concurrency)) : 1;
  let cursor = 0;
  const runners = Array.from({ length: safeConcurrency }, async () => {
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
    this.store.pruneMissingAssets(resolvedRoot, new Set(files.map((f) => f.filePath)));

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

        switch (kind) {
          case 'video': {
            const extracted = await extractVideoShotsAndPeaks(
              filePath,
              assetId,
              probe.durationSec,
              probe.hasAudio,
              this.keyframeDir,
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
            break;
          }
          case 'image': {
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
            break;
          }
          default:
            assertNever(kind);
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
            shot.analysis = await options.vision.analyzeShot({
              keyframePath: shot.keyframePath,
              relativePath,
              folderTags,
            });
          }

          if (options.embeddings) {
            options.onProgress?.({
              stage: 'embedding',
              message: `Embedding ${shots.length} analyzed shot(s) for ${relativePath}`,
              processedFiles,
              totalFiles: files.length,
              filePath,
            });

            for (const shot of shots) {
              const analysis = shot.analysis;
              const docText = [
                relativePath,
                ...folderTags,
                analysis?.teamName ?? '',
                analysis?.caption ?? '',
                ...(analysis?.subjects ?? []),
                ...(analysis?.detectedGear ?? []),
                analysis?.shotFraming ?? '',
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
          Boolean(options.vision),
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
