import * as functions from '@google-cloud/functions-framework';
import { getTestServer } from '@google-cloud/functions-framework/testing';
import supertest from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createRefreshHandler } from '../src/index.js';

let registered = 0;

/** Registers the handler with a fake refresh under a fresh name and returns a client for it. */
function client(succeeds = true) {
  const run = vi.fn(async () => succeeds);
  const name = `refresh-test-${(registered += 1)}`;
  functions.http(name, createRefreshHandler(run));
  return { run, request: supertest(getTestServer(name)) };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createRefreshHandler', () => {
  it('answers POST / with 204 and an empty body after a successful refresh', async () => {
    const { run, request } = client();
    const response = await request.post('/');
    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('answers 500 with an empty body when the refresh fails', async () => {
    const { run, request } = client(false);
    const response = await request.post('/');
    expect(response.status).toBe(500);
    expect(response.text).toBe('');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('answers 405 with Allow: POST for GET / and does not refresh', async () => {
    const { run, request } = client();
    const response = await request.get('/');
    expect(response.status).toBe(405);
    expect(response.headers.allow).toBe('POST');
    expect(run).not.toHaveBeenCalled();
  });

  it('answers 404 for any other path and does not refresh', async () => {
    const { run, request } = client();
    const response = await request.post('/refresh');
    expect(response.status).toBe(404);
    expect(run).not.toHaveBeenCalled();
  });

  it('ignores the query string and never logs it', async () => {
    const { run, request } = client();
    let stdout = '';
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      stdout += String(chunk);
      return true;
    });
    const response = await request.post('/?lat=41.88&q=home');
    expect(response.status).toBe(204);
    expect(run).toHaveBeenCalledTimes(1);
    expect(stdout).not.toContain('41.88');
    expect(stdout).not.toContain('home');
  });
});
