import { readFileSync } from 'node:fs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app.js';
import { createTestApp, TEST_CONFIG } from '../../helpers/app.js';
import { testPrisma } from '../../helpers/prisma.js';

/** Read per test, so a missing file fails only the test that needs it. */
const specOnDisk = () => readFileSync(new URL('../../../openapi.yaml', import.meta.url), 'utf8');

function appWithDocs(docsEnabled: boolean) {
  return createApp({ prisma: testPrisma, config: { ...TEST_CONFIG, docsEnabled } });
}

/** The CSP every ordinary API route sends today (helmet's default policy). */
async function apiCsp(): Promise<string | undefined> {
  const response = await request(createTestApp()).get('/api/health');
  return response.headers['content-security-policy'];
}

describe('API docs when DOCS_ENABLED is true (the default)', () => {
  it('serves Swagger UI at /api/docs/ without a token', async () => {
    const response = await request(createTestApp()).get('/api/docs/');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/^text\/html/);
    expect(response.text).toContain('swagger-ui');
  });

  it('redirects /api/docs to /api/docs/ so the page assets resolve', async () => {
    const response = await request(createTestApp()).get('/api/docs');

    expect(response.status).toBe(301);
    expect(response.headers.location).toBe('/api/docs/');
  });

  it('points Swagger UI at our own spec, not a remote one', async () => {
    const response = await request(createTestApp()).get('/api/docs/swagger-ui-init.js');

    expect(response.status).toBe(200);
    expect(response.text).toContain('"url": "/api/docs/openapi.yaml"');
  });

  it('serves the raw OpenAPI document at /api/docs/openapi.yaml without a token', async () => {
    const response = await request(createTestApp()).get('/api/docs/openapi.yaml');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/^application\/yaml/);
    expect(response.text).toBe(specOnDisk());
    expect(response.text).toMatch(/^openapi: 3\./);
  });

  it('keeps the security headers on the docs pages', async () => {
    for (const path of ['/api/docs/', '/api/docs/openapi.yaml']) {
      const response = await request(createTestApp()).get(path);

      expect(response.headers['x-powered-by'], path).toBeUndefined();
      expect(response.headers['x-content-type-options'], path).toBe('nosniff');
      expect(response.headers['x-frame-options'], path).toBe('SAMEORIGIN');
      expect(response.headers['strict-transport-security'], path).toBeDefined();
    }
  });

  it('does not loosen the CSP for Swagger UI: no inline or eval scripts', async () => {
    const response = await request(createTestApp()).get('/api/docs/');
    const csp = response.headers['content-security-policy'] ?? '';
    const scriptSrc = csp.split(';').find((d) => d.trim().startsWith('script-src')) ?? '';

    expect(scriptSrc.trim()).toBe("script-src 'self'");
    expect(csp).not.toContain('unsafe-eval');
  });

  it('leaves the CSP of ordinary API routes unchanged', async () => {
    const docs = await request(createTestApp()).get('/api/docs/');

    expect(await apiCsp()).toBe(docs.headers['content-security-policy']);
    expect(await apiCsp()).toContain("default-src 'self'");
  });

  it('still requires a token on the real endpoints', async () => {
    const app = createTestApp();

    expect((await request(app).get('/api/events')).status).toBe(401);
    expect((await request(app).get('/api/bookings/me')).status).toBe(401);
  });
});

describe('API docs when DOCS_ENABLED is false', () => {
  it.each(['/api/docs', '/api/docs/', '/api/docs/openapi.yaml', '/api/docs/swagger-ui-init.js'])(
    'answers %s with the standard 404',
    async (path) => {
      const response = await request(appWithDocs(false)).get(path);

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('NOT_FOUND');
    },
  );

  it('keeps the rest of the API working', async () => {
    const response = await request(appWithDocs(false)).get('/api/health');

    expect(response.status).toBe(200);
  });
});
