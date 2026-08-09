import React, { useState, useEffect } from 'react';
import { createRoute } from '@tanstack/react-router';
import { Route as rootRoute } from './__root';

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/protected-test',
  component: ProtectedTestPage
});

function ProtectedTestPage() {
  const [userInfo, setUserInfo] = useState<{ id: string; name: string; role: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/user-me')
      .then(async (res) => {
        if (!res.ok) {
          if (res.status === 401) {
            setError('Unauthorized (401) — Redirecting to login...');
            setTimeout(() => {
              window.location.href = '/login-test';
            }, 1000);
            return;
          }
          throw new Error(`HTTP ${res.status}`);
        }
        const data = await res.json() as { user: { id: string; name: string; role: string } };
        setUserInfo(data.user);
      })
      .catch((err) => {
        setError(err.message);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  return (
    <div className="max-w-xl mx-auto space-y-6" id="spike-protected-root">
      <div className="card bg-base-100 border border-base-300 shadow-md">
        <div className="card-body">
          <h1 className="card-title text-xl font-bold flex items-center gap-2">
            <span className="badge badge-success badge-sm">Protected</span>
            Request Context Proof (/protected-test)
          </h1>

          <p className="text-xs text-base-content/70">
            Proves that server middleware extracts the session cookie, queries D1, attaches trusted user context (equivalent to <code className="font-mono text-primary">event.locals.user</code>), and blocks unauthorized access.
          </p>

          {loading ? (
            <div className="alert alert-info text-xs p-3">Verifying session context...</div>
          ) : error ? (
            <div className="alert alert-error text-xs p-3 font-mono" id="protected-error-alert">{error}</div>
          ) : (
            <div className="space-y-3 mt-2" id="protected-success-card">
              <div className="alert alert-success bg-success/10 text-success-content border border-success/30 text-xs">
                <span>Authenticated Session Verified via D1 &amp; HttpOnly Cookie</span>
              </div>

              <div className="bg-base-200 p-4 rounded-box space-y-2 text-xs font-mono">
                <div><strong>User ID:</strong> {userInfo?.id}</div>
                <div><strong>Username:</strong> {userInfo?.name}</div>
                <div><strong>Role:</strong> {userInfo?.role}</div>
                <div><strong>Security Status:</strong> Trusted Server-Only Context Attached</div>
              </div>

              <div className="flex gap-2">
                <a href="/" className="btn btn-sm btn-outline">Back to Home</a>
                <a href="/login-test" className="btn btn-sm btn-ghost">Auth Controls</a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
