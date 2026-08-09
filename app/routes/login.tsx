import React, { useEffect, useState } from 'react';
import { createFileRoute, Link, useLocation } from '@tanstack/react-router';
import { postAuthPath, welcomeHref } from '../lib/route-security';

export const Route = createFileRoute('/login')({
  component: LoginPage
});

function LoginPage() {
  const location = useLocation();
  const [token, setToken] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!/^\d{20}$/.test(token)) {
      setError('Enter a 20-digit security token.');
      return;
    }
    if (!/^\d{4,8}$/.test(pin)) {
      setError('Enter a PIN between 4 and 8 digits.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, pin })
      });
      await res.json();
      if (!res.ok) {
        setError(res.status === 401
          ? 'Recovery Token or PIN is incorrect.'
          : res.status === 429
            ? 'Too many failed login attempts. Try again in 15 minutes.'
            : 'Unable to sign in right now. Please try again.');
      } else {
        window.location.href = postAuthPath(new URLSearchParams(location.search).get('next'));
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-base-100 px-4 py-12 text-base-content sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <p className="text-center text-sm font-semibold tracking-wide text-primary">Mikhagbf · Private workspace</p>
        <h1 className="mt-6 text-center text-3xl font-bold tracking-tight text-base-content">Welcome back</h1>
        <p className="mt-2 text-center text-base-content/70">Sign in with the Recovery Token and PIN saved for this workspace.</p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="app-surface-elevated px-4 py-8 sm:rounded-2xl sm:px-10">
          {error && (
            <div id="login-error" className="alert alert-error mb-6 text-sm" role="alert">
              <span>{error}</span>
            </div>
          )}

          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="token" className="block text-sm font-medium text-base-content">
                Recovery Token (20 digits)
              </label>
              <div className="mt-1">
                <input
                  id="token"
                  name="token"
                  type="text"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{20}"
                  minLength={20}
                  maxLength={20}
                  autoComplete="off"
                  aria-describedby="token-help login-error"
                  aria-invalid={Boolean(error && !/^\d{20}$/.test(token))}
                  value={token}
                  onChange={(e) => setToken(e.target.value.replace(/\D/g, '').slice(0, 20))}
                  className="input input-bordered w-full font-mono text-sm"
                  placeholder="00000000000000000000"
                />
              </div>
            </div>

            <div>
              <label htmlFor="pin" className="block text-sm font-medium text-base-content">
                PIN (4-8 digits)
              </label>
              <div className="mt-1">
                <input
                  id="pin"
                  name="pin"
                  type="password"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{4,8}"
                  minLength={4}
                  maxLength={8}
                  autoComplete="current-password"
                  aria-describedby="pin-help login-error"
                  aria-invalid={Boolean(error && !/^\d{4,8}$/.test(pin))}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  className="input input-bordered w-full font-mono text-sm"
                  placeholder="••••"
                />
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={loading || !hydrated}
                className="btn btn-primary w-full"
              >
                {loading ? 'Signing in…' : 'Log in'}
              </button>
            </div>
          </form>

          <p id="token-help" className="mt-2 text-xs text-base-content/60">Use the 20-digit recovery token created for this account.</p>
          <p id="pin-help" className="mt-1 text-xs text-base-content/60">PIN must contain 4–8 digits.</p>

          <div className="mt-6 text-center text-xs text-base-content/60">
            New here?{' '}
            <Link to={welcomeHref(new URLSearchParams(location.search).get('next'))} className="link link-primary font-medium">
              Create an account
            </Link>
          </div>
          <p className="mt-5 text-center text-xs leading-5 text-base-content/55">Your Recovery Token is shown once during account creation. Store it safely; it cannot be recovered for you.</p>
        </div>
      </div>
    </div>
  );
}
