import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { FIXTURE_NOW } from '@chidock/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SnapshotWriterKind, type JobConfig } from '../src/config.js';
import { createWriter, isEntryPoint, main, type MainDeps } from '../src/main.js';
import { FileSnapshotWriter } from '../src/writers/file.js';
import { FirestoreSnapshotWriter } from '../src/writers/firestore.js';
import {
  INFO_URL,
  STATUS_URL,
  TEST_CONFIG,
  fakeFetch,
  recordingWriter,
  type FeedReply,
  type RecordingWriter,
} from './helpers.js';

const ENV = {
  SNAPSHOT_WRITER: 'file',
  GBFS_STATION_INFORMATION_URL: INFO_URL,
  GBFS_STATION_STATUS_URL: STATUS_URL,
};

interface Outcome {
  code: number;
  lines: Record<string, unknown>[];
  raw: string;
  writer: RecordingWriter;
}

async function runMain(
  options: {
    replies?: { info?: FeedReply; status?: FeedReply };
    writer?: RecordingWriter;
    env?: NodeJS.ProcessEnv;
  } & Pick<MainDeps, 'now' | 'createWriter'> = {},
): Promise<Outcome> {
  let raw = '';
  const writer = options.writer ?? recordingWriter();
  const code = await main({
    env: options.env ?? ENV,
    stdout: { write: (chunk: string) => (raw += chunk) },
    fetchImpl: fakeFetch(options.replies).fetchImpl,
    now: options.now ?? (() => FIXTURE_NOW),
    createWriter: options.createWriter ?? (() => writer),
  });
  const lines = raw
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Record<string, unknown>);
  return { code, lines, raw, writer };
}

describe('main', () => {
  it('logs snapshot_written, returns 0, and closes the writer on success', async () => {
    const { code, lines, raw, writer } = await runMain();
    expect(code).toBe(0);
    expect(writer.written).toHaveLength(1);
    expect(writer.closed).toBe(1);
    expect(raw.endsWith('\n')).toBe(true);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toEqual({
      severity: 'INFO',
      message: 'snapshot written',
      event: 'snapshot_written',
      stationCount: 6,
      bytes: expect.any(Number),
      fetchedAt: FIXTURE_NOW.toISOString(),
      durationMs: expect.any(Number),
      stats: {
        infoCount: 7,
        statusCount: 7,
        matched: 6,
        unmatchedInfo: 1,
        unmatchedStatus: 1,
        invalidInfo: 0,
        invalidStatus: 1,
      },
    });
  });

  it('logs refresh_failed with the reason, returns 1, and closes the writer on a feed failure', async () => {
    const { code, lines, writer } = await runMain({
      replies: { status: { response: () => new Response('down', { status: 503 }) } },
    });
    expect(code).toBe(1);
    expect(writer.written).toHaveLength(0);
    expect(writer.closed).toBe(1);
    expect(lines).toEqual([
      {
        severity: 'ERROR',
        message: 'station_status returned HTTP 503',
        event: 'refresh_failed',
        reason: 'HTTP_STATUS',
      },
    ]);
  });

  it('reports WRITE_FAILED when the writer throws', async () => {
    const writer = recordingWriter({ failWith: new Error('DEADLINE_EXCEEDED') });
    const { code, lines } = await runMain({ writer });
    expect(code).toBe(1);
    expect(writer.closed).toBe(1);
    expect(lines).toEqual([
      {
        severity: 'ERROR',
        message: 'snapshot write failed: DEADLINE_EXCEEDED',
        event: 'refresh_failed',
        reason: 'WRITE_FAILED',
      },
    ]);
  });

  it('reports UNEXPECTED for any other error and still closes the writer', async () => {
    const { code, lines, writer } = await runMain({
      now: () => {
        throw new Error('clock broke');
      },
    });
    expect(code).toBe(1);
    expect(writer.closed).toBe(1);
    expect(lines).toEqual([
      { severity: 'ERROR', message: 'clock broke', event: 'refresh_failed', reason: 'UNEXPECTED' },
    ]);
  });

  it('reports UNEXPECTED when the writer cannot be created', async () => {
    const { code, lines } = await runMain({
      createWriter: () => {
        throw new Error('no credentials');
      },
    });
    expect(code).toBe(1);
    expect(lines).toEqual([
      {
        severity: 'ERROR',
        message: 'no credentials',
        event: 'refresh_failed',
        reason: 'UNEXPECTED',
      },
    ]);
  });

  it('reports INVALID_CONFIG without creating a writer', async () => {
    let created = 0;
    const { code, lines } = await runMain({
      env: { SNAPSHOT_WRITER: 'firestore' },
      createWriter: () => {
        created += 1;
        return recordingWriter();
      },
    });
    expect(code).toBe(1);
    expect(created).toBe(0);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      severity: 'ERROR',
      event: 'refresh_failed',
      reason: 'INVALID_CONFIG',
    });
    expect(lines[0]!.message).toContain('GCP_PROJECT_ID');
  });

  it('keeps exit code 0 and logs a WARNING when close fails after a successful write', async () => {
    const writer = recordingWriter();
    writer.close = async () => {
      throw new Error('terminate failed');
    };
    const { code, lines } = await runMain({ writer });
    expect(code).toBe(0);
    expect(lines.map((l) => [l.severity, l.event])).toEqual([
      ['INFO', 'snapshot_written'],
      ['WARNING', 'writer_close_failed'],
    ]);
  });

  it('never logs feed URLs, response bodies, or headers', async () => {
    const { raw } = await runMain({
      replies: {
        info: { reject: new TypeError(`fetch failed: ${INFO_URL}`) },
        status: {
          response: () =>
            new Response('secret body', { status: 500, headers: { 'x-trace': 'secret-header' } }),
        },
      },
    });
    expect(raw).toContain('refresh_failed');
    expect(raw).not.toContain('feeds.test');
    expect(raw).not.toContain('secret');
  });
});

describe('createWriter', () => {
  it('builds a FileSnapshotWriter for the file writer', () => {
    const writer = createWriter({ ...TEST_CONFIG, snapshotFile: '/tmp/x.json' });
    expect(writer).toBeInstanceOf(FileSnapshotWriter);
    expect((writer as FileSnapshotWriter).path).toBe('/tmp/x.json');
  });

  it('builds a FirestoreSnapshotWriter for the firestore writer', async () => {
    const config: JobConfig = {
      ...TEST_CONFIG,
      snapshotWriter: SnapshotWriterKind.Firestore,
      gcpProjectId: 'demo-chidock',
    };
    const writer = createWriter(config);
    expect(writer).toBeInstanceOf(FirestoreSnapshotWriter);
    await writer.close();
  });
});

describe('isEntryPoint', () => {
  let dir: string;
  let file: string;

  beforeAll(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'chidock-entry-'));
    file = path.join(dir, 'main.js');
    await writeFile(file, '');
    await symlink(file, path.join(dir, 'link.js'));
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('is true when argv[1] is this module, as a relative path or through a symlink', () => {
    const url = pathToFileURL(file).href;
    expect(isEntryPoint(url, file)).toBe(true);
    expect(isEntryPoint(url, path.relative(process.cwd(), file))).toBe(true);
    expect(isEntryPoint(url, path.join(dir, 'link.js'))).toBe(true);
  });

  it('is false for another script, a missing script, or no script', () => {
    const url = pathToFileURL(file).href;
    expect(isEntryPoint(url, path.join(dir, 'other.js'))).toBe(false);
    expect(isEntryPoint(url, undefined)).toBe(false);
  });
});
