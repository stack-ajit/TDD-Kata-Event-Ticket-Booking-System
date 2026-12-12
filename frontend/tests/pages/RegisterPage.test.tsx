import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, SESSION_KEY, USER, errorBody } from '../helpers/fixtures';
import { renderApp } from '../helpers/render';
import { server } from '../msw/server';

const name = () => screen.getByLabelText('Name');
const email = () => screen.getByLabelText('Email');
const password = () => screen.getByLabelText('Password');
const submit = () => screen.getByRole('button', { name: /create account/i });

const registered = () =>
  http.post(`${API}/api/auth/register`, () =>
    HttpResponse.json({ user: USER, token: 'token-new' }, { status: 201 }),
  );

describe('Register page', () => {
  it('has a heading, labelled fields with autocomplete, the password rule and a link to log in', () => {
    renderApp('/register');

    expect(screen.getByRole('heading', { name: 'Create an account' })).toBeInTheDocument();
    expect(name()).toHaveAttribute('autocomplete', 'name');
    expect(email()).toHaveAttribute('autocomplete', 'email');
    expect(password()).toHaveAttribute('type', 'password');
    expect(password()).toHaveAttribute('autocomplete', 'new-password');
    expect(password()).toHaveAccessibleDescription('At least 8 characters.');
    expect(screen.getByRole('link', { name: /log in/i })).toHaveAttribute('href', '/login');
  });

  it('shows every missing field, focuses the first, and sends nothing', async () => {
    let requests = 0;
    server.use(http.post(`${API}/api/auth/register`, () => (requests++, HttpResponse.json({}))));
    const { user } = renderApp('/register');

    await user.click(submit());

    expect(name()).toHaveAccessibleDescription('Name is required.');
    expect(email()).toHaveAccessibleDescription('Email is required.');
    expect(password()).toHaveAccessibleDescription(
      'Password must be at least 8 characters. At least 8 characters.',
    );
    expect(name()).toHaveFocus();
    expect(requests).toBe(0);
  });

  it('applies the backend’s limits: name up to 100, password 8 characters to 72 bytes', async () => {
    const { user } = renderApp('/register');

    await user.type(name(), 'x'.repeat(101));
    await user.type(email(), 'asha@example');
    // 7 characters: too short, even though "é" is 2 bytes.
    await user.type(password(), 'abcdeé1');
    await user.click(submit());

    expect(name()).toHaveAccessibleDescription('Name must be at most 100 characters.');
    expect(email()).toHaveAccessibleDescription('Enter a valid email address.');
    expect(password()).toHaveAccessibleDescription(
      'Password must be at least 8 characters. At least 8 characters.',
    );

    await user.clear(password());
    // 19 emoji = 19 characters but 76 bytes in UTF-8: over bcrypt's 72.
    await user.type(password(), '😀'.repeat(19));
    await user.click(submit());

    expect(password()).toHaveAccessibleDescription(
      'Password is too long: at most 72 bytes (emoji and accented letters count as more than one). At least 8 characters.',
    );
  });

  it('shows "email already registered" on the email field', async () => {
    server.use(
      http.post(`${API}/api/auth/register`, () =>
        HttpResponse.json(errorBody('EMAIL_TAKEN', 'An account with this email already exists.'), {
          status: 409,
        }),
      ),
    );
    const { user } = renderApp('/register');

    await user.type(name(), USER.name);
    await user.type(email(), USER.email);
    await user.type(password(), 'pw-123456');
    await user.click(submit());

    await waitFor(() =>
      expect(email()).toHaveAccessibleDescription('An account with this email already exists.'),
    );
    expect(email()).toHaveFocus();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('shows other server errors in an alert', async () => {
    server.use(http.post(`${API}/api/auth/register`, () => HttpResponse.error()));
    const { user } = renderApp('/register');

    await user.type(name(), USER.name);
    await user.type(email(), USER.email);
    await user.type(password(), 'pw-123456');
    await user.click(submit());

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.');
  });

  it('sends trimmed values, logs in at once and goes to the events page', async () => {
    let body: unknown;
    server.use(
      http.post(`${API}/api/auth/register`, async ({ request }) => {
        body = await request.json();
        await delay(30);
        return HttpResponse.json({ user: USER, token: 'token-new' }, { status: 201 });
      }),
    );
    const { user } = renderApp('/register');

    await user.type(name(), `  ${USER.name}  `);
    await user.type(email(), ` ${USER.email} `);
    await user.type(password(), ' pw-123456 ');
    await user.click(submit());

    expect(screen.getByRole('button', { name: 'Creating account…' })).toBeDisabled();
    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    // Passwords are sent exactly as typed: spaces can be part of a password.
    expect(body).toEqual({ name: USER.name, email: USER.email, password: ' pw-123456 ' });
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!).token).toBe('token-new');
  });

  it('is reachable from the login page', async () => {
    server.use(registered());
    const { user } = renderApp('/login');

    await user.click(screen.getByRole('link', { name: /create an account/i }));

    expect(screen.getByRole('heading', { name: 'Create an account' })).toBeInTheDocument();
  });
});
