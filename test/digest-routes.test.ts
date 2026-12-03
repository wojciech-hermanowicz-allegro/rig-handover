import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Digest } from '../src/digest/types.js';

const night = '2026-10-28';
const alpha = { job: 'alpha', at: `${night}T03:02:00+01:00`, owner: null, status: 'ok' };
const zulu = { job: 'zulu', at: `${night}T02:01:00+01:00`, owner: 'lane', status: 'fail' };

describe('digest routes', () => {
  let runsDir: string;

  beforeEach(() => {
    runsDir = mkdtempSync(join(tmpdir(), 'rig-digest-'));
  });

  afterEach(() => {
    rmSync(runsDir, { recursive: true, force: true });
  });

  function requestDigest() {
    const app = createApp({ adapter: 'shim', installed: night, beatEverySeconds: 60, runsDir });
    return Promise.all([app.request(`/digest/${night}`), app.request(`/api/digest/${night}`)]);
  }

  it('serves the same jobs in order in the HTML and JSON', async () => {
    writeFileSync(join(runsDir, `${night}.jsonl`), [JSON.stringify(zulu), JSON.stringify(alpha)].join('\n'));

    const [page, api] = await requestDigest();
    expect(page.status).toBe(200);
    expect(api.status).toBe(200);

    const html = await page.text();
    const htmlJobs = [...html.matchAll(/<th scope="row">([^<]+)<\/th>/g)].map((match) => match[1]);
    const digest = await api.json<Digest>();
    expect(digest.rows.map((row) => row.job)).toEqual(['alpha', 'zulu']);
    expect(htmlJobs).toEqual(digest.rows.map((row) => row.job));
  });

  it('returns 404 from both routes when the night has no file', async () => {
    const [page, api] = await requestDigest();
    expect(page.status).toBe(404);
    expect(api.status).toBe(404);
  });

  it('serves an empty night successfully', async () => {
    writeFileSync(join(runsDir, `${night}.jsonl`), '');

    const [page, api] = await requestDigest();
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('nothing ran');
    expect(api.status).toBe(200);
    expect(await api.json()).toEqual({ rows: [], badLines: 0, counts: { ok: 0, retry: 0, fail: 0 } });
  });

  it('keeps the good rows and reports the malformed line', async () => {
    writeFileSync(join(runsDir, `${night}.jsonl`), `bad JSON\n${JSON.stringify(alpha)}\n`);

    const [page, api] = await requestDigest();
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain('Unreadable log lines: 1');
    expect(html).toContain('<th scope="row">alpha</th>');
    expect(api.status).toBe(200);
    const digest = await api.json<Digest>();
    expect(digest.badLines).toBe(1);
    expect(digest.rows.map((row) => row.job)).toEqual(['alpha']);
  });
});
