import { useState, type FormEvent } from 'react';
import { EVENT_CATEGORIES } from '../../api/events';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { CATEGORY_LABELS } from './EventCard';
import { checkFilters, hasErrors, type FilterErrors, type FilterValues } from './filters';

interface SearchFiltersProps {
  initial: FilterValues;
  initialErrors: FilterErrors;
  /** Called with the tidied URL query when the filters pass the checks. */
  onSearch: (urlQuery: string) => void;
  onClear: () => void;
}

/**
 * The search form. Typing changes nothing until Search (or Enter) is
 * pressed; the page then puts the filters in the URL and loads results.
 */
export function SearchFilters({ initial, initialErrors, onSearch, onClear }: SearchFiltersProps) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState(initialErrors);

  const bind = (key: keyof FilterValues) => ({
    value: values[key],
    error: errors[key],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [key]: event.target.value })),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const checked = checkFilters(values);
    setErrors(checked.errors);
    if (!hasErrors(checked.errors)) onSearch(checked.urlQuery);
  }

  const categoryId = 'filter-category';

  return (
    <form
      role="search"
      aria-label="Search events"
      noValidate
      onSubmit={submit}
      className="grid gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-4"
    >
      <TextField label="Name" type="search" {...bind('q')} />
      <TextField label="Venue" type="search" {...bind('venue')} />
      <div>
        <label htmlFor={categoryId} className="block text-sm font-medium text-slate-700">
          Category
        </label>
        <select
          id={categoryId}
          value={values.category}
          aria-invalid={errors.category ? true : undefined}
          aria-describedby={errors.category ? `${categoryId}-error` : undefined}
          onChange={(event) =>
            setValues((current) => ({ ...current, category: event.target.value }))
          }
          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
        >
          <option value="">Any category</option>
          {EVENT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {CATEGORY_LABELS[category]}
            </option>
          ))}
        </select>
        {errors.category && (
          <p id={`${categoryId}-error`} className="mt-1 text-sm text-red-600">
            {errors.category}
          </p>
        )}
      </div>
      <div className="hidden lg:block" aria-hidden="true" />
      <TextField label="From date" type="date" {...bind('from')} />
      <TextField label="To date" type="date" {...bind('to')} />
      <TextField label="Min price (₹)" inputMode="decimal" {...bind('min')} />
      <TextField label="Max price (₹)" inputMode="decimal" {...bind('max')} />
      <div className="flex gap-3 sm:col-span-2 lg:col-span-4">
        <Button type="submit">Search</Button>
        <Button variant="secondary" onClick={onClear}>
          Clear
        </Button>
      </div>
    </form>
  );
}
