import React, { useEffect, useState } from 'react';
import { createFileRoute, Link, useLocation } from '@tanstack/react-router';
import { AlertTriangle, Check, Copy, LockKeyhole } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { loginHref, postAuthPath } from '../lib/route-security';
import { buildSeoHead } from '../lib/seo';

const PENDING_SETUP_TOKEN_TTL_MS = 30 * 60 * 1000;

export const Route = createFileRoute('/welcome')({
  head: () => buildSeoHead({
    title: 'Create a Private Workspace | Mikhagbf',
    description: 'Create a private Mikhagbf planning workspace without an email address or game-account connection.',
    pathname: '/welcome',
    indexable: false
  }),
  component: WelcomePage
});

function WelcomePage() {
  const location = useLocation();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [registrationToken, setRegistrationToken] = useState<string | null>(null);
  const [registrationTokenIssuedAt, setRegistrationTokenIssuedAt] = useState<number | null>(null);
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem('pending_registration') ?? 'null') as { token?: unknown; issuedAt?: unknown } | null;
      if (typeof saved?.token === 'string' && /^\d{20}$/.test(saved.token) && typeof saved.issuedAt === 'number' && saved.issuedAt <= Date.now() && Date.now() - saved.issuedAt < PENDING_SETUP_TOKEN_TTL_MS) {
        setRegistrationToken(saved.token);
        setRegistrationTokenIssuedAt(saved.issuedAt);
      } else {
        window.sessionStorage.removeItem('pending_registration');
      }
    } catch {
      // Session storage is optional; the in-memory retry remains available in this tab.
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (registrationTokenIssuedAt === null) return;
    const remaining = PENDING_SETUP_TOKEN_TTL_MS - (Date.now() - registrationTokenIssuedAt);
    const expire = () => {
      setRegistrationToken(null);
      setRegistrationTokenIssuedAt(null);
      try {
        window.sessionStorage.removeItem('pending_registration');
      } catch {
        // Session storage is optional.
      }
    };
    if (remaining <= 0) {
      expire();
      return;
    }
    const timeout = window.setTimeout(expire, remaining);
    return () => window.clearTimeout(timeout);
  }, [registrationTokenIssuedAt]);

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
      let token = registrationToken;
      if (token && (registrationTokenIssuedAt === null || Date.now() - registrationTokenIssuedAt >= PENDING_SETUP_TOKEN_TTL_MS)) {
        token = null;
        setRegistrationToken(null);
        setRegistrationTokenIssuedAt(null);
        try {
          window.sessionStorage.removeItem('pending_registration');
        } catch {
          // Session storage is optional.
        }
      }

      if (!token) {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        const data = await res.json().catch(() => null) as { token?: unknown; error?: unknown } | null;
        const responseError = typeof data?.error === 'string' ? data.error : 'Registration failed. Please try again.';
        if (!res.ok || typeof data?.token !== 'string' || !/^\d{20}$/.test(data.token)) {
          setError(responseError);
          return;
        }
        token = data.token;
        setRegistrationToken(token);
        const issuedAt = Date.now();
        setRegistrationTokenIssuedAt(issuedAt);
        try {
          window.sessionStorage.setItem('pending_registration', JSON.stringify({ token, issuedAt }));
        } catch {
          // Session storage is optional; the in-memory retry remains available in this tab.
        }
      }

      const pinResponse = await fetch('/api/auth/set-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin, token })
      });
      const pinData = await pinResponse.json().catch(() => null) as { error?: unknown } | null;
      if (!pinResponse.ok) {
        setError(typeof pinData?.error === 'string' ? pinData.error : 'Failed to set PIN. Please try again.');
        return;
      }

      try {
        window.sessionStorage.removeItem('pending_registration');
      } catch {
        // Session storage is optional.
      }
      setRegistrationTokenIssuedAt(null);
      setGeneratedToken(token);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const copyToken = async () => {
    if (!generatedToken) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(generatedToken);
      setCopied(true);
    } catch {
      setCopied(false);
      setCopyError('Clipboard access is unavailable. Copy the token manually before continuing.');
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-background px-4 py-10 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl">
        <header className="mx-auto max-w-xl text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary"><LockKeyhole aria-hidden="true" className="size-5" /></div>
          <p className="mt-4 font-mono text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-primary">Mikhagbf · Private workspace</p>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight">Create your workspace</h1>
          <p className="mt-2 text-muted-foreground">No email or game-account connection required.</p>
        </header>

        <div className="app-surface-elevated mx-auto mt-8 grid max-w-4xl overflow-hidden md:grid-cols-[0.8fr_1.2fr]">
          <aside className="hidden border-b border-border bg-muted/35 p-8 md:block md:border-b-0 md:border-r">
            <p className="app-eyebrow">Private by default</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">Start with a workspace you control.</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">No email or game-account connection is required. Your token and PIN are the entry point for this account.</p>
            <ol className="mt-8 space-y-4 text-sm">
              <li className="flex gap-3 border-t border-border pt-3"><span className="font-mono text-primary">01</span><span><strong className="font-medium">Choose a PIN.</strong><span className="mt-1 block text-muted-foreground">Use 4–8 digits you can keep private.</span></span></li>
              <li className="flex gap-3 border-t border-border pt-3"><span className="font-mono text-primary">02</span><span><strong className="font-medium">Save the token.</strong><span className="mt-1 block text-muted-foreground">It is displayed once after account creation.</span></span></li>
            </ol>
          </aside>

          <section className="p-5 sm:p-8">
          {generatedToken ? (
            <div className="space-y-6 text-center">
              <Alert className="text-left" role="status" aria-live="polite"><Check className="size-4 text-success" /><AlertDescription><strong className="text-foreground">Account created.</strong><span className="mt-1 block">Save this Recovery Token before continuing. It is shown once and cannot be recovered.</span></AlertDescription></Alert>
              <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 font-mono text-lg tracking-wider text-primary" aria-label="Recovery Token">
                {generatedToken}
              </div>
              <Button type="button" variant="outline" className="w-full" onClick={copyToken}>{copied ? <Check /> : <Copy />}{copied ? 'Copied Recovery Token' : 'Copy Recovery Token'}</Button>
              {copyError && <p role="alert" className="text-sm text-destructive">{copyError}</p>}
              <p className="text-sm leading-6 text-muted-foreground">You will need this token together with your PIN on every device.</p>
              <label className="flex items-start gap-3 text-left text-sm"><Checkbox className="mt-0.5" checked={acknowledged} onCheckedChange={(checked) => setAcknowledged(checked === true)} /><span>I saved my Recovery Token somewhere safe.</span></label>
              <Button type="button" className="w-full" disabled={!acknowledged} onClick={() => { window.location.href = postAuthPath(new URLSearchParams(location.searchStr).get('next')); }}>Enter workspace</Button>
            </div>
          ) : (
            <form className="space-y-6" onSubmit={handleRegister} aria-busy={loading}>
              {error && (
                <Alert variant="destructive" role="alert" aria-live="polite"><AlertTriangle className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>
              )}

              <div>
                <Label htmlFor="pin">Create PIN Code (4-8 digits)</Label>
                <div className="mt-1">
                  <Input
                    id="pin"
                    type="password"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{4,8}"
                    minLength={4}
                    maxLength={8}
                    autoComplete="new-password"
                    aria-describedby="pin-help"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    className="w-full font-mono text-sm"
                    placeholder="••••"
                  />
                </div>
                <p id="pin-help" className="mt-1 text-xs text-muted-foreground">Use 4–8 digits you can keep private.</p>
              </div>

              <div>
                <Label htmlFor="confirmPin">Confirm PIN Code</Label>
                <div className="mt-1">
                  <Input
                    id="confirmPin"
                    type="password"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{4,8}"
                    minLength={4}
                    maxLength={8}
                    autoComplete="new-password"
                    aria-describedby="confirm-pin-help"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    className="w-full font-mono text-sm"
                    placeholder="••••"
                  />
                </div>
                <p id="confirm-pin-help" className="mt-1 text-xs text-muted-foreground">Re-enter the same PIN to confirm it.</p>
              </div>

              <Button
                type="submit"
                disabled={loading || !hydrated}
                aria-busy={loading}
                className="w-full"
              >
                {loading ? (registrationToken ? 'Setting PIN…' : 'Creating Account…') : (registrationToken ? 'Retry PIN setup' : 'Initialize Account')}
              </Button>
            </form>
          )}
          {!generatedToken && <p className="mt-6 text-center text-sm text-muted-foreground">Already have a workspace? <Link to={loginHref(new URLSearchParams(location.searchStr).get('next'))} className="font-medium text-primary underline-offset-4 hover:underline">Log in</Link></p>}
          </section>
        </div>
      </div>
    </div>
  );
}
