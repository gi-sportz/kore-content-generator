import type { ZodType, ZodTypeDef } from 'zod';
import type { ModelCapabilities } from '@kore/contracts';

/**
 * Classifies capabilities for LM Studio / OpenRouter model IDs.
 */
export function classifyModelCapabilities(modelId: string): ModelCapabilities {
  const lower = modelId.toLowerCase();
  const isEmbedding = lower.includes('embed') || lower.includes('nomic') || lower.includes('bge-');
  const isImageGenOnly = lower.startsWith('flux') || lower.includes('stable-diffusion');
  const isVision =
    !isEmbedding &&
    !isImageGenOnly &&
    (lower.includes('-vl') ||
      lower.includes('vision') ||
      lower.includes('gemma-4') ||
      lower.includes('gemma-3') ||
      lower.includes('pixtral') ||
      lower.includes('llava') ||
      lower.includes('gpt-4o') ||
      lower.includes('gpt-4.1') ||
      lower.includes('claude-3') ||
      lower.includes('claude-sonnet-4') ||
      lower.includes('gemini-'));

  return {
    vision: isVision,
    toolCalling: !isEmbedding && !isImageGenOnly,
    embeddings: isEmbedding,
  };
}

/**
 * Extracts a JSON object or array from LLM output, stripping markdown fences,
 * <think>...</think> blocks, and trailing commas.
 */
export function extractJsonPayload(raw: string): string {
  const strippedThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

  const fenceMatch = strippedThink.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1]!.trim() : strippedThink;

  const firstObj = candidate.indexOf('{');
  const firstArr = candidate.indexOf('[');
  let start = -1;
  if (firstObj !== -1 && firstArr !== -1) {
    start = Math.min(firstObj, firstArr);
  } else {
    start = Math.max(firstObj, firstArr);
  }

  if (start === -1) {
    return candidate;
  }

  const openChar = candidate[start];
  const closeChar = openChar === '[' ? ']' : '}';
  const end = candidate.lastIndexOf(closeChar);
  const sliced = end > start ? candidate.slice(start, end + 1) : candidate.slice(start);

  // Remove trailing commas before closing braces/brackets
  return sliced.replace(/,\s*([}\]])/g, '$1');
}

export async function parseWithZodRepair<T>(
  schema: ZodType<T, ZodTypeDef, unknown>,
  rawText: string,
  repairFn?: (zodIssueSummary: string) => Promise<string>
): Promise<T> {
  const tryParse = (input: string): { ok: true; data: T } | { ok: false; error: string } => {
    try {
      const jsonStr = extractJsonPayload(input);
      const parsedJson = JSON.parse(jsonStr) as unknown;
      const result = schema.safeParse(parsedJson);
      if (result.success) {
        return { ok: true, data: result.data };
      }
      const issues = result.error.issues
        .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
        .join('; ');
      return { ok: false, error: issues };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  };

  const firstAttempt = tryParse(rawText);
  if (firstAttempt.ok) {
    return firstAttempt.data;
  }

  if (!repairFn) {
    throw new Error(`Structured JSON validation failed: ${firstAttempt.error}`);
  }

  const repairedRaw = await repairFn(firstAttempt.error);
  const secondAttempt = tryParse(repairedRaw);
  if (secondAttempt.ok) {
    return secondAttempt.data;
  }

  throw new Error(`Structured JSON validation failed after repair: ${secondAttempt.error}`);
}

export type ReActStep =
  | { kind: 'tool_call'; tool: string; args: Record<string, unknown> }
  | { kind: 'final'; data: unknown };

export function parseReActEnvelope(rawText: string): ReActStep | null {
  try {
    const extracted = extractJsonPayload(rawText);
    const parsed = JSON.parse(extracted) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    if (typeof record.tool === 'string' && record.tool.length > 0) {
      const args =
        record.args && typeof record.args === 'object' && !Array.isArray(record.args)
          ? (record.args as Record<string, unknown>)
          : {};
      return { kind: 'tool_call', tool: record.tool, args };
    }
    if ('finalPlan' in record) {
      return { kind: 'final', data: record.finalPlan };
    }
    return { kind: 'final', data: record };
  } catch {
    return null;
  }
}
