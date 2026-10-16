import { describe, expect, it } from 'vitest';

import { describeService } from '../src/server.js';

describe('api placeholder', () => {
  it('uses @chidock/shared', () => {
    expect(describeService()).toBe('api uses @chidock/shared');
  });
});
