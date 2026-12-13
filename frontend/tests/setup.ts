import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { installMatchMedia, resetViewport } from './helpers/viewport';
import { server } from './msw/server';

// A desktop-width screen unless a test sets another with setViewportWidth().
installMatchMedia();

// Any request without a handler fails the test, so nothing reaches a real network.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  cleanup();
  localStorage.clear();
  resetViewport();
});
afterAll(() => server.close());
