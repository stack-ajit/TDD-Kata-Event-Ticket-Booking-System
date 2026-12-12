import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section className="py-16 text-center">
      <p className="text-sm font-semibold text-indigo-600">404</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Page not found</h1>
      <p className="mt-2 text-slate-600">There is no page at this address.</p>
      <Link
        to="/events"
        className="mt-6 inline-block font-semibold text-indigo-600 hover:text-indigo-700"
      >
        Back to events
      </Link>
    </section>
  );
}
