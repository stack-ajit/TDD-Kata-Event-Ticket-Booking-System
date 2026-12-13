import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import { EVENT_CATEGORIES } from '../../api/events';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { CATEGORY_LABELS } from '../events/EventCard';
import {
  checkEventForm,
  serverFieldErrors,
  type EventFormErrors,
  type EventFormMode,
  type EventFormValues,
  type EventPayload,
} from './eventRules';

const FIELD_ORDER: (keyof EventFormValues)[] = [
  'code',
  'name',
  'venue',
  'category',
  'startsAt',
  'price',
  'seats',
];

interface EventFormProps {
  mode: EventFormMode;
  initial: EventFormValues;
  submitLabel: string;
  /** Sends the body; a rejection with an ApiError is shown on the form. */
  onSubmit: (payload: EventPayload) => Promise<unknown>;
}

/**
 * The create and edit form. Mistakes the API would refuse are shown beside
 * their boxes before sending; the API's own field errors land there too.
 */
export function EventForm({ mode, initial, submitLabel, onSubmit }: EventFormProps) {
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const focusFirst = (found: EventFormErrors) => {
    const first = FIELD_ORDER.find((key) => found[key]);
    const element = first ? form.current?.elements.namedItem(first) : null;
    if (element instanceof HTMLElement) element.focus();
  };

  const bind = (key: keyof EventFormValues) => ({
    name: key,
    value: values[key],
    error: errors[key],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [key]: event.target.value })),
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setAlert(null);
    const checked = checkEventForm(values, mode, new Date());
    setErrors(checked.errors);
    if (!checked.payload) {
      focusFirst(checked.errors);
      return;
    }
    setSaving(true);
    try {
      await onSubmit(checked.payload);
    } catch (error) {
      setSaving(false);
      const fieldErrors = error instanceof ApiError ? serverFieldErrors(error) : {};
      if (Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors);
        focusFirst(fieldErrors);
      } else {
        setAlert(
          error instanceof Error ? error.message : 'Something went wrong. Please try again.',
        );
      }
    }
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => void submit(event)}
      className="space-y-5 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
    >
      {alert && <Alert tone="error">{alert}</Alert>}
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Code"
          hint="3 to 32 letters, digits or hyphens, e.g. ROCK-2099."
          autoCapitalize="characters"
          {...bind('code')}
        />
        <SelectField label="Category" {...bind('category')}>
          <option value="">Choose…</option>
          {EVENT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {CATEGORY_LABELS[category]}
            </option>
          ))}
        </SelectField>
        <TextField label="Name" className="sm:col-span-2" {...bind('name')} />
        <TextField label="Venue" className="sm:col-span-2" {...bind('venue')} />
        <TextField
          label="Start date and time"
          type="datetime-local"
          hint="In your local time."
          {...bind('startsAt')}
        />
        <TextField
          label="Price (₹)"
          inputMode="decimal"
          hint="Up to ₹1,00,000. Use 0 for a free event."
          {...bind('price')}
        />
        {mode === 'create' ? (
          <TextField label="Seats" inputMode="numeric" hint="0 to 1,00,000." {...bind('seats')} />
        ) : (
          <TextField
            label="Seats"
            value={values.seats}
            readOnly
            hint="Seats can't be changed here. Use Add seats on the events list."
          />
        )}
      </div>
      <div className="flex gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </Button>
        <Link
          to="/admin"
          className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
