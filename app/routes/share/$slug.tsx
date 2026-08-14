import React, { useState } from 'react';
import { Check, Copy, Grid2X2, ShieldCheck, Sparkles, Users } from 'lucide-react';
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
  head: ({ loaderData, params }) => {
    const payload = loaderData as ExportPayload | undefined;
    const profile = payload?.profile ?? {};
    const stats = payload?.summary?.payload_stats ?? {};
    return { meta: [
      { title: buildShareTitle({ rank: profile.rank ?? null, defaultMcClass: profile.default_mc_class ?? null }) },
      { name: 'description', content: buildShareDescription(
        { rank: profile.rank ?? null, defaultMcClass: profile.default_mc_class ?? null },
        { ownedCharacters: stats.owned_characters ?? 0, weaponsTracked: stats.weapons_exported ?? 0, summonsTracked: stats.summons_exported ?? 0 }
      ) },
      { name: 'robots', content: 'noindex, nofollow' }
    ], links: [{ rel: 'canonical', href: `https://gbfroster.mikuy.my.id/share/${encodeURIComponent(params.slug)}` }] };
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

  return (
    <main className="app-page space-y-6 px-4 py-8 sm:px-6 lg:py-10">
      <header className="app-surface-elevated grid gap-5 p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-start">
        <div><div className="flex flex-wrap items-center gap-2"><p className="app-eyebrow">Public account snapshot</p><span className="badge badge-outline">Read only</span><span className="badge badge-success badge-outline">Share enabled</span></div><h1 className="mt-3 text-3xl font-semibold tracking-tight">Shared GBF Profile</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">A read-only roster profile shared from Mikhagbf Roster Manager.</p></div>
        <button type="button" className="btn btn-primary" onClick={copy}><Copy aria-hidden="true" className="size-4" /> Copy public link</button>
        {message && <div className="alert alert-info lg:col-span-2" role="status" aria-live="polite"><Check aria-hidden="true" className="size-4" /><span>{message}</span></div>}
      </header>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card title="Profile basics" icon={ShieldCheck}><div className="grid gap-3 sm:grid-cols-2"><Stat label="Rank" value={profile.rank ?? '—'} /><Stat label="Master Level" value={profile.master_level ?? '—'} /><Stat label="Default MC Class" value={profile.default_mc_class ?? 'Not set'} /><Stat label="Hard Mode" value={profile.hard_mode_unlocked ? 'Unlocked' : 'Locked'} /><Stat label="Unite & Fight" value={payload.unite_and_fight?.tier ?? 'Unranked'} /></div></Card>
        <Card title="Roster summary" icon={Sparkles}><div className="grid gap-3 sm:grid-cols-3"><Stat label="Characters owned" value={stats.owned_characters ?? 0} /><Stat label="Weapons tracked" value={stats.weapons_exported ?? 0} /><Stat label="Summons tracked" value={stats.summons_exported ?? 0} /></div><div className="mt-4 grid gap-3 sm:grid-cols-3"><Stat label="Grids" value={profile.derived?.grids_configured ?? grids.length} /><Stat label="Teams complete" value={profile.derived?.teams_complete ?? 0} /><Stat label="Teams incomplete" value={profile.derived?.teams_incomplete ?? 0} /></div></Card>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-label="Progression summary"><Progress title="Eternals" value={progress('eternals')} /><Progress title="Evokers" value={progress('evokers')} /><Progress title="Sandbox zones" value={progress('sandbox_zones')} /><Progress title="Proud quests" value={progress('proud_quests')} /></section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card title="Featured grids" icon={Grid2X2}><div className="space-y-2">{grids.slice(0, 6).map((grid) => <div key={grid.id} className="rounded-lg border border-border bg-muted/25 p-3"><div className="font-semibold">{grid.name}</div><div className="mt-1 text-xs text-muted-foreground">{grid.element} · {grid.category ?? 'Grid'} · {Object.values(grid.weapons ?? {}).flat().length} weapons</div></div>)}{grids.length === 0 && <EmptyState label="No grids configured." />}</div></Card>
        <Card title="Featured teams" icon={Users}><div className="space-y-2">{teams.slice(0, 6).map((team) => <div key={team.id} className="rounded-lg border border-border bg-muted/25 p-3"><div className="font-semibold">{team.name}</div><div className="mt-1 text-xs text-muted-foreground">{team.element} · {(team.characters ?? []).length} characters</div></div>)}{teams.length === 0 && <EmptyState label="No teams configured." />}</div></Card>
      </section>
    </main>
  );
}

function Card({ title, icon: Icon, children }: { title: string; icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>; children: React.ReactNode }) {
  return <section className="app-surface overflow-hidden"><header className="flex items-center gap-2 border-b border-border px-5 py-4"><Icon aria-hidden={true} className="size-4 text-primary" /><h2 className="text-lg font-semibold">{title}</h2></header><div className="p-5">{children}</div></section>;
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) { return <div className="rounded-lg border border-border bg-muted/35 p-3"><div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div><div className="mt-1 break-words text-xl font-semibold tabular-nums">{value}</div></div>; }
function Progress({ title, value }: { title: string; value: string }) { return <article className="app-surface p-5"><p className="app-eyebrow">Progression</p><h2 className="mt-2 font-semibold">{title}</h2><div className="mt-3 text-2xl font-semibold tabular-nums">{value}</div><p className="mt-1 text-xs text-muted-foreground">Public progression snapshot.</p></article>; }
function EmptyState({ label }: { label: string }) { return <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{label}</div>; }
