import { z } from 'zod';

export const ProviderIdSchema = z.enum([
  'lmstudio',
  'openai',
  'anthropic',
  'gemini',
  'openrouter',
]);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export const ModelCapabilitiesSchema = z.object({
  vision: z.boolean(),
  toolCalling: z.boolean(),
  embeddings: z.boolean(),
});
export type ModelCapabilities = z.infer<typeof ModelCapabilitiesSchema>;

export const ModelDescriptorSchema = z.object({
  provider: ProviderIdSchema,
  modelId: z.string().min(1),
  displayName: z.string().min(1),
  capabilities: ModelCapabilitiesSchema,
});
export type ModelDescriptor = z.infer<typeof ModelDescriptorSchema>;

export const RoleTargetSchema = z.object({
  provider: ProviderIdSchema,
  modelId: z.string().min(1),
  temperature: z.number().min(0).max(2).optional(),
});
export type RoleTarget = z.infer<typeof RoleTargetSchema>;

export const ModelRoleConfigSchema = z.object({
  vision: RoleTargetSchema,
  embeddings: RoleTargetSchema,
  director: RoleTargetSchema,
  lmStudioBaseUrl: z.string().url().default('http://localhost:1234/v1'),
});
export type ModelRoleConfig = z.infer<typeof ModelRoleConfigSchema>;
