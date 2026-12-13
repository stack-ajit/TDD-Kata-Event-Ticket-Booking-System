import { useCallback, useSyncExternalStore } from 'react';

/** True while the media query matches; updates when the window is resized. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window.matchMedia !== 'function') return () => undefined;
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  const read = () =>
    typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : true;
  return useSyncExternalStore(subscribe, read, read);
}

/** Tailwind's md breakpoint: tables at 768px and wider, cards below. */
export const WIDE_SCREEN = '(min-width: 768px)';
