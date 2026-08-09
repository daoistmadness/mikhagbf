import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { buildShareDescription, buildShareTitle } from '../../lib/share-seo';
import { apiFetch, type ServerLoaderContext } from '../../lib/api-fetch';

type ExportPayload = any;

export const Route = createFileRoute('/share/$slug')({
  loader: async ({ params, serverContext }: { params: { slug: string }; serverContext?: ServerLoaderContext }): Promise<ExportPayload> => {
    const response = await apiFetch(`/share/${encodeURIComponent(params.slug)}/json`, undefined, serverContext);
    if (response.status === 404) throw new Error('Shared profile not found.');
    if (!response.ok) throw new Error('Failed to load shared profile.');
    return response.json();
  },
  head: ({ loaderData }) => {
    const payload = loaderData as ExportPayload | undefined;
    const profile = payload?.profile ?? {};
    const stats = payload?.summary?.payload_stats ?? {};
    return { meta: [
      { title: buildShareTitle({ rank: profile.rank ?? null, defaultMcClass: profile.default_mc_class ?? null }) },
      { name: 'description', content: buildShareDescription(
        { rank: profile.rank ?? null, defaultMcClass: profile.default_mc_class ?? null },
        { ownedCharacters: stats.owned_characters ?? 0, weaponsTracked: stats.weapons_exported ?? 0, summonsTracked: stats.summons_exported ?? 0 }
      ) }
    ] };
  },
  component: SharedProfilePage
});

function SharedProfilePage() {
  const payload = Route.useLoaderData() as ExportPayload;
  const [message, setMessage] = useState('');
  const profile = payload.profile ?? {};
  const stats = payload.summary?.payload_stats ?? {};
  const grids = Object.values(payload.grids ?? {}).flat() as any[];
  const teams = Object.values(payload.teams ?? {}).flat() as any[];
  const shareUrl = typeof window === 'undefined' ? '' : window.location.href.replace(/\/json$/, '');
  const copy = async () => { try { await navigator.clipboard.writeText(shareUrl || window.location.href); setMessage('Public profile link copied.'); } catch { setMessage('Failed to copy public profile link.'); } };
  const progress = (key: string) => `${(payload[key] ?? []).filter((row: any) => Boolean(row.obtained ?? row.unlocked ?? row.cleared)).length} / ${(payload[key] ?? []).length}`;
  return <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 text-base-content">
    <section className="card border border-base-300 bg-base-100 shadow-sm"><div className="card-body gap-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div>
        <div className="flex flex-wrap items-center gap-2"><h1 className="text-3xl font-bold">Shared GBF Profile</h1><span className="badge badge-outline">Read only</span><span className="badge badge-success badge-outline">Public share enabled</span></div>
        <p className="mt-2 text-sm text-base-content/70">A read-only GBF roster profile shared from Mikhagbf Roster Manager.</p>
      </div><button type="button" className="btn btn-primary" onClick={copy}>Copy public profile link</button></div>
      {message && <div className="alert alert-info"><span>{message}</span></div>}
    </div></section>
    <section className="grid gap-4 lg:grid-cols-2">
      <Card title="Profile basics"><div className="grid gap-3 sm:grid-cols-2"><Stat label="Rank" value={profile.rank ?? '—'} /><Stat label="Master Level" value={profile.master_level ?? '—'} /><Stat label="Default MC Class" value={profile.default_mc_class ?? 'Not set'} /><Stat label="Hard Mode" value={profile.hard_mode_unlocked ? 'Unlocked' : 'Locked'} /><Stat label="Unite & Fight" value={payload.unite_and_fight?.tier ?? 'Unranked'} /></div></Card>
      <Card title="Roster summary"><div className="grid gap-3 sm:grid-cols-3"><Stat label="Characters owned" value={stats.owned_characters ?? 0} /><Stat label="Weapons tracked" value={stats.weapons_exported ?? 0} /><Stat label="Summons tracked" value={stats.summons_exported ?? 0} /></div><div className="mt-4 grid gap-3 sm:grid-cols-3"><Stat label="Grids" value={profile.derived?.grids_configured ?? grids.length} /><Stat label="Teams complete" value={profile.derived?.teams_complete ?? 0} /><Stat label="Teams incomplete" value={profile.derived?.teams_incomplete ?? 0} /></div></Card>
    </section>
    <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"><Progress title="Eternals" value={progress('eternals')} /><Progress title="Evokers" value={progress('evokers')} /><Progress title="Sandbox zones" value={progress('sandbox_zones')} /><Progress title="Proud quests" value={progress('proud_quests')} /></section>
    <section className="grid gap-4 lg:grid-cols-2"><Card title="Featured grids"><div className="space-y-2">{grids.slice(0, 6).map((grid) => <div key={grid.id} className="rounded-box border border-base-300 p-3"><div className="font-semibold">{grid.name}</div><div className="text-sm text-base-content/70">{grid.element} · {grid.category ?? 'Grid'} · {Object.values(grid.weapons ?? {}).flat().length} weapons</div></div>)}{grids.length === 0 && <p className="text-sm text-base-content/70">No grids configured.</p>}</div></Card><Card title="Featured teams"><div className="space-y-2">{teams.slice(0, 6).map((team) => <div key={team.id} className="rounded-box border border-base-300 p-3"><div className="font-semibold">{team.name}</div><div className="text-sm text-base-content/70">{team.element} · {(team.characters ?? []).length} characters</div></div>)}{teams.length === 0 && <p className="text-sm text-base-content/70">No teams configured.</p>}</div></Card></section>
  </main>;
}
function Card({ title, children }: { title: string; children: React.ReactNode }) { return <div className="card border border-base-300 bg-base-100 shadow-sm"><div className="card-body"><h2 className="card-title text-lg">{title}</h2>{children}</div></div>; }
function Stat({ label, value }: { label: string; value: React.ReactNode }) { return <div className="rounded-box border border-base-300 bg-base-200 p-3"><div className="text-xs uppercase tracking-wide text-base-content/60">{label}</div><div className="mt-1 text-xl font-bold break-words">{value}</div></div>; }
function Progress({ title, value }: { title: string; value: string }) { return <Card title={title}><div className="text-2xl font-bold">{value}</div><p className="text-sm text-base-content/70">Public progression snapshot.</p></Card>; }
