import React, { useEffect, useState } from 'react';
import { createFileRoute, Link, useLocation } from '@tanstack/react-router';
import { loginHref, postAuthPath } from '../lib/route-security';

export const Route = createFileRoute('/welcome')({
  component: WelcomePage
});

function WelcomePage() {
  const location = useLocation();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (pin !== confirmPin) {
      setError('PIN codes do not match.');
      return;
    }
    if (!/^\d{4,8}$/.test(pin)) {
      setError('PIN must contain 4 to 8 digits.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await res.json() as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setError(data.error || 'Registration failed');
      } else {
        const pinResponse = await fetch('/api/auth/set-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin })
        });
        const pinData = await pinResponse.json() as { error?: string };
        if (!pinResponse.ok) {
          setError(pinData.error || 'Failed to set PIN');
        } else {
          setGeneratedToken(data.token);
        }
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const copyToken = async () => {
    if (!generatedToken) return;
    try {
      await navigator.clipboard.writeText(generatedToken);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-base-100 px-4 py-12 text-base-content sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <p className="text-center text-sm font-semibold tracking-wide text-primary">Mikhagbf · Private workspace</p>
        <h1 className="mt-6 text-center text-3xl font-bold tracking-tight text-base-content">Create your workspace</h1>
        <p className="mt-2 text-center text-base-content/70">No email or game-account connection required.</p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="app-surface-elevated px-4 py-8 sm:rounded-2xl sm:px-10">
          {generatedToken ? (
            <div className="space-y-6 text-center">
              <div className="alert alert-success text-left text-sm" role="status" aria-live="polite">
                <div><strong>Account created.</strong><span className="mt-1 block">Save this Recovery Token before continuing. It is shown once and cannot be recovered.</span></div>
              </div>
              <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 font-mono text-lg tracking-wider text-primary" aria-label="Recovery Token">
                {generatedToken}
              </div>
              <button type="button" className="btn btn-outline w-full" onClick={copyToken}>{copied ? 'Copied Recovery Token' : 'Copy Recovery Token'}</button>
              <p className="text-sm leading-6 text-base-content/70">You will need this token together with your PIN on every device.</p>
              <label className="flex items-start gap-3 text-left text-sm"><input type="checkbox" className="checkbox checkbox-primary mt-0.5" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} /><span>I saved my Recovery Token somewhere safe.</span></label>
              <button type="button" className="btn btn-primary w-full" disabled={!acknowledged} onClick={() => { window.location.href = postAuthPath(new URLSearchParams(location.search).get('next')); }}>Enter workspace</button>
            </div>
          ) : (
            <form className="space-y-6" onSubmit={handleRegister}>
              {error && (
                <div className="alert alert-error text-sm" role="alert" aria-live="polite">
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label htmlFor="pin" className="block text-sm font-medium text-base-content">
                  Create PIN Code (4-8 digits)
                </label>
                <div className="mt-1">
                  <input
                    id="pin"
                    type="password"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{4,8}"
                    minLength={4}
                    maxLength={8}
                    autoComplete="new-password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    className="input input-bordered w-full font-mono text-sm"
                    placeholder="••••"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="confirmPin" className="block text-sm font-medium text-base-content">
                  Confirm PIN Code
                </label>
                <div className="mt-1">
                  <input
                    id="confirmPin"
                    type="password"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{4,8}"
                    minLength={4}
                    maxLength={8}
                    autoComplete="new-password"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    className="input input-bordered w-full font-mono text-sm"
                    placeholder="••••"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !hydrated}
                className="btn btn-primary w-full"
              >
                {loading ? 'Creating Account...' : 'Initialize Account'}
              </button>
            </form>
          )}
          {!generatedToken && <p className="mt-6 text-center text-sm text-base-content/60">Already have a workspace? <Link to={loginHref(new URLSearchParams(location.search).get('next'))} className="link link-primary font-medium">Log in</Link></p>}
        </div>
      </div>
    </div>
  );
}
