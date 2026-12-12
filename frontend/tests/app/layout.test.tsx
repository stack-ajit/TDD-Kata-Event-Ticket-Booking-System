import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN, SESSION_KEY, USER, saveSession } from '../helpers/fixtures';
import { renderApp } from '../helpers/render';

const nav = () => screen.getByRole('navigation', { name: 'Main' });

describe('app layout', () => {
  it('shows a header with the app name, main navigation and the user’s name', async () => {
    saveSession({ token: 'token-user', user: USER });
    renderApp('/events');

    const header = await screen.findByRole('banner');
    expect(within(header).getByRole('link', { name: 'Event Ticket Booking' })).toHaveAttribute(
      'href',
      '/events',
    );
    expect(within(nav()).getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/events');
    expect(within(nav()).getByRole('link', { name: 'My bookings' })).toHaveAttribute(
      'href',
      '/bookings',
    );
    expect(within(header).getByText(USER.name)).toBeInTheDocument();
  });

  it('marks the current page in the navigation', async () => {
    saveSession({ token: 'token-user', user: USER });
    renderApp('/bookings');

    expect(await within(nav()).findByRole('link', { name: 'My bookings' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav()).getByRole('link', { name: 'Events' })).not.toHaveAttribute('aria-current');
  });

  it('hides the Admin link from normal users', async () => {
    saveSession({ token: 'token-user', user: USER });
    renderApp('/events');

    await screen.findByRole('banner');
    expect(within(nav()).queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('shows the Admin link and an admin badge to admins', async () => {
    saveSession({ token: 'token-admin', user: ADMIN });
    renderApp('/events');

    expect(await within(nav()).findByRole('link', { name: 'Admin' })).toHaveAttribute(
      'href',
      '/admin',
    );
    expect(
      within(screen.getByRole('banner')).getByText('Admin', { selector: 'span' }),
    ).toBeVisible();
  });

  it('has a skip link to the main content', async () => {
    saveSession({ token: 'token-user', user: USER });
    renderApp('/events');

    const skip = await screen.findByRole('link', { name: 'Skip to main content' });
    expect(skip).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });

  it('logs out: back to the login page, session gone, no expiry notice', async () => {
    saveSession({ token: 'token-user', user: USER });
    const { user } = renderApp('/bookings');

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  });

  it('shows no app header on the login and sign-up pages', async () => {
    renderApp('/login');

    await screen.findByRole('heading', { name: 'Log in' });
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });
});
