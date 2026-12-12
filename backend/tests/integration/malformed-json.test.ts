import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/app.js';

describe('malformed JSON bodies', () => {
  it('are rejected with 400 VALIDATION_ERROR', async () => {
    const response = await request(createTestApp())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"tickets": 2');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'Request body is not valid JSON.', details: [] },
    });
  });
});
