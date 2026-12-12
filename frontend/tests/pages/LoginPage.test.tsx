import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { describe, expect, it } from 'vitest';
import { API, SESSION_KEY, USER, errorBody, loginOk } from '../helpers/fixtures';
import { renderApp } from '../helpers/render';
import { server } from '../msw/server';

const email = () => screen.getByLabelText('Email');
const password = () => screen.getByLabelText('Password');
const submit = () => screen.getByRole('button', { name: /log in/i });

describe('Login page', () => {
  it('has a heading, labelled fields, a submit button and a link to sign up', () => {
    renderApp('/login');

    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(email()).toHaveAttribute('type', 'email');
    expect(email()).toHaveAttribute('autocomplete', 'email');
    expect(password()).toHaveAttribute('type', 'password');
    expect(password()).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByRole('link', { name: /create an account/i })).toHaveAttribute(
      'href',
      '/register',
    );
  });

  it('shows field errors for an empty form, focuses the first one, and sends nothing', async () => {
    let requests = 0;
    server.use(http.post(`${API}/api/auth/login`, () => (requests++, HttpResponse.json({}))));
    const { user } = renderApp('/login');

    await user.click(submit());

    expect(email()).toHaveAccessibleDescription('Email is required.');
    expect(password()).toHaveAccessibleDescription('Password is required.');
    expect(email()).toHaveAttribute('aria-invalid', 'true');
    expect(email()).toHaveFocus();
    expect(requests).toBe(0);
  });

  it('rejects a malformed email before sending', async () => {
    const { user } = renderApp('/login');

    await user.type(email(), 'not-an-email');
    await user.type(password(), 'whatever-1');
    await user.click(submit());

    expect(email()).toHaveAccessibleDescription('Enter a valid email address.');
  });

  it('shows the server’s message for a wrong password and stays on the page', async () => {
    server.use(
      http.post(`${API}/api/auth/login`, () =>
        HttpResponse.json(errorBody('INVALID_CREDENTIALS', 'Email or password is incorrect.'), {
          status: 401,
        }),
      ),
    );
    const { user } = renderApp('/login');

    await user.type(email(), USER.email);
    await user.type(password(), 'wrong-password');
    await user.click(submit());

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.');
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it('puts server field errors under the matching field', async () => {
    server.use(
      http.post(`${API}/api/auth/login`, () =>
        HttpResponse.json(
          errorBody('VALIDATION_ERROR', 'Request is invalid.', [
            { field: 'password', message: 'Password must be at most 72 bytes in UTF-8.' },
          ]),
          { status: 400 },
        ),
      ),
    );
    const { user } = renderApp('/login');

    await user.type(email(), USER.email);
    await user.type(password(), 'x');
    await user.click(submit());

    await waitFor(() =>
      expect(password()).toHaveAccessibleDescription('Password must be at most 72 bytes in UTF-8.'),
    );
  });

  it('shows the message when there have been too many attempts', async () => {
    server.use(
      http.post(`${API}/api/auth/login`, () =>
        HttpResponse.json(errorBody('RATE_LIMITED', 'Too many requests. Please try again later.'), {
          status: 429,
        }),
      ),
    );
    const { user } = renderApp('/login');

    await user.type(email(), USER.email);
    await user.type(password(), 'pw-123456');
    await user.click(submit());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests. Please try again later.',
    );
  });

  it('explains when the server cannot be reached', async () => {
    server.use(http.post(`${API}/api/auth/login`, () => HttpResponse.error()));
    const { user } = renderApp('/login');

    await user.type(email(), USER.email);
    await user.type(password(), 'pw-123456');
    await user.click(submit());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot reach the server. Check your connection and try again.',
    );
  });

  it('disables the button while logging in, so it cannot be sent twice', async () => {
    server.use(
      http.post(`${API}/api/auth/login`, async () => {
        await delay(50);
        return HttpResponse.json({ user: USER, token: 'token-user' });
      }),
    );
    const { user } = renderApp('/login');

    await user.type(email(), USER.email);
    await user.type(password(), 'pw-123456');
    await user.click(submit());

    expect(screen.getByRole('button', { name: 'Logging in…' })).toBeDisabled();
    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
  });

  it('logs in and goes to the events page', async () => {
    server.use(loginOk());
    const { user } = renderApp('/login');

    await user.type(email(), `  ${USER.email} `);
    await user.type(password(), 'pw-123456');
    await user.click(submit());

    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!).user).toEqual(USER);
  });
});
