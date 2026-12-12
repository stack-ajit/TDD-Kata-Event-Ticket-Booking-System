import { act, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ADMIN, API, USER, errorBody, expiredOn, loginOk, saveSession } from '../helpers/fixtures';
import { renderApp } from '../helpers/render';
import { server } from '../msw/server';

const heading = (name: string) => screen.findByRole('heading', { name });
const loggedInAs = (user = USER) =>
  saveSession({ token: user.role === 'admin' ? 'token-admin' : 'token-user', user });

async function logIn(user: ReturnType<typeof renderApp>['user'], email = USER.email) {
  await user.type(screen.getByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), 'pw-123456');
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('route guards', () => {
  it.each(['/events', '/bookings', '/admin', '/'])(
    'sends a logged-out visitor from %s to the login page',
    async (path) => {
      renderApp(path);

      expect(await heading('Log in')).toBeInTheDocument();
    },
  );

  it('returns to the page that was asked for after logging in', async () => {
    server.use(loginOk());
    const { user } = renderApp('/bookings');

    await logIn(user);

    expect(await heading('My bookings')).toBeInTheDocument();
  });

  it('opens / as the events page when logged in', async () => {
    loggedInAs();
    renderApp('/');

    expect(await heading('Upcoming events')).toBeInTheDocument();
  });

  it('sends a normal user away from the admin page to the events page', async () => {
    loggedInAs(USER);
    renderApp('/admin');

    expect(await heading('Upcoming events')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Manage events' })).not.toBeInTheDocument();
  });

  it('lets an admin open the admin page', async () => {
    loggedInAs(ADMIN);
    renderApp('/admin');

    expect(await heading('Manage events')).toBeInTheDocument();
  });

  it.each(['/login', '/register'])(
    'sends a logged-in user from %s to the events page',
    async (path) => {
      loggedInAs();
      renderApp(path);

      expect(await heading('Upcoming events')).toBeInTheDocument();
    },
  );

  it('shows a not-found page for unknown addresses', async () => {
    loggedInAs();
    renderApp('/no-such-page');

    expect(await heading('Page not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to events/i })).toHaveAttribute(
      'href',
      '/events',
    );
  });
});

describe('session expiry', () => {
  it('sends the user to login with the expiry notice, then back to the same page', async () => {
    loggedInAs();
    server.use(expiredOn('/api/bookings/me'), loginOk());
    const { user, auth } = renderApp('/bookings');
    expect(await heading('My bookings')).toBeInTheDocument();

    await act(() => auth.current!.api.get('/api/bookings/me').catch(() => undefined));

    expect(await heading('Log in')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your session has expired. Please log in again.',
    );

    await logIn(user);

    expect(await heading('My bookings')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('does not loop: a wrong password on the login page just shows its error', async () => {
    loggedInAs();
    server.use(
      expiredOn('/api/bookings/me'),
      http.post(`${API}/api/auth/login`, () =>
        HttpResponse.json(errorBody('INVALID_CREDENTIALS', 'Email or password is incorrect.'), {
          status: 401,
        }),
      ),
    );
    const { user, auth } = renderApp('/bookings');
    await heading('My bookings');
    await act(() => auth.current!.api.get('/api/bookings/me').catch(() => undefined));
    await heading('Log in');

    await logIn(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.');
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('shows no expiry notice when the visitor was simply logged out', async () => {
    renderApp('/bookings');

    expect(await heading('Log in')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
