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
  private bootstrappedRoles: {
    vision: boolean;
    embeddings: boolean;
    director: boolean;
  };

  constructor(options: ModelRegistryOptions = {}) {
    this.env = options.env ?? process.env;
    this.fetchImpl = options.fetchImpl ?? fetch;
    const baseUrl = (
      options.initialRoles?.lmStudioBaseUrl ??
      this.env.LM_STUDIO_BASE_URL ??
      'http://localhost:1234/v1'
    ).replace(/\/+$/, '');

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
    this.bootstrappedRoles = {
      vision: Boolean(options.initialRoles?.vision),
      embeddings: Boolean(options.initialRoles?.embeddings),
      director: Boolean(options.initialRoles?.director),
    };
  }

  getRoles(): ModelRoleConfig {
    return structuredClone(this.roles);
  }

  updateRoles(patch: Partial<ModelRoleConfig>): ModelRoleConfig {
    const normalizedPatch: Partial<ModelRoleConfig> = { ...patch };
    if (normalizedPatch.lmStudioBaseUrl !== undefined) {
      normalizedPatch.lmStudioBaseUrl = normalizedPatch.lmStudioBaseUrl.replace(/\/+$/, '');
    }
    this.roles = {
      ...this.roles,
      ...normalizedPatch,
    };
    if (normalizedPatch.vision) {
      this.bootstrappedRoles.vision = true;
    }
    if (normalizedPatch.embeddings) {
      this.bootstrappedRoles.embeddings = true;
    }
    if (normalizedPatch.director) {
      this.bootstrappedRoles.director = true;
    }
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

    // Auto-select available models on first discovery per un-bootstrapped role
    if (discovered.length > 0) {
      if (!this.bootstrappedRoles.vision) {
        const vl = discovered.find((m) => m.capabilities.vision);
        if (vl) {
          this.roles.vision = { provider: vl.provider, modelId: vl.modelId };
          this.bootstrappedRoles.vision = true;
        }
      }
      if (!this.bootstrappedRoles.embeddings) {
        const emb = discovered.find((m) => m.capabilities.embeddings);
        if (emb) {
          this.roles.embeddings = { provider: emb.provider, modelId: emb.modelId };
          this.bootstrappedRoles.embeddings = true;
        }
      }
      if (!this.bootstrappedRoles.director) {
        const dir =
          discovered.find(
            (m) =>
              m.capabilities.toolCalling &&
              !m.capabilities.embeddings &&
              m.modelId === this.roles.director.modelId
          ) ?? discovered.find((m) => m.capabilities.toolCalling && !m.capabilities.embeddings);
        if (dir) {
          this.roles.director = {
            provider: dir.provider,
            modelId: dir.modelId,
            temperature: 0.3,
          };
          this.bootstrappedRoles.director = true;
        }
      }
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
    const availableVl = this.cachedModels
      .filter((m) => m.capabilities.vision)
      .map((m) => `${m.provider}:${m.modelId}`);

    const known = this.cachedModels.find(
      (m) => m.provider === active.provider && m.modelId === active.modelId
    );

    if (
      active.provider === 'lmstudio' &&
      this.cachedModels.some((m) => m.provider === 'lmstudio') &&
      !known
    ) {
      throw new Error(
        `Configured LM Studio vision model "${active.modelId}" was not found in discovered LM Studio models. Available vision models: ${availableVl.join(', ') || 'none detected'}`
      );
    }

    const caps = known?.capabilities ?? classifyModelCapabilities(active.modelId);
    if (!caps.vision) {
      throw new Error(
        `Configured vision model "${active.provider}:${active.modelId}" does not appear to support image inputs. Available vision models: ${availableVl.join(', ') || 'none detected'}`
      );
    }
  }

  createVisionAnalyzer(): VisionAnalyzer {
    this.assertVisionModelCapable();

    let lmStudioWarmupPromise: Promise<void> | null = null;
    let warmedLmStudioModelId: string | null = null;

    const runSingleShotAnalysis = async ({
      keyframePath,
      relativePath,
      folderTags,
    }: {
      keyframePath: string;
      relativePath: string;
      folderTags: string[];
    }) => {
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
    };

    return {
      analyzeShot: async (input) => {
        const activeVision = this.roles.vision;
        if (activeVision.provider !== 'lmstudio') {
          return runSingleShotAnalysis(input);
        }

        while (warmedLmStudioModelId !== activeVision.modelId && lmStudioWarmupPromise !== null) {
          await lmStudioWarmupPromise;
        }

        if (warmedLmStudioModelId === activeVision.modelId) {
          return runSingleShotAnalysis(input);
        }

        let releaseWarmup!: () => void;
        lmStudioWarmupPromise = new Promise<void>((resolve) => {
          releaseWarmup = resolve;
        });

        try {
          const analysis = await runSingleShotAnalysis(input);
          warmedLmStudioModelId = activeVision.modelId;
          return analysis;
        } finally {
          lmStudioWarmupPromise = null;
          releaseWarmup();
        }
      },
    };
  }

  createEmbeddingGenerator(): EmbeddingGenerator {
    return {
      embed: async (text: string) => {
        const target = this.roles.embeddings;
        const provider: ProviderId = target.provider;
        try {
          switch (provider) {
            case 'lmstudio': {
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
            case 'openai': {
              if (this.env.OPENAI_API_KEY) {
                const openai = createOpenAI({ apiKey: this.env.OPENAI_API_KEY });
                const res = await embed({
                  model: openai.embedding(target.modelId),
                  value: text,
                });
                return new Float32Array(res.embedding);
              }
              break;
            }
            case 'anthropic':
            case 'gemini':
            case 'openrouter':
              break;
            default:
              return assertNever(provider);
          }
        } catch {
          // Graceful fallback to deterministic normalized token vector
        }
        return deterministicFallbackEmbedding(text);
      },
    };
  }
}
