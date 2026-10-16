import { describe, expect, it } from 'vitest';

import { describeJob } from '../src/main.js';

describe('refresh-job placeholder', () => {
  it('uses @chidock/shared', () => {
    expect(describeJob()).toBe('refresh-job uses @chidock/shared');
  });
});
