import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DigestRow, ReadNight, RunStatus } from './types.js';

type RunEntry = {
  at: string;
  job: string;
  status: RunStatus;
  owner: string | null;
  error?: string;
};

function isRunEntry(value: unknown): value is RunEntry {
  if (typeof value !== 'object' || value === null) return false;

  return (
    'at' in value && typeof value.at === 'string' &&
    'job' in value && typeof value.job === 'string' &&
    'status' in value && (value.status === 'ok' || value.status === 'retry' || value.status === 'fail') &&
    'owner' in value && (typeof value.owner === 'string' || value.owner === null) &&
    (!('error' in value) || typeof value.error === 'string')
  );
}

function parseLine(line: string): RunEntry | null {
  try {
    const value: unknown = JSON.parse(line);
    return isRunEntry(value) ? value : null;
  } catch {
    return null;
  }
}

export const readNight: ReadNight = (runsDir, night) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(night)) return null;

  let log: string;
  try {
    log = readFileSync(join(runsDir, `${night}.jsonl`), 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  }

  const lines = log.split('\n');
  if (lines.at(-1) === '') lines.pop();

  const jobs = new Map<string, DigestRow>();
  const counts = { ok: 0, retry: 0, fail: 0 };
  let badLines = 0;

  for (const line of lines) {
    const entry = parseLine(line);
    if (!entry) {
      badLines++;
      continue;
    }

    counts[entry.status]++;
    let row = jobs.get(entry.job);
    if (!row) {
      row = {
        job: entry.job,
        owner: entry.owner,
        runs: 0,
        retries: 0,
        lastStatus: entry.status,
        lastError: null,
        firstAt: entry.at,
        lastAt: entry.at,
      };
      jobs.set(entry.job, row);
    }

    row.owner = entry.owner;
    row.runs++;
    if (entry.status === 'retry') row.retries++;
    row.lastStatus = entry.status;
    if (entry.error !== undefined) row.lastError = entry.error;
    row.lastAt = entry.at;
  }

  const rows = [...jobs.values()].sort((a, b) => a.job.localeCompare(b.job, 'en'));
  return { rows, badLines, counts };
};
