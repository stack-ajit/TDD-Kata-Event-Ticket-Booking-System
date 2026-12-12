import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/app.js';

/**
 * express.json() rejects some bodies before any route runs. Those are the
 * client's mistakes, so they must get a 4xx in the standard error shape,
 * never the generic 500.
 */
describe('request bodies rejected by the JSON parser', () => {
  it('answers a body over 10 KB with 413 PAYLOAD_TOO_LARGE', async () => {
    const body = JSON.stringify({ email: 'big@example.com', password: 'x'.repeat(11 * 1024) });

    const response = await request(createTestApp())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(body);

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body must be at most 10 KB.',
        details: [],
      },
    });
  });

  it('still accepts a body just under 10 KB (it reaches validation)', async () => {
    const body = JSON.stringify({ email: 'big@example.com', password: 'x'.repeat(9 * 1024) });

    const response = await request(createTestApp())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('answers a JSON body in an unsupported charset with 415 UNSUPPORTED_MEDIA_TYPE', async () => {
    const response = await request(createTestApp())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json; charset=latin1')
      .send('{"email":"a@example.com","password":"x"}');

    expect(response.status).toBe(415);
    expect(response.body).toEqual({
      error: {
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Request body must be JSON encoded as UTF-8.',
        details: [],
      },
    });
  });
});
