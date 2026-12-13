import type { ReactNode } from 'react';

const STYLES = {
  error: 'border-red-200 bg-red-50 text-red-800',
  info: 'border-amber-200 bg-amber-50 text-amber-900',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
} as const;

/**
 * A message box. Errors use role="alert" (read out at once); notices and
 * confirmations use role="status" (read out politely).
 */
export function Alert({ tone, children }: { tone: keyof typeof STYLES; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-lg border px-4 py-3 text-sm ${STYLES[tone]}`}
    >
      {children}
    </div>
  );
}
