import { getTestServer } from '@google-cloud/functions-framework/testing';
import supertest from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/index.js';
import { refresh } from '../src/refresh.js';

vi.mock('../src/refresh.js', () => ({ refresh: vi.fn() }));

const request = supertest(getTestServer('refresh'));

beforeEach(() => {
  vi.mocked(refresh).mockReset().mockResolvedValue(true);
});

describe('refresh function', () => {
  it('answers POST / with 204 and an empty body after a successful refresh', async () => {
    const response = await request.post('/');
    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('answers 500 with an empty body when the refresh fails', async () => {
    vi.mocked(refresh).mockResolvedValue(false);
    const response = await request.post('/');
    expect(response.status).toBe(500);
    expect(response.text).toBe('');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('answers 405 with Allow: POST for GET / and does not refresh', async () => {
    const response = await request.get('/');
    expect(response.status).toBe(405);
    expect(response.headers.allow).toBe('POST');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('answers 404 for any other path and does not refresh', async () => {
    const response = await request.post('/refresh');
    expect(response.status).toBe(404);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('ignores the query string and never logs it', async () => {
    let stdout = '';
    const spy = vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      stdout += String(chunk);
      return true;
    });
    try {
      const response = await request.post('/?lat=41.88&q=home');
      expect(response.status).toBe(204);
      expect(refresh).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
    expect(stdout).not.toContain('41.88');
    expect(stdout).not.toContain('home');
  });
});
