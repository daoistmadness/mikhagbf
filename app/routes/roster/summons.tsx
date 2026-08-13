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

type Copy = { id:number; stars:number; quantity:number; transcendenceLevel:number; notes:string; plusMarks:number; subAuraRelevance:boolean; isFavorite:boolean };
type Summon = { id:number; name:string; element:string; series:string; totalCopies:number; copies:Copy[] };
type Shape = { data:Summon[]; total:number; limit:number; offset:number };

export const Route = createFileRoute('/roster/summons')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }): Promise<Shape> => {
    const response = await apiFetch('/api/summons?full=true', undefined, serverContext);
    if (!response.ok) throw new Error(response.status === 401 ? 'Sign in to view summons.' : 'Failed to load summons.');
    return await response.json() as Shape;
  },
  head: () => ({ meta: [{ title: 'Summons | Mikhagbf' }, { name: 'description', content: 'Manage summon copies, transcendence, and sub-aura relevance.' }] }),
  component: SummonsPage
});

function SummonsPage() {
  const initial = Route.useLoaderData();
  const [rows, setRows] = useState(initial.data);
  const [open, setOpen] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [element, setElement] = useState('All');
  const [pageIndex, setPageIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const filtered = rows.filter((summon) => (element === 'All' || summon.element === element) && summon.name.toLowerCase().includes(search.trim().toLowerCase()));
  const visible = filtered.slice(pageIndex * ROSTER_PAGE_SIZE, (pageIndex + 1) * ROSTER_PAGE_SIZE);
  const summary = [
    { label: 'Registry', value: rows.length, icon: Database },
    { label: 'Owned copies', value: rows.reduce((total, summon) => total + summon.totalCopies, 0), icon: PackageOpen },
    { label: 'Favorites', value: rows.reduce((total, summon) => total + summon.copies.filter((copyRow) => copyRow.isFavorite).length, 0), icon: Star },
    { label: 'Filtered', value: filtered.length, icon: Search }
  ] as const;

  const save = async (summon: Summon, stars: number, patch: Record<string, unknown>) => {
    const response = await fetch(`/api/summons/${summon.id}/copies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stars, ...patch }) });
    if (!response.ok) { setError('Summon copy update failed.'); return; }
    const body = await response.json() as { data: Copy | null };
    if (body.data) setRows((old) => old.map((row) => row.id === summon.id ? { ...row, copies: [...row.copies.filter((copyRow) => copyRow.stars !== stars), body.data as Copy], totalCopies: row.copies.filter((copyRow) => copyRow.stars !== stars).reduce((total, copyRow) => total + copyRow.quantity, 0) + (body.data as Copy).quantity } : row));
  };

  return <div className="space-y-6 pb-10">
    <PageHeader eyebrow="Roster / Summons" title="Summons" description="Scan the registry, then expand the summons whose copy state needs attention." actions={<span className="badge badge-outline">{filtered.length === rows.length ? `${rows.length} summons` : `${filtered.length} of ${rows.length} summons`} · {summary[1].value} copies</span>} />
    {error && <Alert variant="destructive"><AlertCircle className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}
    <section className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Summon inventory summary">{summary.map(({ label, value, icon: Icon }) => <div key={label} className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-3 shadow-xs"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon aria-hidden="true" className="size-4" /></span><div className="min-w-0"><p className="truncate text-[0.65rem] uppercase tracking-wide text-muted-foreground">{label}</p><p className="text-lg font-semibold tabular-nums">{value}</p></div></div>)}</section>
    <section className="app-surface grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-end"><label className="form-control"><span className="label-text">Search name</span><Input aria-label="Search summons" value={search} onChange={(event) => { setSearch(event.target.value); setPageIndex(0); }} placeholder="e.g. Belial" /></label><label className="form-control"><span className="label-text">Element</span><select aria-label="Filter summons by element" className="select" value={element} onChange={(event) => { setElement(event.target.value); setPageIndex(0); }}><option>All</option>{['Fire','Water','Earth','Wind','Light','Dark','Any'].map((value) => <option key={value}>{value}</option>)}</select></label></section>
    <section className="overflow-hidden rounded-xl border border-border bg-card" aria-label="Summon inventory"><div className="hidden grid-cols-[minmax(0,1.6fr)_8rem_10rem_7rem_3rem] gap-3 border-b border-border bg-muted/40 px-4 py-2 text-[0.65rem] font-semibold uppercase tracking-wide text-muted-foreground md:grid"><span>Summon</span><span>Element</span><span>Series</span><span>Copies</span><span className="sr-only">Expand</span></div><div className="divide-y divide-border">{visible.map((summon) => <article key={summon.id}>
      <button type="button" className="grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 text-left hover:bg-muted/40 md:grid-cols-[minmax(0,1.6fr)_8rem_10rem_7rem_3rem]" aria-expanded={open === summon.id} onClick={() => setOpen(open === summon.id ? null : summon.id)}><div className="min-w-0"><h2 className="truncate font-semibold">{summon.name}</h2><p className="truncate text-xs text-muted-foreground md:hidden">{summon.series || 'No series'}</p></div><div className="flex items-center gap-2 md:contents"><span className="hidden md:block"><ElementBadge element={summon.element} /></span><span className="hidden truncate text-xs text-muted-foreground md:block">{summon.series || '—'}</span><span className="badge badge-success badge-outline whitespace-nowrap">{summon.totalCopies} owned</span>{open === summon.id ? <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" /> : <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />}</div><span className="col-span-2 md:hidden"><ElementBadge element={summon.element} /></span></button>
      {open === summon.id && <div className="space-y-4 border-t border-border p-4"><div className="flex flex-wrap gap-2">{[0,1,2,3,4,5].map((stars) => <Button key={stars} size="sm" variant="outline" onClick={() => void save(summon, stars, { quantity: (summon.copies.find((copyRow) => copyRow.stars === stars)?.quantity ?? 0) + 1 })}><Plus />{stars}★</Button>)}</div>{summon.copies.map((copyRow) => <div className="rounded-lg border border-border bg-background/40 p-3" key={copyRow.id}><strong>{copyRow.stars}★ · {copyRow.quantity} copies</strong><div className="mt-3 grid gap-3 sm:grid-cols-3"><label className="form-control"><span className="label-text">Quantity</span><Input aria-label={`${summon.name} copy quantity`} type="number" min="0" value={copyRow.quantity} onChange={(event) => void save(summon, copyRow.stars, { quantity: Number(event.target.value) })} /></label><label className="form-control"><span className="label-text">Transcendence</span><Input aria-label={`${summon.name} transcendence`} type="number" min="0" max="5" value={copyRow.transcendenceLevel} onChange={(event) => void save(summon, copyRow.stars, { transcendence_level: Number(event.target.value) })} /></label><label className="form-control"><span className="label-text">Notes</span><Input aria-label={`${summon.name} notes`} value={copyRow.notes} onChange={(event) => void save(summon, copyRow.stars, { notes: event.target.value })} /></label></div></div>)}</div>}
    </article>)}</div>{!filtered.length && <div className="px-5 py-10 text-center text-sm text-muted-foreground">No summons match the current filters. Adjust the name or element filter.</div>}</section>
    <RosterPagination itemLabel="summons" totalRows={filtered.length} pageIndex={pageIndex} pageSize={ROSTER_PAGE_SIZE} onPageChange={setPageIndex} />
  </div>;
}
