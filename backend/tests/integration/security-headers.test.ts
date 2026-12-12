import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestApp, TEST_CONFIG } from '../helpers/app.js';

/**
 * CORS is a browser access policy: it tells a browser which other origins may
 * read our responses. It is not authentication and not a firewall: curl or a
 * server can still call the API, so every protected route still needs a token.
 */
describe('security headers (helmet)', () => {
  it('does not reveal the framework through X-Powered-By', async () => {
    const response = await request(createTestApp()).get('/api/health');

    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('sets baseline security headers', async () => {
    const response = await request(createTestApp()).get('/api/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(response.headers['content-security-policy']).toBeDefined();
  });
});

describe('CORS', () => {
  const allowed = TEST_CONFIG.corsOrigin;
  const refused = 'https://evil.example';

  it('allows the configured frontend origin on a simple request', async () => {
    const response = await request(createTestApp()).get('/api/health').set('Origin', allowed);

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe(allowed);
  });

  it('answers a preflight from the configured origin with the allowed methods and headers', async () => {
    const response = await request(createTestApp())
      .options('/api/auth/login')
      .set('Origin', allowed)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Content-Type, Authorization');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(allowed);
    expect(response.headers['access-control-allow-methods']).toContain('POST');
    expect(response.headers['access-control-allow-headers']?.toLowerCase()).toContain(
      'authorization',
    );
  });

  it('gives no Access-Control-Allow-Origin to a different origin', async () => {
    const response = await request(createTestApp()).get('/api/health').set('Origin', refused);

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('does not approve a preflight from a different origin', async () => {
    const response = await request(createTestApp())
      .options('/api/auth/login')
      .set('Origin', refused)
      .set('Access-Control-Request-Method', 'POST');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('still serves non-browser callers with no Origin header (CORS is not a firewall)', async () => {
    const response = await request(createTestApp()).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});
