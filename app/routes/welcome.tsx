import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/welcome')({
  component: WelcomePage
});

function WelcomePage() {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (pin !== confirmPin) {
      setError('PIN codes do not match');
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

  return (
    <div className="flex min-h-[70vh] flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <h2 className="mt-6 text-center text-3xl font-bold tracking-tight text-base-content">
          Welcome to GBF Account Manager
        </h2>
        <p className="mt-2 text-center text-sm text-base-content/70">
          Set up your security PIN code to initialize your account
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-base-200 px-4 py-8 shadow sm:rounded-lg sm:px-10 border border-base-300">
          {generatedToken ? (
            <div className="space-y-6 text-center">
              <div className="alert alert-success text-sm">
                <span>Account created successfully! Save your 20-digit security token:</span>
              </div>
              <div className="p-4 bg-base-300 rounded-lg font-mono text-lg select-all tracking-wider text-primary">
                {generatedToken}
              </div>
              <p className="text-xs text-base-content/70">
                You will need this token along with your PIN to sign in on other devices.
              </p>
              <a href="/" className="btn btn-primary w-full">
                Go to Dashboard
              </a>
            </div>
          ) : (
            <form className="space-y-6" onSubmit={handleRegister}>
              {error && (
                <div className="alert alert-error text-sm">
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
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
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
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    className="input input-bordered w-full font-mono text-sm"
                    placeholder="••••"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary w-full"
              >
                {loading ? 'Creating Account...' : 'Initialize Account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
