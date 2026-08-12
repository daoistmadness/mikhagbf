import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { apiFetch, resolveLoaderRequest, type ServerLoaderContext } from '../lib/api-fetch';
import { loadProfileData } from '../lib/server-loader-data';
import { PageHeader } from '../lib/components/page-header';
import { Eye, EyeOff, Save, ShieldCheck, UserRound } from 'lucide-react';

type Status = { enabled: boolean; slug: string | null; url: string | null };
type Profile = { rank: number | null; default_mc_class: string | null; master_level: number | null; hard_mode_unlocked: boolean; notes: string | null };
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
  const [rank, setRank] = useState(initial.profile.rank?.toString() ?? '');
  const [mcClass, setMcClass] = useState(initial.profile.default_mc_class ?? '');
  const [masterLevel, setMasterLevel] = useState(initial.profile.master_level?.toString() ?? '');
  const [hardMode, setHardMode] = useState(initial.profile.hard_mode_unlocked);
  const [notes, setNotes] = useState(initial.profile.notes ?? '');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const endpoint = publicExport ? 'enable' : 'disable';
    const [shareResponse, profileResponse] = await Promise.all([fetch(`/api/settings/public-export/${endpoint}`, { method: 'POST' }), fetch('/api/profile', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rank: rank ? Number(rank) : null, default_mc_class: mcClass || null, master_level: masterLevel ? Number(masterLevel) : null, hard_mode_unlocked: hardMode, notes: notes || null }) })]);
    const result = await shareResponse.json() as Status;
    if (!shareResponse.ok || !profileResponse.ok) { setStatusMsg('Profile settings update failed.'); return; }
    setPublicSlug(result.slug ?? ''); setPublicExport(result.enabled); setStatusMsg('Profile settings updated successfully.');
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader eyebrow="Account" title="Account Profile & Public Sharing" description="Keep progression context current and control whether prompt exports can be shared." actions={<span className={`badge badge-outline ${publicExport ? 'badge-success' : ''}`}>{publicExport ? <Eye aria-hidden="true" className="size-4" /> : <EyeOff aria-hidden="true" className="size-4" />}{publicExport ? 'Sharing enabled' : 'Private'}</span>} />

      {statusMsg && (
        <div className="alert alert-success text-sm">
          <span>{statusMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
        <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Progress context</p><h2 className="mt-2 text-xl font-semibold">Account progress</h2><p className="mt-1 text-sm text-base-content/60">Used as context for readiness and roster exports.</p></div><UserRound aria-hidden="true" className="size-5 text-primary" /></div><div className="mt-5 grid gap-4 sm:grid-cols-3"><label className="form-control"><span className="label-text text-xs">Rank</span><input id="rank" className="input input-bordered input-sm mt-1" type="number" min="1" value={rank} onChange={(e) => setRank(e.target.value)} /></label><label className="form-control"><span className="label-text text-xs">Default MC class</span><input id="default-mc-class" className="input input-bordered input-sm mt-1" value={mcClass} onChange={(e) => setMcClass(e.target.value)} /></label><label className="form-control"><span className="label-text text-xs">Master level</span><input id="master-level" className="input input-bordered input-sm mt-1" type="number" min="0" max="30" value={masterLevel} onChange={(e) => setMasterLevel(e.target.value)} /></label></div><label className="mt-5 flex cursor-pointer items-center justify-between rounded-xl border border-border p-3"><span><span className="block text-sm font-medium">Hard mode unlocked</span><span className="mt-1 block text-xs text-base-content/55">Include this progression milestone in account context.</span></span><input id="hard-mode" type="checkbox" className="checkbox checkbox-primary" checked={hardMode} onChange={(e) => setHardMode(e.target.checked)} /></label><label className="form-control mt-5"><span className="label-text text-xs">Private account notes</span><textarea id="account-notes" className="textarea textarea-bordered mt-1 min-h-28" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} /><span className="mt-1 text-right text-xs tabular-nums text-base-content/45">{notes.length}/500</span></label></section>
        <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Privacy</p><h2 className="mt-2 text-xl font-semibold">Public sharing</h2></div><ShieldCheck aria-hidden="true" className="size-5 text-primary" /></div><div className="mt-5 space-y-5">
        <div>
          <label htmlFor="publicSlug" className="block text-sm font-medium text-base-content mb-1">
            Public Profile Slug
          </label>
          <input
            id="publicSlug" type="text" readOnly
            value={publicSlug}
            onChange={(e) => setPublicSlug(e.target.value)}
            placeholder="my-gbf-roster"
            className="input input-bordered w-full font-mono text-sm"
          />
          <p className="mt-1 text-xs text-base-content/60">
            Public link: <code className="font-mono">/share/{publicSlug || '[slug]'}</code>
          </p>
        </div>

        <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-border p-3">
          <span><span className="block text-sm font-medium">Allow public prompt exports</span><span className="mt-1 block text-xs leading-5 text-base-content/55">Enables prompt exports from your shared profile link.</span></span>
          <input
            type="checkbox"
            id="publicExport"
            checked={publicExport}
            onChange={(e) => setPublicExport(e.target.checked)}
            className="checkbox checkbox-primary"
          />
        </label>

        </div></section><button type="submit" className="btn btn-primary lg:col-span-2 lg:justify-self-end"><Save aria-hidden="true" className="size-4" /> Save Account Settings</button></form>
    </div>
  );
}
