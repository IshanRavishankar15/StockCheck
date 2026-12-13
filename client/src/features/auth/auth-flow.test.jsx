import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, queryClient } from '../../app.jsx';

const currentUserPath = '/api/v1/auth/me';
const loginPath = '/api/v1/auth/login';
const registerPath = '/api/v1/auth/register';
const logoutPath = '/api/v1/auth/logout';
const credentials = { email: 'owner@example.test', password: 'secure-password-1' };
const signedInUser = { id: 'user-1', name: 'Morgan Lee', email: credentials.email };

function response(status, payload) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => payload,
  };
}

function unauthorized() {
  return response(401, { error: { code: 'UNAUTHENTICATED', message: 'Authentication is required.' } });
}

function renderApp(path = '/login') {
  window.history.replaceState({}, '', path);
  return render(<App />);
}

beforeEach(() => {
  queryClient.clear();
  document.cookie = 'stockcheck_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

describe('authentication interface', () => {
  it('redirects a signed-out user from a protected page to sign in', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(unauthorized()));
    renderApp('/dashboard');

    expect(await screen.findByRole('heading', { name: 'Sign in to StockCheck' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
  });

  it('validates login fields before sending a request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(unauthorized());
    vi.stubGlobal('fetch', fetchMock);
    renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in to StockCheck' });

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'bad-email' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('signs in, returns to the requested route, and sends cookie credentials', async () => {
    const fetchMock = vi.fn(async (path) => {
      if (path === currentUserPath) return unauthorized();
      if (path === loginPath) return response(200, { data: { user: signedInUser } });
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    renderApp('/products');
    await screen.findByRole('heading', { name: 'Sign in to StockCheck' });

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: credentials.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: credentials.password } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Your product catalog will appear here.')).toBeInTheDocument();
    const loginCall = fetchMock.mock.calls.find(([path]) => path === loginPath);
    expect(loginCall[1]).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(JSON.parse(loginCall[1].body)).toEqual(credentials);
  });

  it('shows server authentication errors and keeps the user on the login page', async () => {
    const fetchMock = vi.fn(async (path) => {
      if (path === currentUserPath) return unauthorized();
      return response(401, { error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in to StockCheck' });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: credentials.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: credentials.password } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.');
    expect(screen.getByRole('heading', { name: 'Sign in to StockCheck' })).toBeInTheDocument();
  });

  it('registers an account and includes the CSRF token on logout', async () => {
    const fetchMock = vi.fn(async (path) => {
      if (path === currentUserPath) return unauthorized();
      if (path === registerPath) return response(201, { data: { user: signedInUser } });
      if (path === logoutPath) return response(204, null);
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    document.cookie = 'stockcheck_csrf=csrf-value; path=/';
    renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Morgan Lee' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: credentials.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: credentials.password } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Good to see you, Morgan.' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Sign in to StockCheck' })).toBeInTheDocument();

    const logoutCall = fetchMock.mock.calls.find(([path]) => path === logoutPath);
    expect(logoutCall[1].headers.get('X-CSRF-Token')).toBe('csrf-value');
  });
});
