import { createBffServer } from './bff.mjs';
import { SqliteStorageRepository } from './db.mjs';
import { createAllowlistLogger } from './logger.mjs';

const port = Number(process.env.PORT || 4190);
const logger = createAllowlistLogger();
const repository = new SqliteStorageRepository();
const bff = createBffServer({ repository, port, logger });

const address = await bff.listen();
logger.info({
  event: 'bff_started',
  route: '/api/health',
  method: 'GET',
  status: 200,
  durationMs: 0,
  code: `PORT_${address.port}`,
});

const shutdown = async () => {
  await bff.close();
  repository.close();
  process.exit(0);
};

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
