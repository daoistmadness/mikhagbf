import { useState } from 'react';
import { useForm } from '@tanstack/react-form';
import { createFileRoute } from '@tanstack/react-router';
import { Eye, EyeOff, Save, ShieldCheck, UserRound } from 'lucide-react';
import { apiFetch, resolveLoaderRequest, type ServerLoaderContext } from '../lib/api-fetch';
import { loadProfileData } from '../lib/server-loader-data';
import { FieldError, FormError, FormHint } from '../lib/components/form-fields';
import { PageHeader } from '../lib/components/page-header';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

type Status = { enabled: boolean; slug: string | null; url: string | null };
type Profile = { rank: number | null; default_mc_class: string | null; master_level: number | null; hard_mode_unlocked: boolean; notes: string | null };
const optionalInteger = (value: string, minimum: number, maximum?: number) => {
  if (!value.trim()) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum || (maximum !== undefined && parsed > maximum)) {
    return maximum === undefined ? `Enter a whole number of at least ${minimum}.` : `Enter a whole number from ${minimum} to ${maximum}.`;
  }
  return undefined;
};

export const Route = createFileRoute('/profile')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }): Promise<{ status: Status; profile: Profile }> => {
    const request = resolveLoaderRequest(serverContext);
    if (request) {
      try {
        const data = await loadProfileData();
        if (!data) throw new Error('Sign in to view account settings.');
        return data;
      } catch (error) {
        console.error('[profile] SSR data load failed', error);
        throw new Error('Failed to load account settings.');
      }
    }
    const [statusResponse, profileResponse] = await Promise.all([apiFetch('/api/settings/public-export/status', undefined, serverContext), apiFetch('/api/profile', undefined, serverContext)]);
    if (!statusResponse.ok || !profileResponse.ok) throw new Error(statusResponse.status === 401 || profileResponse.status === 401 ? 'Sign in to view account settings.' : 'Failed to load account settings.');
    return { status: await statusResponse.json() as Status, profile: await profileResponse.json() as Profile };
  },
  component: ProfilePage
});

function ProfilePage() {
  const initial = Route.useLoaderData();
  const [publicSlug, setPublicSlug] = useState(initial.status.slug ?? '');
  const [publicExport, setPublicExport] = useState(initial.status.enabled);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    defaultValues: {
      rank: initial.profile.rank?.toString() ?? '',
      defaultMcClass: initial.profile.default_mc_class ?? '',
      masterLevel: initial.profile.master_level?.toString() ?? '',
      hardModeUnlocked: initial.profile.hard_mode_unlocked,
      notes: initial.profile.notes ?? '',
      publicExport: initial.status.enabled
    },
    onSubmit: async ({ value }) => {
      setFormError(null);
      setStatusMsg(null);
      const endpoint = value.publicExport ? 'enable' : 'disable';
      try {
        const [shareResponse, profileResponse] = await Promise.all([
          fetch(`/api/settings/public-export/${endpoint}`, { method: 'POST' }),
          fetch('/api/profile', {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ rank: value.rank ? Number(value.rank) : null, default_mc_class: value.defaultMcClass || null, master_level: value.masterLevel ? Number(value.masterLevel) : null, hard_mode_unlocked: value.hardModeUnlocked, notes: value.notes || null })
          })
        ]);
        const result = await shareResponse.json() as Status;
        if (!shareResponse.ok || !profileResponse.ok) throw new Error('Profile settings update failed.');
        setPublicSlug(result.slug ?? '');
        setPublicExport(result.enabled);
        setStatusMsg('Profile settings updated successfully.');
      } catch (error) {
        setFormError(error instanceof Error ? error.message : 'Profile settings update failed.');
      }
    }
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader eyebrow="Account" title="Account Profile & Public Sharing" description="Keep progression context current and control whether prompt exports can be shared." actions={<span className={`badge badge-outline ${publicExport ? 'badge-success' : ''}`}>{publicExport ? <Eye aria-hidden="true" className="size-4" /> : <EyeOff aria-hidden="true" className="size-4" />}{publicExport ? 'Sharing enabled' : 'Private'}</span>} />

      {statusMsg && <div className="alert alert-success text-sm" role="status"><span>{statusMsg}</span></div>}

      <form onSubmit={(event) => { event.preventDefault(); event.stopPropagation(); void form.handleSubmit(); }} className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
        <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Progress context</p><h2 className="mt-2 text-xl font-semibold">Account progress</h2><p className="mt-1 text-sm text-base-content/60">Used as context for readiness and roster exports.</p></div><UserRound aria-hidden="true" className="size-5 text-primary" /></div><div className="mt-5 grid gap-4 sm:grid-cols-3">
          <form.Field name="rank" validators={{ onChange: ({ value }) => optionalInteger(value, 1) }}>{(field) => <label className="form-control"><span className="label-text text-xs">Rank</span><Input id="rank" type="number" min="1" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby="rank-error" /><FieldError id="rank-error" errors={field.state.meta.errors} /></label>}</form.Field>
          <form.Field name="defaultMcClass" validators={{ onChange: ({ value }) => value.length > 64 ? 'Keep the default MC class under 64 characters.' : undefined }}>{(field) => <label className="form-control"><span className="label-text text-xs">Default MC class</span><Input id="default-mc-class" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby="default-mc-class-error" /><FieldError id="default-mc-class-error" errors={field.state.meta.errors} /></label>}</form.Field>
          <form.Field name="masterLevel" validators={{ onChange: ({ value }) => optionalInteger(value, 0, 30) }}>{(field) => <label className="form-control"><span className="label-text text-xs">Master level</span><Input id="master-level" type="number" min="0" max="30" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby="master-level-error" /><FieldError id="master-level-error" errors={field.state.meta.errors} /></label>}</form.Field>
        </div>
        <form.Field name="hardModeUnlocked">{(field) => <label className="mt-5 flex cursor-pointer items-center justify-between rounded-xl border border-border p-3"><span><span className="block text-sm font-medium">Hard mode unlocked</span><span className="mt-1 block text-xs text-base-content/55">Include this progression milestone in account context.</span></span><Checkbox id="hard-mode" checked={field.state.value} onCheckedChange={(checked) => field.handleChange(checked === true)} /></label>}</form.Field>
        <form.Field name="notes" validators={{ onChange: ({ value }) => value.length > 500 ? 'Keep private notes at 500 characters or fewer.' : undefined }}>{(field) => <label className="form-control mt-5"><span className="label-text text-xs">Private account notes</span><Textarea id="account-notes" className="mt-1 min-h-28" maxLength={500} value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby="account-notes-hint account-notes-error" /><FormHint id="account-notes-hint">{field.state.value.length}/500</FormHint><FieldError id="account-notes-error" errors={field.state.meta.errors} /></label>}</form.Field></section>

        <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Privacy</p><h2 className="mt-2 text-xl font-semibold">Public sharing</h2></div><ShieldCheck aria-hidden="true" className="size-5 text-primary" /></div><div className="mt-5 space-y-5">
          <div><label htmlFor="publicSlug" className="mb-1 block text-sm font-medium text-base-content">Public Profile Slug</label><input id="publicSlug" type="text" readOnly value={publicSlug} placeholder="my-gbf-roster" className="input input-bordered w-full font-mono text-sm" /><p className="mt-1 text-xs text-base-content/60">Public link: <code className="font-mono">/share/{publicSlug || '[slug]'}</code></p></div>
          <form.Field name="publicExport">{(field) => <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-border p-3"><span><span className="block text-sm font-medium">Allow public prompt exports</span><span className="mt-1 block text-xs leading-5 text-base-content/55">Enables prompt exports from your shared profile link.</span></span><Checkbox id="publicExport" checked={field.state.value} onCheckedChange={(checked) => { const value = checked === true; setPublicExport(value); field.handleChange(value); }} /></label>}</form.Field>
        </div></section>

        <FormError id="profile-form-error">{formError}</FormError>
        <form.Subscribe selector={(state) => ({ canSubmit: state.canSubmit, isSubmitting: state.isSubmitting })}>{({ canSubmit, isSubmitting }) => <button type="submit" disabled={!canSubmit || isSubmitting} className="btn btn-primary lg:col-span-2 lg:justify-self-end"><Save aria-hidden="true" className="size-4" /> {isSubmitting ? 'Saving…' : 'Save Account Settings'}</button>}</form.Subscribe>
      </form>
    </div>
  );
}
