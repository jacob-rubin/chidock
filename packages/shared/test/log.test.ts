import { describe, expect, it, vi } from 'vitest';

import { Severity, log } from '../src/log.js';

describe('log', () => {
  it('uses Cloud Logging severity names', () => {
    expect(Severity).toEqual({
      Default: 'DEFAULT',
      Debug: 'DEBUG',
      Info: 'INFO',
      Warning: 'WARNING',
      Error: 'ERROR',
      Critical: 'CRITICAL',
    });
  });

  it('writes one JSON line with severity, message, and the extra fields', () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    try {
      log(Severity.Error, 'station_status returned HTTP 503', { event: 'refresh_failed' });
      expect(write).toHaveBeenCalledExactlyOnceWith(
        '{"severity":"ERROR","message":"station_status returned HTTP 503","event":"refresh_failed"}\n',
      );
    } finally {
      write.mockRestore();
    }
  });
});
