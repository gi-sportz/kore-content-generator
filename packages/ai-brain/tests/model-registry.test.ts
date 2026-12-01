import { createServer } from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

  it('strips <think> blocks, handles JSON arrays, and surfaces unrecoverable Zod errors', async () => {
    const withThink = '<think>\n{"ignored": true}\n</think>\n[{"id": 1,}, {"id": 2}]';
    expect(JSON.parse(extractJsonPayload(withThink))).toEqual([{ id: 1 }, { id: 2 }]);

    const Schema = z.object({ count: z.number().int().positive() });
    await expect(parseWithZodRepair(Schema, '{"count": -5}')).rejects.toThrow(
      /Structured JSON validation failed/
    );
    await expect(
      parseWithZodRepair(Schema, '{"count": -5}', async () => '{"count": 0}')
    ).rejects.toThrow(/Structured JSON validation failed after repair/);

    expect(parseReActEnvelope('{"finalPlan": {"title": "Reel"}}')).toEqual({
      kind: 'final',
      data: { title: 'Reel' },
    });
    expect(parseReActEnvelope('{"title": "Direct Plan"}')).toEqual({
      kind: 'final',
      data: { title: 'Direct Plan' },
    });
    expect(parseReActEnvelope('not valid json at all')).toBeNull();
  });

  it('resolves language models across all providers, guards non-vision models, and runs VisionAnalyzer + EmbeddingGenerator', async () => {
    let chatCalls = 0;
    const server = createServer((req, res) => {
      res.setHeader('content-type', 'application/json');
      if (req.url?.endsWith('/chat/completions')) {
        chatCalls += 1;
        const content =
          chatCalls === 1
            ? '{"caption": "Player diving into snake", "actionScore": 99}'
            : JSON.stringify({
                caption: 'Player diving into snake bunker',
                teamName: 'Houston Heat',
                subjects: ['snake dive'],
                detectedGear: ['JT Proflex goggles'],
                shotFraming: 'medium',
                actionScore: 9,
                dominantColors: ['#C8102E'],
                qualityFlags: ['sharp', 'vertical_native'],
              });
        res.end(
          JSON.stringify({
            id: 'chatcmpl-test',
            object: 'chat.completion',
            created: 1700000000,
            model: 'nvidia/nemotron-3.5-super-vl',
            choices: [
              {
                index: 0,
                message: { role: 'assistant', content },
                finish_reason: 'stop',
              },
            ],
            usage: { prompt_tokens: 20, completion_tokens: 30, total_tokens: 50 },
          })
        );
        return;
      }
      if (req.url?.endsWith('/embeddings')) {
        res.end(
          JSON.stringify({
            object: 'list',
            data: [{ object: 'embedding', index: 0, embedding: [0.25, 0.5, -0.75, 0.125] }],
            model: 'text-embedding-nomic-embed-text-v1.5',
            usage: { prompt_tokens: 4, total_tokens: 4 },
          })
        );
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ error: { message: 'Not found' } }));
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const tempDir = await mkdtemp(join(tmpdir(), 'kore-ai-brain-test-'));

    try {
      const keyframePath = join(tempDir, 'frame.jpg');
      await writeFile(keyframePath, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

      const registry = new ModelRegistry({
        env: {
          OPENAI_API_KEY: 'sk-test',
          ANTHROPIC_API_KEY: 'sk-ant-test',
          GOOGLE_GENERATIVE_AI_API_KEY: 'goog-test',
          OPENROUTER_API_KEY: 'or-test',
        },
        initialRoles: {
          lmStudioBaseUrl: `http://127.0.0.1:${port}/v1`,
        },
      });

      expect(registry.getLanguageModel({ provider: 'lmstudio', modelId: 'gemma-4-31b-it' }).modelId).toBe(
        'gemma-4-31b-it'
      );
      expect(registry.getLanguageModel({ provider: 'openai', modelId: 'gpt-4.1' }).modelId).toBe('gpt-4.1');
      expect(
        registry.getLanguageModel({ provider: 'anthropic', modelId: 'claude-sonnet-4-5' }).modelId
      ).toBe('claude-sonnet-4-5');
      expect(registry.getLanguageModel({ provider: 'gemini', modelId: 'gemini-2.5-pro' }).modelId).toBe(
        'gemini-2.5-pro'
      );
      expect(
        registry.getLanguageModel({ provider: 'openrouter', modelId: 'anthropic/claude-sonnet-4.5' }).modelId
      ).toBe('anthropic/claude-sonnet-4.5');

      const vision = registry.createVisionAnalyzer();
      const analysis = await vision.analyzeShot({
        keyframePath,
        relativePath: 'Heat/clip1.mp4',
        folderTags: ['Heat'],
      });
      expect(analysis.teamName).toBe('Houston Heat');
      expect(analysis.actionScore).toBe(9);
      expect(chatCalls).toBe(2);

      const embedder = registry.createEmbeddingGenerator();
      const liveVec = await embedder.embed('snake dive JT Proflex');
      expect(Array.from(liveVec)).toEqual([0.25, 0.5, -0.75, 0.125]);

      registry.updateRoles({
        vision: { provider: 'lmstudio', modelId: 'text-embedding-nomic-embed-text-v1.5' },
        embeddings: { provider: 'anthropic', modelId: 'claude-sonnet-4-5' },
      });
      expect(() => registry.assertVisionModelCapable()).toThrow(
        /does not appear to support image inputs/
      );

      const fallbackVec = await embedder.embed('snake dive JT Proflex');
      expect(fallbackVec).toHaveLength(64);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
