/**
 * jsdom has no layout and no window.matchMedia. This fake answers
 * "(min-width: Npx)" and "(max-width: Npx)" queries from a width that tests
 * set, and tells listeners when it changes, like a browser being resized.
 */
type Listener = (event: { matches: boolean }) => void;

let width = 1280;
const queries = new Set<{ media: string; listeners: Set<Listener>; last: boolean }>();

function matches(media: string): boolean {
  const min = /\(min-width:\s*(\d+)px\)/.exec(media);
  const max = /\(max-width:\s*(\d+)px\)/.exec(media);
  return (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]));
}

export function installMatchMedia(): void {
  window.matchMedia = (media: string) => {
    const entry = { media, listeners: new Set<Listener>(), last: matches(media) };
    queries.add(entry);
    return {
      media,
      get matches() {
        return matches(media);
      },
      onchange: null,
      addEventListener: (_type: string, listener: Listener) => entry.listeners.add(listener),
      removeEventListener: (_type: string, listener: Listener) => entry.listeners.delete(listener),
      addListener: (listener: Listener) => entry.listeners.add(listener),
      removeListener: (listener: Listener) => entry.listeners.delete(listener),
      dispatchEvent: () => true,
    } as unknown as MediaQueryList;
  };
}

/** Sets the fake screen width and notifies every query whose answer changed. */
export function setViewportWidth(next: number): void {
  width = next;
  for (const entry of queries) {
    const now = matches(entry.media);
    if (now !== entry.last) {
      entry.last = now;
      entry.listeners.forEach((listener) => listener({ matches: now }));
    }
  }
}

export function resetViewport(): void {
  width = 1280;
  queries.clear();
}
