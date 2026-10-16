import { describe, expect, it } from 'vitest';

import { SHARED_PACKAGE_NAME } from '../src/index.js';

describe('@chidock/shared placeholder', () => {
  it('exports its package name', () => {
    expect(SHARED_PACKAGE_NAME).toBe('@chidock/shared');
  });
});
