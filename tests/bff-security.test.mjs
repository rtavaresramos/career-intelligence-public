import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { createBffServer } from '../server/bff.mjs';
import { SqliteStorageRepository } from '../server/db.mjs';
import { createAllowlistLogger } from '../server/logger.mjs';

const ALLOWED_LOG_KEYS = new Set([
  'ts',
  'level',
  'event',
  'route',
  'method',
  'status',
  'durationMs',
  'code',
]);

describe('Loopback BFF security, origin validation and allowlist logging (SEG-02)', () => {
  it('binds to 127.0.0.1, rejects disallowed origins (403) and never leaks JD/company/paths to logs', async () => {
    const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'ci-bff-test-'));
    const dataDir = path.join(tempRoot, 'private-bff-db');
    const capturedLogs = [];
    const logger = createAllowlistLogger((line) => capturedLogs.push(line));
    const repository = new SqliteStorageRepository({ dataDir });
    const bff = createBffServer({ repository, port: 0, logger });

    const SENTINEL_COMPANY = 'SENTINEL_CORP_9981';
    const SENTINEL_ROLE = 'PRIVATE_ROLE_5521';
    const SENTINEL_JD = 'SECRET_JD_MARKER_7742 with confidential synthetic details';

    try {
      const address = await bff.listen();
      assert.equal(address.host, '127.0.0.1');
      const baseUrl = `http://127.0.0.1:${address.port}`;
      const validOrigin = baseUrl;

      // 1. Disallowed Origin -> 403
      const evilRes = await fetch(`${baseUrl}/api/applications`, {
        method: 'GET',
        headers: { origin: 'https://evil.example' },
      });
      assert.equal(evilRes.status, 403);
      const evilBody = await evilRes.json();
      assert.equal(evilBody.code, 'FORBIDDEN_ORIGIN');

      // 2. Cross-site Sec-Fetch-Site -> 403
      const crossSiteRes = await fetch(`${baseUrl}/api/applications`, {
        method: 'POST',
        headers: {
          origin: validOrigin,
          'sec-fetch-site': 'cross-site',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          company: SENTINEL_COMPANY,
          role: SENTINEL_ROLE,
          jobDescription: SENTINEL_JD,
        }),
      });
      assert.equal(crossSiteRes.status, 403);
      const crossBody = await crossSiteRes.json();
      assert.equal(crossBody.code, 'FORBIDDEN_FETCH_SITE');

      // 3. Invalid payload -> 400
      const invalidRes = await fetch(`${baseUrl}/api/applications`, {
        method: 'POST',
        headers: { origin: validOrigin, 'content-type': 'application/json' },
        body: JSON.stringify({ company: '', role: SENTINEL_ROLE, jobDescription: '' }),
      });
      assert.equal(invalidRes.status, 400);

      // 4. Valid CRUD + status move + search + delete
      const createRes = await fetch(`${baseUrl}/api/applications`, {
        method: 'POST',
        headers: { origin: validOrigin, 'content-type': 'application/json' },
        body: JSON.stringify({
          company: SENTINEL_COMPANY,
          role: SENTINEL_ROLE,
          jobDescription: SENTINEL_JD,
        }),
      });
      assert.equal(createRes.status, 201);
      const { application: created } = await createRes.json();
      assert.equal(created.company, SENTINEL_COMPANY);

      const moveRes = await fetch(`${baseUrl}/api/applications/${created.id}/status`, {
        method: 'POST',
        headers: { origin: validOrigin, 'content-type': 'application/json' },
        body: JSON.stringify({ toStatus: 'Em preparo', note: 'Iniciando análise' }),
      });
      assert.equal(moveRes.status, 200);
      const { application: moved } = await moveRes.json();
      assert.equal(moved.status, 'Em preparo');
      assert.equal(moved.statusEvents.length, 2);

      const searchRes = await fetch(
        `${baseUrl}/api/applications?q=${encodeURIComponent(SENTINEL_COMPANY)}`,
        { headers: { origin: validOrigin } },
      );
      assert.equal(searchRes.status, 200);
      const { applications: listed } = await searchRes.json();
      assert.equal(listed.length, 1);

      const deleteRes = await fetch(`${baseUrl}/api/applications/${created.id}`, {
        method: 'DELETE',
        headers: { origin: validOrigin },
      });
      assert.equal(deleteRes.status, 200);

      // 5. Verify allowlist logger never leaked any sensitive payload, query or path
      assert.ok(capturedLogs.length >= 6);
      for (const rawLine of capturedLogs) {
        assert.ok(!rawLine.includes(SENTINEL_COMPANY), 'Company leaked to log');
        assert.ok(!rawLine.includes(SENTINEL_ROLE), 'Role leaked to log');
        assert.ok(!rawLine.includes(SENTINEL_JD), 'JD leaked to log');
        assert.ok(!rawLine.includes(dataDir), 'Filesystem path leaked to log');
        assert.ok(!rawLine.includes('evil.example'), 'Origin header leaked to log');

        const parsed = JSON.parse(rawLine);
        for (const key of Object.keys(parsed)) {
          assert.ok(ALLOWED_LOG_KEYS.has(key), `Unexpected log key: ${key}`);
        }
      }
    } finally {
      await bff.close();
      repository.close();
      rmSync(tempRoot, { recursive: true, force: true });
    }
  });
});
