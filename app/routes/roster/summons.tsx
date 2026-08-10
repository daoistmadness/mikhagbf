import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { AlertCircle, ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ElementBadge } from '../../lib/components/element-badge';
import { PageHeader } from '../../lib/components/page-header';
import { apiFetch, type ServerLoaderContext } from '../../lib/api-fetch';

type Copy = { id:number; stars:number; quantity:number; transcendenceLevel:number; notes:string; plusMarks:number; subAuraRelevance:boolean; isFavorite:boolean };
type Summon = { id:number; name:string; element:string; series:string; totalCopies:number; copies:Copy[] };
type Shape = { data:Summon[]; total:number; limit:number; offset:number };

export const Route = createFileRoute('/roster/summons')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }): Promise<Shape> => {
    const response = await apiFetch('/api/summons?limit=100&offset=0', undefined, serverContext);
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
  const [error, setError] = useState<string | null>(null);
  const visible = rows.filter((summon) => (element === 'All' || summon.element === element) && summon.name.toLowerCase().includes(search.toLowerCase()));

  const save = async (summon: Summon, stars: number, patch: Record<string, unknown>) => {
    const response = await fetch(`/api/summons/${summon.id}/copies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stars, ...patch }) });
    if (!response.ok) { setError('Summon copy update failed.'); return; }
    const body = await response.json() as { data: Copy | null };
    if (body.data) setRows((old) => old.map((row) => row.id === summon.id ? { ...row, copies: [...row.copies.filter((copyRow) => copyRow.stars !== stars), body.data as Copy], totalCopies: row.copies.filter((copyRow) => copyRow.stars !== stars).reduce((total, copyRow) => total + copyRow.quantity, 0) + (body.data as Copy).quantity } : row));
  };

  return <div className="space-y-6 pb-10">
    <PageHeader eyebrow="Roster / Summons" title="Summons" description="Manage summon copies, transcendence, plus marks, and sub-aura relevance." actions={<span className="badge badge-outline">{visible.length} registry rows</span>} />
    {error && <Alert variant="destructive"><AlertCircle className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}
    <section className="app-surface grid gap-4 p-4 sm:grid-cols-2"><label className="form-control"><span className="label-text">Search name</span><Input aria-label="Search summons" value={search} onChange={(event) => setSearch(event.target.value)} /></label><label className="form-control"><span className="label-text">Element</span><select aria-label="Filter summons by element" className="select" value={element} onChange={(event) => setElement(event.target.value)}><option>All</option>{['Fire','Water','Earth','Wind','Light','Dark','Any'].map((value) => <option key={value}>{value}</option>)}</select></label></section>
    <div className="space-y-3">{visible.map((summon) => <article className="overflow-hidden rounded-xl border border-border bg-card/70" key={summon.id}>
      <button type="button" className="flex min-h-16 w-full items-center justify-between gap-3 p-4 text-left hover:bg-muted/40" aria-expanded={open === summon.id} onClick={() => setOpen(open === summon.id ? null : summon.id)}><div><h2 className="font-semibold">{summon.name}</h2><div className="mt-1 flex flex-wrap gap-2 text-xs"><ElementBadge element={summon.element} /><span className="badge badge-ghost">{summon.series}</span></div></div><div className="flex items-center gap-2"><span className="badge badge-success badge-outline">{summon.totalCopies} owned</span>{open === summon.id ? <ChevronDown className="size-4 text-muted-foreground" /> : <ChevronRight className="size-4 text-muted-foreground" />}</div></button>
      {open === summon.id && <div className="space-y-4 border-t border-border p-4"><div className="flex flex-wrap gap-2">{[0,1,2,3,4,5].map((stars) => <Button key={stars} size="sm" variant="outline" onClick={() => void save(summon, stars, { quantity: (summon.copies.find((copyRow) => copyRow.stars === stars)?.quantity ?? 0) + 1 })}><Plus />{stars}★</Button>)}</div>{summon.copies.map((copyRow) => <div className="rounded-lg border border-border bg-background/40 p-3" key={copyRow.id}><strong>{copyRow.stars}★ · {copyRow.quantity} copies</strong><div className="mt-3 grid gap-3 sm:grid-cols-3"><label className="form-control"><span className="label-text">Quantity</span><Input aria-label={`${summon.name} copy quantity`} type="number" min="0" value={copyRow.quantity} onChange={(event) => void save(summon, copyRow.stars, { quantity: Number(event.target.value) })} /></label><label className="form-control"><span className="label-text">Transcendence</span><Input aria-label={`${summon.name} transcendence`} type="number" min="0" max="5" value={copyRow.transcendenceLevel} onChange={(event) => void save(summon, copyRow.stars, { transcendence_level: Number(event.target.value) })} /></label><label className="form-control"><span className="label-text">Notes</span><Input aria-label={`${summon.name} notes`} value={copyRow.notes} onChange={(event) => void save(summon, copyRow.stars, { notes: event.target.value })} /></label></div></div>)}</div>}
    </article>)}</div>
    {!visible.length && <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">No summons match the current filters.</div>}
  </div>;
}
