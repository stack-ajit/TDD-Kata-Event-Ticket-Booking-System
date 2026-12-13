import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatDateTime,
  formatRupees,
  formatTime,
  rupeesToPaise,
  dayToIso,
  isoToDay,
  paiseToRupeesInput,
} from '../../src/lib/format';

describe('formatRupees (prices are stored in paise)', () => {
  it.each([
    [150_000, '₹1,500.00'],
    [0, '₹0.00'],
    [5, '₹0.05'],
    [1_234_567_89, '₹12,34,567.89'],
    [10_000_000, '₹1,00,000.00'],
  ])('%i paise -> %s (Indian digit grouping, two decimals)', (paise, text) => {
    expect(formatRupees(paise)).toBe(text);
  });
});

describe('rupeesToPaise (what the user types in a price filter)', () => {
  it.each([
    ['1500', 150_000],
    ['1,500', 150_000],
    ['1,50,000.5', 15_000_050],
    ['  99.99 ', 9_999],
    ['0', 0],
    ['.5', 50],
  ])('"%s" -> %i paise', (input, paise) => {
    expect(rupeesToPaise(input)).toBe(paise);
  });

  it('returns undefined for an empty box (no filter)', () => {
    expect(rupeesToPaise('')).toBeUndefined();
    expect(rupeesToPaise('   ')).toBeUndefined();
  });

  it.each(['-1', 'abc', '1.234', '1e3', '₹', '1..2', '1,5,0,0.0.0'])(
    'returns null for "%s" (not a valid amount)',
    (input) => {
      expect(rupeesToPaise(input)).toBeNull();
    },
  );

  it('round-trips with paiseToRupeesInput, for putting a URL value back in the box', () => {
    expect(paiseToRupeesInput(150_000)).toBe('1500');
    expect(paiseToRupeesInput(9_999)).toBe('99.99');
    expect(paiseToRupeesInput(50)).toBe('0.5');
    expect(rupeesToPaise(paiseToRupeesInput(15_000_050))).toBe(15_000_050);
  });
});

describe('dates, shown in the viewer’s time zone (tests run in Asia/Kolkata)', () => {
  const iso = '2099-06-15T13:00:00.000Z'; // 6:30 pm in India

  it('formats the date, the time and both', () => {
    expect(formatDate(iso)).toBe('Mon, 15 Jun 2099');
    expect(formatTime(iso)).toBe('6:30 pm');
    expect(formatDateTime(iso)).toBe('Mon, 15 Jun 2099, 6:30 pm');
  });

  it('uses the local day, which can differ from the UTC day', () => {
    expect(formatDate('2099-06-15T20:00:00.000Z')).toBe('Tue, 16 Jun 2099');
  });

  it('turns a date box value into the start or end of that local day', () => {
    expect(dayToIso('2099-06-15', 'start')).toBe('2099-06-14T18:30:00.000Z');
    expect(dayToIso('2099-06-15', 'end')).toBe('2099-06-15T18:29:59.999Z');
  });

  it('turns an ISO time back into the local day for the date box', () => {
    expect(isoToDay('2099-06-14T18:30:00.000Z')).toBe('2099-06-15');
    expect(isoToDay('not a date')).toBe('');
  });
});
