import { describe, expect, it } from 'vitest';

import { createLogger } from '../src/log.js';

function capture(): { lines: string[]; sink: { write(chunk: string): boolean } } {
  const lines: string[] = [];
  return {
    lines,
    sink: {
      write(chunk: string) {
        lines.push(chunk);
        return true;
      },
    },
  };
}

describe('createLogger', () => {
  it('writes one JSON line with severity, message, and fields', () => {
    const { lines, sink } = capture();
    createLogger(sink)('INFO', 'snapshot written', { event: 'snapshot_written', stationCount: 6 });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toBe(
      '{"severity":"INFO","message":"snapshot written","event":"snapshot_written","stationCount":6}\n',
    );
  });

  it('works without fields', () => {
    const { lines, sink } = capture();
    createLogger(sink)('ERROR', 'boom');
    expect(lines).toEqual(['{"severity":"ERROR","message":"boom"}\n']);
  });

  it('keeps a multi-line message on one line', () => {
    const { lines, sink } = capture();
    createLogger(sink)('WARNING', 'line one\nline two');
    expect(lines).toHaveLength(1);
    expect(lines[0]!.trimEnd().includes('\n')).toBe(false);
    expect(JSON.parse(lines[0]!)).toEqual({ severity: 'WARNING', message: 'line one\nline two' });
  });
});
