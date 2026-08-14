import React, { useEffect, useState } from 'react';
import { createFileRoute, Link, useLocation } from '@tanstack/react-router';
import { KeyRound, LockKeyhole } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { postAuthPath, welcomeHref } from '../lib/route-security';
import { buildSeoHead } from '../lib/seo';

export const Route = createFileRoute('/login')({
  head: () => buildSeoHead({
    title: 'Log in | Mikhagbf Private Workspace',
    description: 'Access your private Mikhagbf roster, grid, team, and progression workspace with your Recovery Token and PIN.',
    pathname: '/login',
    indexable: false
  }),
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
        window.location.href = postAuthPath(new URLSearchParams(location.searchStr).get('next'));
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-background px-4 py-10 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl">
        <header className="mx-auto max-w-xl text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary"><LockKeyhole aria-hidden="true" className="size-5" /></div>
          <p className="mt-4 font-mono text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-primary">Mikhagbf · Private workspace</p>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight">Welcome back</h1>
          <p className="mt-2 text-muted-foreground">Sign in with the Recovery Token and PIN saved for this workspace.</p>
        </header>

        <div className="app-surface-elevated mx-auto mt-8 grid max-w-4xl overflow-hidden md:grid-cols-[0.8fr_1.2fr]">
          <aside className="hidden border-b border-border bg-muted/35 p-8 md:block md:border-b-0 md:border-r">
            <p className="app-eyebrow">Private entry</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">Keep the account context intact.</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">Your roster, grids, teams, and notes stay behind the credentials created for this workspace.</p>
            <dl className="mt-8 space-y-4 text-sm">
              <div className="border-t border-border pt-3"><dt className="font-medium">Recovery Token</dt><dd className="mt-1 text-muted-foreground">20 digits, shown once at creation.</dd></div>
              <div className="border-t border-border pt-3"><dt className="font-medium">PIN</dt><dd className="mt-1 text-muted-foreground">The 4–8 digit code you set privately.</dd></div>
            </dl>
          </aside>

          <section className="p-5 sm:p-8">
          {error && (
            <Alert id="login-error" variant="destructive" className="mb-6"><KeyRound className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>
          )}

          <form className="space-y-6" onSubmit={handleSubmit} aria-busy={loading}>
            <div>
              <Label htmlFor="token">Recovery Token (20 digits)</Label>
              <div className="mt-1">
                <Input
                  id="token"
                  name="token"
                  type="text"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{20}"
                  minLength={20}
                  maxLength={20}
                  autoComplete="off"
                  aria-describedby={`token-help${error ? ' login-error' : ''}`}
                  aria-invalid={Boolean(error && !/^\d{20}$/.test(token))}
                  value={token}
                  onChange={(e) => setToken(e.target.value.replace(/\D/g, '').slice(0, 20))}
                  className="w-full font-mono text-sm"
                  placeholder="00000000000000000000"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="pin">PIN (4-8 digits)</Label>
              <div className="mt-1">
                <Input
                  id="pin"
                  name="pin"
                  type="password"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{4,8}"
                  minLength={4}
                  maxLength={8}
                  autoComplete="current-password"
                  aria-describedby={`pin-help${error ? ' login-error' : ''}`}
                  aria-invalid={Boolean(error && !/^\d{4,8}$/.test(pin))}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  className="w-full font-mono text-sm"
                  placeholder="••••"
                />
              </div>
            </div>

            <div>
              <Button
                type="submit"
                disabled={loading || !hydrated}
                aria-busy={loading}
                className="w-full"
              >
                {loading ? 'Signing in…' : 'Log in'}
              </Button>
            </div>
          </form>

          <p id="token-help" className="mt-2 text-xs text-muted-foreground">Use the 20-digit recovery token created for this account.</p>
          <p id="pin-help" className="mt-1 text-xs text-muted-foreground">PIN must contain 4–8 digits.</p>

          <div className="mt-6 text-center text-xs text-muted-foreground">
            New here?{' '}
            <Link to={welcomeHref(new URLSearchParams(location.searchStr).get('next'))} className="font-medium text-primary underline-offset-4 hover:underline">
              Create an account
            </Link>
          </div>
          <p className="mt-5 text-center text-xs leading-5 text-muted-foreground">Your Recovery Token is shown once during account creation. Store it safely; it cannot be recovered for you.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
