import { readFileSync } from 'node:fs';
import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';

/**
 * backend/openapi.yaml. src/docs and dist/docs sit at the same depth, so the
 * same relative path works under tsx (dev, tests) and node dist (production).
 */
const SPEC_URL = new URL('../../openapi.yaml', import.meta.url);

/**
 * Public API documentation: Swagger UI at /api/docs/ and the raw contract at
 * /api/docs/openapi.yaml. It describes the API; it exposes no user data, and
 * every real endpoint keeps its own authentication.
 *
 * Swagger UI loads only same-origin scripts (swagger-ui-bundle.js and
 * swagger-ui-init.js) plus inline styles, which helmet's default CSP already
 * allows, so the docs keep exactly the same CSP as the rest of the API.
 */
export function createDocsRouter(): Router {
  const spec = readFileSync(SPEC_URL, 'utf8');
  const router = Router();

  router.get('/openapi.yaml', (_req, res) => {
    res.type('application/yaml').send(spec);
  });

  router.use(
    '/',
    swaggerUi.serve,
    swaggerUi.setup(undefined, {
      customSiteTitle: 'Event Ticket Booking API',
      // url wins over a ?url= query, so the page only ever shows our spec;
      // validatorUrl null stops Swagger UI sending the spec to a remote validator.
      swaggerOptions: { url: '/api/docs/openapi.yaml', validatorUrl: null },
    }),
  );

  return router;
}
