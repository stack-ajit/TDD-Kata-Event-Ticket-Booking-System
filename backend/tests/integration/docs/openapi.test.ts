import SwaggerParser from '@apidevtools/swagger-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BODY_LIMIT_KB } from '../../../src/middleware/error-handler.js';
import {
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_CHARACTERS,
} from '../../../src/modules/auth/auth.schemas.js';
import { EVENT_CATEGORIES, EVENT_LIMITS } from '../../../src/modules/events/event.schemas.js';
import { createTestApp } from '../../helpers/app.js';
import { adminToken, insertTokenUsers, userToken } from '../../helpers/auth.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import {
  errorCodesUsedInSource,
  listExpressRoutes,
  loadDereferencedSpec,
  loadSpec,
  operation,
  requiresToken,
  specOperations,
  type OpenApiDocument,
  type Operation,
} from '../../helpers/openapi.js';
import { testPrisma } from '../../helpers/prisma.js';

/** The docs describe the API; they do not document themselves. */
const isDocsRoute = (route: string) => route.split(' ')[1]!.startsWith('/api/docs');

const SAMPLE_ID = '00000000-0000-4000-8000-000000000000';
const concrete = (path: string) => path.replace(/\{\w+\}/g, SAMPLE_ID);

const spec = loadSpec();
const operations = specOperations(spec);
const statusesOf = (key: string) => Object.keys(operation(spec, key).responses ?? {});
const adminOnly = (key: string) => operation(spec, key)['x-required-role'] === 'admin';

describe('openapi.yaml is a valid OpenAPI 3 document', () => {
  it('passes swagger-parser validation', async () => {
    await expect(SwaggerParser.validate(loadSpec() as never)).resolves.toBeDefined();
  });

  it('is OpenAPI 3.1 with a title, version and bearer-token scheme', () => {
    expect(spec.openapi).toMatch(/^3\.1\.\d+$/);
    expect(spec.info.title).toBeTruthy();
    expect(spec.info.version).toBeTruthy();
    expect(spec.components.securitySchemes.bearerAuth).toMatchObject({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
  });
});

describe('route parity between openapi.yaml and Express', () => {
  const expressRoutes = listExpressRoutes(createTestApp()).filter((r) => !isDocsRoute(r));

  it('documents every route Express serves', () => {
    expect(expressRoutes.filter((route) => !operations.includes(route))).toEqual([]);
  });

  it('documents no route that Express does not serve', () => {
    expect(operations.filter((route) => !expressRoutes.includes(route))).toEqual([]);
  });

  it('covers exactly the 12 API endpoints', () => {
    expect(operations).toHaveLength(12);
    expect(new Set(operations).size).toBe(12);
  });
});

describe('error codes', () => {
  const documented = (spec.components?.schemas?.ErrorCode?.enum ?? []) as string[];
  const used = errorCodesUsedInSource();

  it('finds the codes in source (guards the scan itself)', () => {
    expect(used).toEqual(
      expect.arrayContaining(['VALIDATION_ERROR', 'INTERNAL_ERROR', 'FORBIDDEN']),
    );
  });

  it('documents every error code the backend uses', () => {
    expect(used.filter((code) => !documented.includes(code))).toEqual([]);
  });

  it('documents no error code the backend never sends', () => {
    expect(documented.filter((code) => !used.includes(code))).toEqual([]);
  });
});

describe('every operation is fully described', () => {
  let deref: OpenApiDocument;
  beforeAll(async () => {
    deref = await loadDereferencedSpec();
  });

  it.each(operations)('%s has an id, summary, tag and description', (key) => {
    const op = operation(spec, key);
    expect(op.operationId).toMatch(/^[a-z][A-Za-z]+$/);
    expect(op.summary).toBeTruthy();
    expect(op.description).toBeTruthy();
    expect(op.tags).toHaveLength(1);
  });

  it.each(operations)('%s documents its success response with a schema', (key) => {
    const op = operation(deref, key);
    const success = Object.keys(op.responses).filter((s) => s.startsWith('2'));
    expect(success).toHaveLength(1);
    const response = op.responses[success[0]!];
    if (success[0] === '204') {
      expect(response.content).toBeUndefined();
    } else {
      expect(response.content['application/json'].schema).toBeDefined();
    }
  });

  it.each(operations)('%s uses the standard error body for every error response', (key) => {
    const op = operation(deref, key);
    for (const [status, response] of Object.entries<Operation>(op.responses)) {
      if (Number(status) < 400) continue;
      expect(response.content['application/json'].schema, `${key} ${status}`).toEqual(
        deref.components.schemas.Error,
      );
    }
  });

  it.each(operations)('%s documents 500 INTERNAL_ERROR', (key) => {
    expect(statusesOf(key)).toContain('500');
  });

  it.each(operations.filter((key) => requiresToken(spec, operation(spec, key))))(
    '%s documents 401 because it needs a token',
    (key) => {
      expect(statusesOf(key)).toContain('401');
    },
  );

  it.each(operations.filter(adminOnly))('%s documents 403 because it is admin-only', (key) => {
    expect(statusesOf(key)).toContain('403');
  });

  it.each(operations.filter((key) => /\{\w+\}/.test(key)))(
    '%s documents 400 for a malformed id and 404 for an unknown one',
    (key) => {
      expect(statusesOf(key)).toEqual(expect.arrayContaining(['400', '404']));
    },
  );

  it.each(operations.filter((key) => operation(spec, key).requestBody))(
    '%s documents 400, 413 and 415 because it takes a JSON body',
    (key) => {
      expect(statusesOf(key)).toEqual(expect.arrayContaining(['400', '413', '415']));
    },
  );

  it.each(operations.filter((key) => key.includes('/api/auth/')))(
    '%s documents 429 because /api/auth is rate limited',
    (key) => {
      expect(statusesOf(key)).toContain('429');
    },
  );
});

describe('documented limits match the code', () => {
  let deref: OpenApiDocument;
  beforeAll(async () => {
    deref = await loadDereferencedSpec();
  });
  const schema = (name: string) => deref.components.schemas[name];

  it('states the JSON body limit in the 413 response', () => {
    expect(deref.components.responses.PayloadTooLarge.description).toContain(`${BODY_LIMIT_KB} KB`);
  });

  it('documents the password and name limits for sign-up', () => {
    const { password, name } = schema('RegisterRequest').properties;
    expect(password.minLength).toBe(MIN_PASSWORD_CHARACTERS);
    expect(password.maxLength).toBe(MAX_PASSWORD_BYTES);
    expect(password.description).toContain(`${MAX_PASSWORD_BYTES} bytes`);
    expect(name.maxLength).toBe(100);
  });

  it('documents the event field limits', () => {
    const props = schema('CreateEventRequest').properties;
    expect(props.name.maxLength).toBe(EVENT_LIMITS.maxTextLength);
    expect(props.venue.maxLength).toBe(EVENT_LIMITS.maxTextLength);
    expect(props.priceCents).toMatchObject({ minimum: 0, maximum: EVENT_LIMITS.maxPriceCents });
    expect(props.seatsAvailable).toMatchObject({ minimum: 0, maximum: EVENT_LIMITS.maxSeats });
    expect(schema('EventCategory').enum).toEqual([...EVENT_CATEGORIES]);
  });

  it('documents the ticket and add-seats range', () => {
    const range = { minimum: 1, maximum: EVENT_LIMITS.maxSeats };
    expect(schema('BookTicketsRequest').properties.tickets).toMatchObject(range);
    expect(schema('AddSeatsRequest').properties.seats).toMatchObject(range);
  });

  it('documents the search filter limits', () => {
    const params = Object.fromEntries(
      operation(deref, 'GET /api/events/search').parameters.map((p: Operation) => [
        p.name,
        p.schema,
      ]),
    );
    expect(Object.keys(params).sort()).toEqual(
      ['category', 'from', 'maxPrice', 'minPrice', 'q', 'to', 'venue'].sort(),
    );
    expect(params.q.maxLength).toBe(EVENT_LIMITS.maxTextLength);
    expect(params.venue.maxLength).toBe(EVENT_LIMITS.maxTextLength);
    expect(params.maxPrice).toMatchObject({ minimum: 0, maximum: EVENT_LIMITS.maxPriceCents });
  });
});

describe('documented authentication and roles match real behaviour', () => {
  const app = createTestApp();
  beforeAll(async () => {
    await resetDatabase();
    await insertTokenUsers();
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  const send = (key: string, token?: string) => {
    const [method, path] = key.split(' ') as [string, string];
    const req = request(app)[method.toLowerCase() as 'get'](concrete(path));
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  it.each(operations)('%s answers 401 without a token exactly when documented', async (key) => {
    const response = await send(key);
    expect(response.status === 401, `${key} -> ${response.status}`).toBe(
      requiresToken(spec, operation(spec, key)),
    );
  });

  it.each(operations.filter((key) => requiresToken(spec, operation(spec, key))))(
    '%s answers 403 to a normal user exactly when documented as admin-only',
    async (key) => {
      const response = await send(key, await userToken());
      expect(response.status === 403, `${key} -> ${response.status}`).toBe(adminOnly(key));
    },
  );

  it.each(operations.filter(adminOnly))('%s lets an admin past the role check', async (key) => {
    const response = await send(key, await adminToken());
    expect([401, 403]).not.toContain(response.status);
  });
});
