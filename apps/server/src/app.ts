import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import {
  AspectRatioSchema,
  EngineModeSchema,
  MediaKindSchema,
  ModelRoleConfigSchema,
  RoleTargetSchema,
  type ModelRoleConfig,
} from '@kore/contracts';
import { ensureMediaBinaries } from '@kore/media-scanner';
import type { StudioRuntime } from './runtime.js';

function mimeTypeForPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.mp4' || ext === '.m4v') {
    return 'video/mp4';
  }
  if (ext === '.mov') {
    return 'video/quicktime';
  }
  if (ext === '.webm') {
    return 'video/webm';
  }
  if (ext === '.mkv') {
    return 'video/x-matroska';
  }
  if (ext === '.png') {
    return 'image/png';
  }
  if (ext === '.webp') {
    return 'image/webp';
  }
  return 'image/jpeg';
}

async function serveFileWithRange(filePath: string, rangeHeader?: string): Promise<Response> {
  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch {
    return Response.json({ error: 'Media file not found on disk' }, { status: 404 });
  }

  const total = fileStat.size;
  const contentType = mimeTypeForPath(filePath);

  if (rangeHeader && rangeHeader.startsWith('bytes=')) {
    const spec = rangeHeader.slice('bytes='.length).trim();
    const dashIdx = spec.indexOf('-');
    if (dashIdx !== -1) {
      const startStr = spec.slice(0, dashIdx).trim();
      const endStr = spec.slice(dashIdx + 1).trim();
      let start = Number.NaN;
      let end = Number.NaN;

      if (startStr === '' && endStr !== '') {
        const suffixLen = Number(endStr);
        if (Number.isInteger(suffixLen) && suffixLen > 0 && total > 0) {
          start = Math.max(0, total - suffixLen);
          end = total - 1;
        }
      } else if (startStr !== '') {
        start = Number(startStr);
        end = endStr !== '' ? Math.min(total - 1, Number(endStr)) : total - 1;
      }

      if (
        Number.isInteger(start) &&
        Number.isInteger(end) &&
        start >= 0 &&
        start <= end &&
        start < total
      ) {
        const chunkSize = end - start + 1;
        const nodeStream = createReadStream(filePath, { start, end });
        const webStream = Readable.toWeb(nodeStream) as unknown as ReadableStream;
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

      return new Response(null, {
        status: 416,
        headers: {
          'Content-Range': `bytes */${total}`,
          'Accept-Ranges': 'bytes',
        },
      });
    }
  }

  const nodeStream = createReadStream(filePath);
  const webStream = Readable.toWeb(nodeStream) as unknown as ReadableStream;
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

  app.onError((err, c) => {
    if (err.name === 'ZodError' || err instanceof SyntaxError) {
      return c.json({ error: err.message }, 400);
    }
    return c.json({ error: err.message || 'Internal server error' }, 500);
  });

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
    const patch: Partial<ModelRoleConfig> = {};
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
      patch.lmStudioBaseUrl = ModelRoleConfigSchema.shape.lmStudioBaseUrl.parse(
        body.lmStudioBaseUrl
      );
    }
    const updated = runtime.registry.updateRoles(patch);
    runtime.persistRoles(updated);
    return c.json({ roles: updated });
  });

  app.post('/api/scan', async (c) => {
    const body = (await c.req.json()) as {
      folderPath?: string;
      skipVision?: boolean;
      forceRescan?: boolean;
      concurrency?: number;
      stream?: boolean;
    };

    if (!body.folderPath || body.folderPath.trim().length === 0) {
      return c.json({ error: 'folderPath is required' }, 400);
    }
    const folderPath = body.folderPath;

    await runtime.registry.discoverModels();
    const vision = body.skipVision ? undefined : runtime.registry.createVisionAnalyzer();
    const embeddings = runtime.registry.createEmbeddingGenerator();

    if (body.stream) {
      return streamSSE(c, async (stream) => {
        let writeChain = Promise.resolve();
        try {
          const summary = await runtime.scanner.scanDirectory(folderPath, {
            vision,
            embeddings,
            forceRescan: body.forceRescan,
            concurrency: body.concurrency,
            onProgress: (ev) => {
              writeChain = writeChain.then(() =>
                stream.writeSSE({ event: 'progress', data: JSON.stringify(ev) })
              );
            },
          });
          await writeChain;
          await stream.writeSSE({ event: 'done', data: JSON.stringify(summary) });
        } catch (err) {
          await writeChain;
          await stream.writeSSE({
            event: 'error',
            data: JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
          });
        }
      });
    }

    const summary = await runtime.scanner.scanDirectory(folderPath, {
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
    const kindParam = c.req.query('kind');
    const embGen = runtime.registry.createEmbeddingGenerator();
    const queryEmbedding = queryText ? await embGen.embed(queryText) : undefined;
    const results = runtime.store.searchShots({
      scanRoot: c.req.query('scanRoot'),
      queryText,
      queryEmbedding,
      teamName: c.req.query('team'),
      gear: c.req.query('gear'),
      kind: kindParam ? MediaKindSchema.parse(kindParam) : undefined,
      minActionScore: c.req.query('minAction') ? Number(c.req.query('minAction')) : undefined,
      limit: c.req.query('limit') ? Number(c.req.query('limit')) : 25,
    });
    return c.json({ results });
  });

  app.post('/api/patterns/generate', async (c) => {
    let body: { scanRoot?: string } = {};
    try {
      body = (await c.req.json()) as { scanRoot?: string };
    } catch {
      body = {};
    }
    const suggestions = await runtime.patternEngine.generateSuggestions(body.scanRoot);
    return c.json({ suggestions });
  });

  app.get('/api/patterns', (c) => {
    const suggestions = runtime.store.listSuggestions(c.req.query('scanRoot'));
    return c.json({ suggestions });
  });

  app.post('/api/search/web', async (c) => {
    const body = (await c.req.json()) as { query?: string; maxResults?: number };
    if (!body.query || body.query.trim().length === 0) {
      return c.json({ error: 'query is required' }, 400);
    }
    const response = await runtime.webSearch.search(body.query, body.maxResults ?? 5);
    return c.json(response);
  });

  app.post('/api/plans/generate', async (c) => {
    const body = (await c.req.json()) as {
      prompt?: string;
      scanRoot?: string;
      suggestionId?: string;
      mode?: string;
      aspectRatio?: string;
      targetDurationSec?: number;
      stream?: boolean;
    };

    if (!body.prompt || body.prompt.trim().length === 0) {
      return c.json({ error: 'prompt is required' }, 400);
    }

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
        let writeChain = Promise.resolve();
        try {
          const plan = await runtime.directorAgent.generatePlan(reqPayload, (step) => {
            writeChain = writeChain.then(() =>
              stream.writeSSE({ event: 'step', data: JSON.stringify(step) })
            );
          });
          await writeChain;
          await stream.writeSSE({ event: 'plan', data: JSON.stringify(plan) });
        } catch (err) {
          await writeChain;
          await stream.writeSSE({
            event: 'error',
            data: JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
          });
        }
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
