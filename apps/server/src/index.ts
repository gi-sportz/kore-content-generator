import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createServerApp } from './app.js';
import { createStudioRuntime } from './runtime.js';

export { createServerApp } from './app.js';
export { createStudioRuntime, type StudioRuntime } from './runtime.js';

function isMainModule(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) {
  const port = Number(process.env.KORE_PORT ?? 4310);
  const hostname = process.env.KORE_HOST ?? '127.0.0.1';
  const runtime = createStudioRuntime();
  const app = createServerApp(runtime);

  const server = serve({ fetch: app.fetch, port, hostname }, (info) => {
    console.log(`Kore Content Generator API listening on http://${hostname}:${info.port}`);
  });

  const shutdown = (): void => {
    server.close(() => {
      runtime.close();
      process.exit(0);
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
