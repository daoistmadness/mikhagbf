import React, { useState } from 'react';
import { createRoute } from '@tanstack/react-router';
import { Route as rootRoute } from './__root';

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login-test',
  component: LoginTestPage
});

function LoginTestPage() {
  const [username, setUsername] = useState('demo-user');
  const [password, setPassword] = useState('spike123');
  const [status, setStatus] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('Authenticating...');

    try {
      const res = await fetch('/api/login-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const data = await res.json() as { ok: boolean; message?: string };
      if (res.ok && data.ok) {
        setStatus('Login successful! Redirecting to /protected-test...');
        setTimeout(() => {
          window.location.href = '/protected-test';
        }, 500);
      } else {
        setStatus(`Login failed: ${data.message || 'Invalid credentials'}`);
      }
    } catch (err: any) {
      setStatus(`Network error: ${err.message}`);
    }
  };

  const handleLogout = async () => {
    setStatus('Logging out...');
    try {
      await fetch('/api/logout-test', { method: 'POST' });
      setStatus('Logged out successfully.');
    } catch (err: any) {
      setStatus(`Logout error: ${err.message}`);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-6" id="spike-login-root">
      <div className="card bg-base-100 border border-base-300 shadow-md">
        <div className="card-body">
          <h1 className="card-title text-xl font-bold">Authentication Proof (/login-test)</h1>
          <p className="text-xs text-base-content/70">
            Tests disposable session cookie generation with HttpOnly, SameSite=Strict, Path=/, and D1 session table persistence.
          </p>

          <form onSubmit={handleLogin} className="space-y-4 mt-2">
            <div className="form-control">
              <label className="label"><span className="label-text text-xs">Username</span></label>
              <input
                type="text"
                className="input input-bordered input-sm"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div className="form-control">
              <label className="label"><span className="label-text text-xs">Password</span></label>
              <input
                type="password"
                className="input input-bordered input-sm"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="btn btn-primary btn-sm flex-1">
                Login
              </button>
              <button type="button" onClick={handleLogout} className="btn btn-outline btn-error btn-sm">
                Logout
              </button>
            </div>
          </form>

          {status && (
            <div className="alert alert-neutral text-xs mt-3 p-3 font-mono">
              <span>{status}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
