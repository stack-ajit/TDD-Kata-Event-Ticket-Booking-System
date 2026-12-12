import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import SwaggerParser from '@apidevtools/swagger-parser';
import type { Express } from 'express';
import { parse } from 'yaml';

export const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

/* eslint-disable @typescript-eslint/no-explicit-any -- OpenAPI documents are untyped JSON. */
export type OpenApiDocument = Record<string, any>;
export type Operation = Record<string, any>;

const SPEC_PATH = new URL('../../openapi.yaml', import.meta.url);
// fileURLToPath, not URL.pathname: pathname gives "/C:/..." with %20 on Windows.
const SRC_DIR = fileURLToPath(new URL('../../src/', import.meta.url));

/** backend/openapi.yaml parsed as plain data ($refs left in place). */
export function loadSpec(): OpenApiDocument {
  return parse(readFileSync(SPEC_PATH, 'utf8')) as OpenApiDocument;
}

/** The same document with every $ref replaced by its target. */
export async function loadDereferencedSpec(): Promise<OpenApiDocument> {
  return (await SwaggerParser.dereference(loadSpec() as never)) as OpenApiDocument;
}

/** "GET /api/events/{id}" for every operation in the document. */
export function specOperations(spec: OpenApiDocument): string[] {
  return Object.entries(spec.paths ?? {}).flatMap(([path, item]) =>
    HTTP_METHODS.filter((method) => (item as Record<string, unknown>)[method]).map(
      (method) => `${method.toUpperCase()} ${path}`,
    ),
  );
}

/** Looks up one operation by "METHOD /path/{param}". */
export function operation(spec: OpenApiDocument, key: string): Operation {
  const [method, path] = key.split(' ') as [string, string];
  return spec.paths[path][method.toLowerCase()];
}

/** The operation's security, falling back to the document-wide default. */
export function requiresToken(spec: OpenApiDocument, op: Operation): boolean {
  const security = (op.security ?? spec.security ?? []) as unknown[];
  return security.length > 0;
}

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
  rawPath?: string;
  handle?: { stack?: Layer[] };
}

/**
 * Every route Express will actually answer, as "GET /api/events/{id}". It
 * walks app.router.stack (Express 5): a router layer carries its mount path
 * in rawPath, and a route layer carries its own path and methods.
 */
export function listExpressRoutes(app: Express): string[] {
  const routes: string[] = [];
  const walk = (stack: Layer[], prefix: string) => {
    for (const layer of stack) {
      if (layer.route) {
        const path = `${prefix}${layer.route.path}`.replace(/\/$/, '') || '/';
        const openApiPath = path.replace(/:(\w+)/g, '{$1}');
        for (const method of Object.keys(layer.route.methods)) {
          routes.push(`${method.toUpperCase()} ${openApiPath}`);
        }
      } else if (layer.handle?.stack) {
        walk(layer.handle.stack, `${prefix}${layer.rawPath ?? ''}`);
      }
    }
  };
  walk((app as unknown as { router: { stack: Layer[] } }).router.stack, '');
  return routes;
}

/** Every error code that backend source passes to AppError or writes as `code: '...'`. */
export function errorCodesUsedInSource(): string[] {
  const codes = new Set<string>();
  const pattern = /(?:AppError\(\s*\d{3},\s*|code:\s*)'([A-Z][A-Z_]+)'/g;
  const visit = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'generated') visit(full);
      } else if (entry.name.endsWith('.ts')) {
        for (const match of readFileSync(full, 'utf8').matchAll(pattern)) codes.add(match[1]!);
      }
    }
  };
  visit(SRC_DIR);
  return [...codes].sort();
}
