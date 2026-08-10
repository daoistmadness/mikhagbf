import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { apiFetch, resolveLoaderRequest, type ServerLoaderContext } from '../lib/api-fetch';
import { loadProfileData } from '../lib/server-loader-data';
import { PageHeader } from '../lib/components/page-header';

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
    <div className="max-w-2xl mx-auto space-y-8">
      <PageHeader eyebrow="Account" title="Account Profile & Public Sharing" description="Manage your public roster URL and export privacy controls." actions={<span className={`badge badge-outline ${publicExport ? 'badge-success' : ''}`}>{publicExport ? 'Sharing enabled' : 'Private'}</span>} />

      {statusMsg && (
        <div className="alert alert-success text-sm">
          <span>{statusMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <section className="card border border-base-300 bg-base-100 shadow-sm"><div className="card-body gap-4"><h2 className="card-title">Account progress</h2><div className="grid gap-4 sm:grid-cols-3"><label className="form-control"><span className="label-text">Rank</span><input id="rank" className="input input-bordered" type="number" min="1" value={rank} onChange={(e) => setRank(e.target.value)} /></label><label className="form-control"><span className="label-text">Default MC class</span><input id="default-mc-class" className="input input-bordered" value={mcClass} onChange={(e) => setMcClass(e.target.value)} /></label><label className="form-control"><span className="label-text">Master level</span><input id="master-level" className="input input-bordered" type="number" min="0" max="30" value={masterLevel} onChange={(e) => setMasterLevel(e.target.value)} /></label></div><label className="label cursor-pointer justify-start gap-3"><input id="hard-mode" type="checkbox" className="checkbox checkbox-primary" checked={hardMode} onChange={(e) => setHardMode(e.target.checked)} /><span className="label-text">Hard mode unlocked</span></label><label className="form-control"><span className="label-text">Private account notes</span><textarea id="account-notes" className="textarea textarea-bordered" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} /></label></div></section>
        <section className="card border border-base-300 bg-base-100 shadow-sm"><div className="card-body gap-6">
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

        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            id="publicExport"
            checked={publicExport}
            onChange={(e) => setPublicExport(e.target.checked)}
            className="checkbox checkbox-primary"
          />
          <label htmlFor="publicExport" className="text-sm text-base-content font-medium">
            Allow public prompt exports on shared profile link
          </label>
        </div>

        </div></section><button type="submit" className="btn btn-primary w-full">Save Account Settings</button></form>
    </div>
  );
}
