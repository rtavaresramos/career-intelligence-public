import { loadEnv } from 'vite';
import { buildAllowedLoopbackSet, createBffHandler } from './bff.mjs';
import { SqliteStorageRepository } from './db.mjs';

function attachBffMiddleware(server, port) {
  const repository = new SqliteStorageRepository();
  const env = {
    ...process.env,
    ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ['OPENAI_API_KEY', 'CAREER_RESUME_MODEL']),
  };
  const { hosts, origins } = buildAllowedLoopbackSet([port]);
  const handler = createBffHandler({ repository, allowedHosts: hosts, allowedOrigins: origins, env });

  server.httpServer?.once('close', () => repository.close());
  server.middlewares.use((request, response, next) => {
    const pathname = (request.url || '').split('?')[0];
    if (!pathname.startsWith('/api/')) return next();
    void handler(request, response);
  });
}

export function bffPlugin(options = {}) {
  const port = options.port ?? 4190;
  return {
    name: 'career-intelligence-bff',
    configureServer(server) {
      attachBffMiddleware(server, server.config.server.port ?? port);
    },
    configurePreviewServer(server) {
      attachBffMiddleware(server, server.config.preview.port ?? port);
    },
  };
}
