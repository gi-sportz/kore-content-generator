import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  DirectorAgent,
  ModelRegistry,
  PatternEngine,
  WebSearchService,
} from '@kore/ai-brain';
import { ModelRoleConfigSchema, type ModelRoleConfig } from '@kore/contracts';
import { MediaScanner, MediaSqliteStore } from '@kore/media-scanner';

export interface StudioRuntime {
  dataDir: string;
  store: MediaSqliteStore;
  scanner: MediaScanner;
  registry: ModelRegistry;
  webSearch: WebSearchService;
  patternEngine: PatternEngine;
  directorAgent: DirectorAgent;
  persistRoles(roles: ModelRoleConfig): void;
  close(): void;
}

export function createStudioRuntime(options: { dataDir?: string } = {}): StudioRuntime {
  const dataDir = path.resolve(options.dataDir ?? process.env.KORE_DATA_DIR ?? '.kore');
  mkdirSync(dataDir, { recursive: true });

  const rolesPath = path.join(dataDir, 'model-roles.json');
  let persistedRoles: Partial<ModelRoleConfig> | undefined;
  if (existsSync(rolesPath)) {
    try {
      persistedRoles = ModelRoleConfigSchema.parse(
        JSON.parse(readFileSync(rolesPath, 'utf8'))
      );
    } catch {
      persistedRoles = undefined;
    }
  }

  const store = new MediaSqliteStore(path.join(dataDir, 'index.sqlite'));
  const scanner = new MediaScanner({ store, dataDir });
  const registry = new ModelRegistry({ initialRoles: persistedRoles });
  const webSearch = new WebSearchService();
  const patternEngine = new PatternEngine({ store });
  const directorAgent = new DirectorAgent({ store, registry, webSearch });

  return {
    dataDir,
    store,
    scanner,
    registry,
    webSearch,
    patternEngine,
    directorAgent,
    persistRoles(roles: ModelRoleConfig) {
      writeFileSync(rolesPath, JSON.stringify(roles, null, 2), 'utf8');
    },
    close() {
      store.close();
    },
  };
}
