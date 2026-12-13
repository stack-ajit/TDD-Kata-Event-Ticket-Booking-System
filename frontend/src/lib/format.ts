const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

/** Paise (as the API stores money) as Indian rupees: 150000 -> "₹1,500.00". */
export function formatRupees(paise: number): string {
  return rupees.format(paise / 100);
}

/**
 * A price typed in rupees ("1500", "1,500", "99.99", ".5") as whole paise.
 * Returns undefined for an empty box (no filter) and null for anything that
 * is not an amount of at most two decimal places, so the form can say so.
 * Works on the digits as text, so no floating-point rounding is involved.
 */
export function rupeesToPaise(input: string): number | null | undefined {
  const text = input.trim();
  if (text === '') return undefined;
  if (!/^(\d[\d,]*)?(\.\d{1,2})?$/.test(text) || text === '.') return null;
  const [whole = '', fraction = ''] = text.replace(/,/g, '').split('.');
  return Number(whole || '0') * 100 + Number(fraction.padEnd(2, '0'));
}

/** Paise back to what a person would type: 150000 -> "1500", 50 -> "0.5". */
export function paiseToRupeesInput(paise: number): string {
  const whole = Math.floor(paise / 100);
  const fraction = paise % 100;
  if (fraction === 0) return String(whole);
  return `${whole}.${String(fraction).padStart(2, '0').replace(/0$/, '')}`;
}

const dateParts = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });

/** "Mon, 15 Jun 2099", in the viewer's time zone. */
export function formatDate(iso: string): string {
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    dateParts.formatToParts(new Date(iso)).find((p) => p.type === type)?.value ?? '';
  return `${part('weekday')}, ${part('day')} ${part('month')} ${part('year')}`;
}

/** "6:30 pm", in the viewer's time zone. */
export function formatTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  return `${formatDate(iso)}, ${formatTime(iso)}`;
}

/**
 * A date box value ("2099-06-15") as the first or last instant of that day
 * in the viewer's time zone, so "to 15 June" includes events that evening.
 */
export function dayToIso(day: string, edge: 'start' | 'end'): string {
  const time = edge === 'start' ? '00:00:00.000' : '23:59:59.999';
  return new Date(`${day}T${time}`).toISOString();
}

/** An ISO time as the local day for a date box, or "" if it is not a date. */
export function isoToDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
