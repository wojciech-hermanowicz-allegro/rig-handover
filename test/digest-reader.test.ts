import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readNight } from '../src/digest/reader.js';

const runsDir = fileURLToPath(new URL('../runs/', import.meta.url));

describe('readNight', () => {
  it('summarizes the sample night while counting its malformed line', () => {
    const digest = readNight(runsDir, '2026-10-28');

    expect(digest?.badLines).toBe(1);
    expect(digest?.counts).toEqual({ ok: 10, retry: 4, fail: 1 });
    expect(digest?.rows.map(({ job }) => job)).toEqual([
      'digest/render',
      'fixtures/refresh',
      'lane/sync',
      'notes/backup',
      'rig/rotate-logs',
    ]);
    expect(digest?.rows[0]).toMatchObject({ owner: null, runs: 1, lastStatus: 'ok' });
    expect(digest?.rows[1]).toEqual({
      job: 'fixtures/refresh',
      owner: 'rook',
      runs: 4,
      retries: 3,
      lastStatus: 'ok',
      lastError: 'upstream 503',
      firstAt: '2026-10-29T01:30:00+01:00',
      lastAt: '2026-10-29T01:37:00+01:00',
    });
    expect(digest?.rows[3]).toMatchObject({ lastStatus: 'fail', lastError: 'quota exceeded' });
  });

  it('returns null for a missing or invalid night', () => {
    expect(readNight(runsDir, '2099-01-01')).toBeNull();
    expect(readNight(runsDir, '../2026-10-28')).toBeNull();
  });
});
