import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/login')({
  component: LoginPage
});

function LoginPage() {
  const [token, setToken] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
      const data = await res.json() as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Authentication failed');
      } else {
        window.location.href = '/';
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[70vh] flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <h2 className="mt-6 text-center text-3xl font-bold tracking-tight text-base-content">
          Sign In
        </h2>
        <p className="mt-2 text-center text-sm text-base-content/70">
          Enter your 20-digit security token and PIN code
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-base-200 px-4 py-8 shadow sm:rounded-lg sm:px-10 border border-base-300">
          {error && (
            <div id="login-error" className="alert alert-error mb-6 text-sm" role="alert">
              <span>{error}</span>
            </div>
          )}

          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="token" className="block text-sm font-medium text-base-content">
                Security Token (20 digits)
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
                PIN Code (4-8 digits)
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
                disabled={loading}
                className="btn btn-primary w-full"
              >
                {loading ? 'Authenticating...' : 'Sign In'}
              </button>
            </div>
          </form>

          <p id="token-help" className="mt-2 text-xs text-base-content/60">Use the 20-digit recovery token created for this account.</p>
          <p id="pin-help" className="mt-1 text-xs text-base-content/60">PIN must contain 4–8 digits.</p>

          <div className="mt-6 text-center text-xs text-base-content/60">
            Don't have an account yet?{' '}
            <a href="/welcome" className="link link-primary font-medium">
              Create New Account
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
