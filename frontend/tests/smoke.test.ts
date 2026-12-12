import { expect, it } from 'vitest';

it('runs in a browser-like environment', () => {
  expect(document.body).toBeInTheDocument();
});
