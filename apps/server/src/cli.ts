import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  AspectRatioSchema,
  EngineModeSchema,
  ProviderIdSchema,
  type RoleTarget,
} from '@kore/contracts';
import { createStudioRuntime } from './runtime.js';

function parseProviderModelPair(spec: string): RoleTarget {
  const idx = spec.indexOf(':');
  if (idx === -1) {
    return { provider: 'lmstudio', modelId: spec };
  }
  const provider = ProviderIdSchema.parse(spec.slice(0, idx));
  const modelId = spec.slice(idx + 1);
  return { provider, modelId };
}

function readFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];
  const runtime = createStudioRuntime();

  try {
    await runtime.registry.discoverModels();

    if (command === 'models') {
      if (args[1] === 'set') {
        const visionSpec = readFlag(args, '--vision');
        const directorSpec = readFlag(args, '--director');
        const embSpec = readFlag(args, '--embeddings');
        const updated = runtime.registry.updateRoles({
          ...(visionSpec ? { vision: parseProviderModelPair(visionSpec) } : {}),
          ...(directorSpec ? { director: parseProviderModelPair(directorSpec) } : {}),
          ...(embSpec ? { embeddings: parseProviderModelPair(embSpec) } : {}),
        });
        runtime.persistRoles(updated);
        console.log('Updated active model roles:\n', JSON.stringify(updated, null, 2));
        return;
      }

      const models = await runtime.registry.discoverModels();
      console.log('Active Roles:\n', JSON.stringify(runtime.registry.getRoles(), null, 2));
      console.log(`\nDiscovered Models (${models.length}):`);
      for (const m of models) {
        const caps = [
          m.capabilities.vision ? 'vision' : null,
          m.capabilities.toolCalling ? 'tools' : null,
          m.capabilities.embeddings ? 'embeddings' : null,
        ]
          .filter(Boolean)
          .join(', ');
        console.log(`  - ${m.provider}:${m.modelId} [${caps}]`);
      }
      return;
    }

    if (command === 'scan') {
      const folderPath = args[1];
      if (!folderPath) {
        throw new Error(
          'Usage: npm run cli -- scan "<folderPath>" [--no-vision] [--force] [--concurrency N]'
        );
      }
      const skipVision = args.includes('--no-vision');
      const forceRescan = args.includes('--force');
      const concurrencyFlag = readFlag(args, '--concurrency');
      const concurrency = concurrencyFlag ? Number(concurrencyFlag) : 2;

      const summary = await runtime.scanner.scanDirectory(folderPath, {
        vision: skipVision ? undefined : runtime.registry.createVisionAnalyzer(),
        embeddings: runtime.registry.createEmbeddingGenerator(),
        forceRescan,
        concurrency,
        onProgress: (ev) => {
          console.log(`[${ev.stage}] (${ev.processedFiles}/${ev.totalFiles}) ${ev.message}`);
        },
      });
      console.log('\nScan Summary:\n', JSON.stringify(summary, null, 2));
      return;
    }

    if (command === 'patterns') {
      const folderPath = args[1];
      const suggestions = await runtime.patternEngine.generateSuggestions(folderPath);
      console.log(JSON.stringify(suggestions, null, 2));
      return;
    }

    if (command === 'search') {
      const query = args[1];
      if (!query) {
        throw new Error('Usage: npm run cli -- search "<query>"');
      }
      const res = await runtime.webSearch.search(query, 5);
      console.log(JSON.stringify(res, null, 2));
      return;
    }

    if (command === 'plan') {
      const instruction = args[1];
      if (!instruction) {
        throw new Error(
          'Usage: npm run cli -- plan "<instruction>" [--root <dir>] [--mode hype_reel|gear_showcase|event_recap|custom_creative] [--aspect 9:16|16:9|1:1|4:5] [--duration 20] [--out plan.json]'
        );
      }
      const modeRaw = readFlag(args, '--mode');
      const aspectRaw = readFlag(args, '--aspect');
      const durRaw = readFlag(args, '--duration');
      const scanRoot = readFlag(args, '--root');
      const outPath = readFlag(args, '--out');

      const plan = await runtime.directorAgent.generatePlan(
        {
          prompt: instruction,
          scanRoot,
          mode: modeRaw ? EngineModeSchema.parse(modeRaw) : undefined,
          aspectRatio: aspectRaw ? AspectRatioSchema.parse(aspectRaw) : undefined,
          targetDurationSec: durRaw ? Number(durRaw) : undefined,
        },
        (step) => {
          console.error(`[${step.phase}] ${step.detail}`);
        }
      );

      const serialized = JSON.stringify(plan, null, 2);
      if (outPath) {
        await writeFile(path.resolve(outPath), serialized, 'utf8');
        console.log(`Saved validated TimelinePlan (${plan.id}) to ${path.resolve(outPath)}`);
      } else {
        console.log(serialized);
      }
      return;
    }

    console.log(
      [
        'Kore Content Generator CLI (Sub-project 1)',
        'Commands:',
        '  npm run cli -- models',
        '  npm run cli -- models set [--vision provider:model] [--director provider:model] [--embeddings provider:model]',
        '  npm run cli -- scan "<folderPath>" [--no-vision] [--force] [--concurrency 2]',
        '  npm run cli -- patterns ["<folderPath>"]',
        '  npm run cli -- search "<query>"',
        '  npm run cli -- plan "<instruction>" [--root "<folderPath>"] [--mode hype_reel|gear_showcase|event_recap|custom_creative] [--out plan.json]',
      ].join('\n')
    );
  } finally {
    runtime.close();
  }
}

void main().catch((err) => {
  console.error('CLI Error:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
