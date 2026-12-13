import type { PrismaClient } from '../db/prisma.js';

export interface DemoEvent {
  code: string;
  name: string;
  venue: string;
  category: 'concert' | 'conference' | 'sports' | 'theatre' | 'other';
  /** Whole days after the seed runs. */
  daysFromNow: number;
  /** Start time in UTC as "HH:MM" (13:00 UTC is 6:30 pm in India). */
  utcTime: string;
  priceCents: number;
  seatsAvailable: number;
}

export const DEMO_EVENTS: DemoEvent[] = [];

export function demoEventStart(_event: DemoEvent, _now: Date): Date {
  throw new Error('Not implemented');
}

export interface SeedDemoOptions {
  prisma: PrismaClient;
  now: Date;
  log: (line: string) => void;
}

export async function seedDemoEvents(
  _options: SeedDemoOptions,
): Promise<{ created: number; skipped: number }> {
  throw new Error('Not implemented');
}

export function checkDemoTarget(_env: Record<string, string | undefined>): string {
  throw new Error('Not implemented');
}
