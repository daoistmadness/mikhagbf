import React, { useEffect, useState } from 'react';
import { createFileRoute, Link, useLocation } from '@tanstack/react-router';
import { AlertTriangle, Check, Copy, LockKeyhole } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
    <div className="flex min-h-screen flex-col justify-center bg-background px-4 py-12 text-foreground sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary"><LockKeyhole className="size-5" /></div>
        <p className="mt-4 text-center font-mono text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-primary">Mikhagbf · Private workspace</p>
        <h1 className="mt-5 text-center text-3xl font-semibold tracking-tight">Create your workspace</h1>
        <p className="mt-2 text-center text-muted-foreground">No email or game-account connection required.</p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="app-surface-elevated px-4 py-8 sm:px-10">
          {generatedToken ? (
            <div className="space-y-6 text-center">
              <Alert className="text-left" role="status" aria-live="polite"><Check className="size-4 text-success" /><AlertDescription><strong className="text-foreground">Account created.</strong><span className="mt-1 block">Save this Recovery Token before continuing. It is shown once and cannot be recovered.</span></AlertDescription></Alert>
              <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 font-mono text-lg tracking-wider text-primary" aria-label="Recovery Token">
                {generatedToken}
              </div>
              <Button type="button" variant="outline" className="w-full" onClick={copyToken}>{copied ? <Check /> : <Copy />}{copied ? 'Copied Recovery Token' : 'Copy Recovery Token'}</Button>
              <p className="text-sm leading-6 text-muted-foreground">You will need this token together with your PIN on every device.</p>
              <label className="flex items-start gap-3 text-left text-sm"><Checkbox className="mt-0.5" checked={acknowledged} onCheckedChange={(checked) => setAcknowledged(checked === true)} /><span>I saved my Recovery Token somewhere safe.</span></label>
              <Button type="button" className="w-full" disabled={!acknowledged} onClick={() => { window.location.href = postAuthPath(new URLSearchParams(location.search).get('next')); }}>Enter workspace</Button>
            </div>
          ) : (
            <form className="space-y-6" onSubmit={handleRegister}>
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
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    className="w-full font-mono text-sm"
                    placeholder="••••"
                  />
                </div>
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
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    className="w-full font-mono text-sm"
                    placeholder="••••"
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading || !hydrated}
                className="w-full"
              >
                {loading ? 'Creating Account...' : 'Initialize Account'}
              </Button>
            </form>
          )}
          {!generatedToken && <p className="mt-6 text-center text-sm text-muted-foreground">Already have a workspace? <Link to={loginHref(new URLSearchParams(location.search).get('next'))} className="font-medium text-primary underline-offset-4 hover:underline">Log in</Link></p>}
        </div>
      </div>
    </div>
  );
}
