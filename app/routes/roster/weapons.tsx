import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { AlertCircle, ChevronDown, ChevronRight, Database, PackageOpen, Plus, Search, Star } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ElementBadge } from '../../lib/components/element-badge';
import { PageHeader } from '../../lib/components/page-header';
import { apiFetch, type ServerLoaderContext } from '../../lib/api-fetch';
import { ROSTER_PAGE_SIZE, RosterPagination } from '../../lib/components/roster-pagination';

type Copy = { id:number; stars:number; quantity:number; transcendenceLevel:number; awakeningType:string; awakeningLevel:number; notes:string; plusMarks:number; skillLevel:number; axSkills:string; isFavorite:boolean };
type Weapon = { id:number; name:string; element:string; type:string; series:string; isOwned:boolean; totalCopies:number; copies:Copy[] };
type ResponseShape = { data:Weapon[]; total:number; limit:number; offset:number };

export const Route = createFileRoute('/roster/weapons')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }): Promise<ResponseShape> => {
    const response = await apiFetch('/api/weapons?full=true', undefined, serverContext);
    if (!response.ok) throw new Error(response.status === 401 ? 'Sign in to view weapons.' : 'Failed to load weapons.');
    return await response.json() as ResponseShape;
  },
  head: () => ({ meta: [{ title: 'Weapons | Mikhagbf' }, { name: 'description', content: 'Manage weapon copies, transcendence, awakening, and notes.' }] }),
  component: WeaponsPage
});

function WeaponsPage() {
  const initial = Route.useLoaderData();
  const [rows, setRows] = useState(initial.data);
  const [search, setSearch] = useState('');
  const [element, setElement] = useState('All');
  const [pageIndex, setPageIndex] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const filtered = rows.filter((weapon) => (element === 'All' || weapon.element === element) && weapon.name.toLowerCase().includes(search.trim().toLowerCase()));
  const visible = filtered.slice(pageIndex * ROSTER_PAGE_SIZE, (pageIndex + 1) * ROSTER_PAGE_SIZE);
  const summary = [
    { label: 'Registry', value: rows.length, icon: Database },
    { label: 'Owned copies', value: rows.reduce((total, weapon) => total + weapon.totalCopies, 0), icon: PackageOpen },
    { label: 'Favorites', value: rows.reduce((total, weapon) => total + weapon.copies.filter((copyRow) => copyRow.isFavorite).length, 0), icon: Star },
    { label: 'Filtered', value: filtered.length, icon: Search }
  ] as const;

  const copy = async (weapon: Weapon, stars: number, patch: Record<string, unknown> = {}) => {
    const response = await fetch(`/api/weapons/${weapon.id}/copies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stars, ...patch }) });
    if (!response.ok) { setError('Weapon copy update failed.'); return; }
    const body = await response.json() as { data: Copy | null };
    setRows((old) => old.map((row) => row.id === weapon.id ? { ...row, copies: body.data ? [...row.copies.filter((copyRow) => copyRow.stars !== stars), body.data] : row.copies, totalCopies: body.data ? row.copies.filter((copyRow) => copyRow.stars !== stars).reduce((total, copyRow) => total + copyRow.quantity, 0) + body.data.quantity : row.totalCopies, isOwned: Boolean(body.data) || row.isOwned } : row));
  };

  return <div className="space-y-6 pb-10">
    <PageHeader eyebrow="Roster / Weapons" title="Weapons" description="Scan the registry, then expand only the weapons whose copy state needs attention." actions={<span className="badge badge-outline">{filtered.length === rows.length ? `${rows.length} weapons` : `${filtered.length} of ${rows.length} weapons`} · {summary[1].value} copies</span>} />
    {error && <Alert variant="destructive"><AlertCircle className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}
    <section className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Weapon inventory summary">{summary.map(({ label, value, icon: Icon }) => <div key={label} className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-3 shadow-xs"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon aria-hidden="true" className="size-4" /></span><div className="min-w-0"><p className="truncate text-[0.65rem] uppercase tracking-wide text-muted-foreground">{label}</p><p className="text-lg font-semibold tabular-nums">{value}</p></div></div>)}</section>
    <section className="app-surface grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-end"><label className="form-control"><span className="label-text">Search name</span><Input aria-label="Search weapons" value={search} onChange={(event) => { setSearch(event.target.value); setPageIndex(0); }} placeholder="e.g. Dark Opus" /></label><label className="form-control"><span className="label-text">Element</span><select aria-label="Filter weapons by element" className="select" value={element} onChange={(event) => { setElement(event.target.value); setPageIndex(0); }}><option>All</option>{['Fire','Water','Earth','Wind','Light','Dark','Any'].map((value) => <option key={value}>{value}</option>)}</select></label></section>
    <section className="overflow-hidden rounded-xl border border-border bg-card" aria-label="Weapon inventory"><div className="hidden grid-cols-[minmax(0,1.6fr)_8rem_9rem_7rem_3rem] gap-3 border-b border-border bg-muted/40 px-4 py-2 text-[0.65rem] font-semibold uppercase tracking-wide text-muted-foreground md:grid"><span>Weapon</span><span>Element</span><span>Type</span><span>Copies</span><span className="sr-only">Expand</span></div><div className="divide-y divide-border">{visible.map((weapon) => <article key={weapon.id}>
      <button type="button" className="grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 text-left hover:bg-muted/40 md:grid-cols-[minmax(0,1.6fr)_8rem_9rem_7rem_3rem]" aria-expanded={open === weapon.id} onClick={() => setOpen(open === weapon.id ? null : weapon.id)}><div className="min-w-0"><h2 className="truncate font-semibold">{weapon.name}</h2><p className="truncate text-xs text-muted-foreground md:hidden">{weapon.type} · {weapon.series || 'No series'}</p></div><div className="flex items-center gap-2 md:contents"><span className="hidden md:block"><ElementBadge element={weapon.element} /></span><span className="hidden truncate text-xs text-muted-foreground md:block">{weapon.type}</span><span className="badge badge-success badge-outline whitespace-nowrap">{weapon.totalCopies} owned</span>{open === weapon.id ? <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" /> : <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />}</div><span className="col-span-2 flex flex-wrap gap-2 md:hidden"><ElementBadge element={weapon.element} />{weapon.series && <span className="badge badge-ghost">{weapon.series}</span>}</span></button>
      {open === weapon.id && <div className="space-y-4 border-t border-border p-4"><div className="flex flex-wrap gap-2">{[0,1,2,3,4,5].map((stars) => <Button key={stars} size="sm" variant="outline" onClick={() => void copy(weapon, stars, { quantity: (weapon.copies.find((copyRow) => copyRow.stars === stars)?.quantity ?? 0) + 1 })}><Plus />{stars}★</Button>)}</div>{weapon.copies.map((copyRow) => <div className="rounded-lg border border-border bg-background/40 p-3" key={copyRow.id}><div className="flex flex-wrap items-center justify-between gap-2"><strong>{copyRow.stars}★ · {copyRow.quantity} copies</strong><span className="font-mono text-xs text-muted-foreground">Transcendence {copyRow.transcendenceLevel}</span></div><div className="mt-3 grid gap-3 sm:grid-cols-3"><label className="form-control"><span className="label-text">Quantity</span><Input aria-label={`${weapon.name} ${copyRow.stars} star quantity`} type="number" min="0" value={copyRow.quantity} onChange={(event) => void copy(weapon, copyRow.stars, { quantity: Number(event.target.value) })} /></label><label className="form-control"><span className="label-text">Transcendence</span><Input aria-label={`${weapon.name} transcendence`} type="number" min="0" max="5" value={copyRow.transcendenceLevel} onChange={(event) => void copy(weapon, copyRow.stars, { transcendence_level: Number(event.target.value) })} /></label><label className="form-control"><span className="label-text">Notes</span><Input aria-label={`${weapon.name} copy notes`} value={copyRow.notes} onChange={(event) => void copy(weapon, copyRow.stars, { notes: event.target.value })} /></label></div></div>)}</div>}
    </article>)}</div>{!filtered.length && <div className="px-5 py-10 text-center text-sm text-muted-foreground">No weapons match the current filters. Adjust the name or element filter.</div>}</section>
    <RosterPagination itemLabel="weapons" totalRows={filtered.length} pageIndex={pageIndex} pageSize={ROSTER_PAGE_SIZE} onPageChange={setPageIndex} />
  </div>;
}
