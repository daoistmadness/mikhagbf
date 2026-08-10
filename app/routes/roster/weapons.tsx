import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { AlertCircle, ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ElementBadge } from '../../lib/components/element-badge';
import { PageHeader } from '../../lib/components/page-header';
import { apiFetch, type ServerLoaderContext } from '../../lib/api-fetch';

type Copy = { id:number; stars:number; quantity:number; transcendenceLevel:number; awakeningType:string; awakeningLevel:number; notes:string; plusMarks:number; skillLevel:number; axSkills:string; isFavorite:boolean };
type Weapon = { id:number; name:string; element:string; type:string; series:string; isOwned:boolean; totalCopies:number; copies:Copy[] };
type ResponseShape = { data:Weapon[]; total:number; limit:number; offset:number };

export const Route = createFileRoute('/roster/weapons')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }): Promise<ResponseShape> => {
    const response = await apiFetch('/api/weapons?limit=100&offset=0', undefined, serverContext);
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
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const visible = rows.filter((weapon) => (element === 'All' || weapon.element === element) && weapon.name.toLowerCase().includes(search.toLowerCase()));

  const copy = async (weapon: Weapon, stars: number, patch: Record<string, unknown> = {}) => {
    const response = await fetch(`/api/weapons/${weapon.id}/copies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stars, ...patch }) });
    if (!response.ok) { setError('Weapon copy update failed.'); return; }
    const body = await response.json() as { data: Copy | null };
    setRows((old) => old.map((row) => row.id === weapon.id ? { ...row, copies: body.data ? [...row.copies.filter((copyRow) => copyRow.stars !== stars), body.data] : row.copies, totalCopies: body.data ? row.copies.filter((copyRow) => copyRow.stars !== stars).reduce((total, copyRow) => total + copyRow.quantity, 0) + body.data.quantity : row.totalCopies, isOwned: Boolean(body.data) || row.isOwned } : row));
  };

  return <div className="space-y-6 pb-10">
    <PageHeader eyebrow="Roster / Weapons" title="Weapons" description="Manage owned copies, stars, transcendence, awakening, and upgrade context." actions={<span className="badge badge-outline">{visible.length} registry rows</span>} />
    {error && <Alert variant="destructive"><AlertCircle className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}
    <section className="app-surface grid gap-4 p-4 sm:grid-cols-2"><label className="form-control"><span className="label-text">Search name</span><Input aria-label="Search weapons" value={search} onChange={(event) => setSearch(event.target.value)} /></label><label className="form-control"><span className="label-text">Element</span><select aria-label="Filter weapons by element" className="select" value={element} onChange={(event) => setElement(event.target.value)}><option>All</option>{['Fire','Water','Earth','Wind','Light','Dark','Any'].map((value) => <option key={value}>{value}</option>)}</select></label></section>
    <div className="space-y-3">{visible.map((weapon) => <article className="overflow-hidden rounded-xl border border-border bg-card/70" key={weapon.id}>
      <button type="button" className="flex min-h-16 w-full items-center justify-between gap-3 p-4 text-left hover:bg-muted/40" aria-expanded={open === weapon.id} onClick={() => setOpen(open === weapon.id ? null : weapon.id)}><div><h2 className="font-semibold">{weapon.name}</h2><div className="mt-1 flex flex-wrap gap-2 text-xs"><ElementBadge element={weapon.element} /><span className="badge badge-ghost">{weapon.type}</span><span className="badge badge-ghost">{weapon.series}</span></div></div><div className="flex items-center gap-2"><span className="badge badge-success badge-outline">{weapon.totalCopies} owned</span>{open === weapon.id ? <ChevronDown className="size-4 text-muted-foreground" /> : <ChevronRight className="size-4 text-muted-foreground" />}</div></button>
      {open === weapon.id && <div className="space-y-4 border-t border-border p-4"><div className="flex flex-wrap gap-2">{[0,1,2,3,4,5].map((stars) => <Button key={stars} size="sm" variant="outline" onClick={() => void copy(weapon, stars, { quantity: (weapon.copies.find((copyRow) => copyRow.stars === stars)?.quantity ?? 0) + 1 })}><Plus />{stars}★</Button>)}</div>{weapon.copies.map((copyRow) => <div className="rounded-lg border border-border bg-background/40 p-3" key={copyRow.id}><div className="flex flex-wrap items-center justify-between gap-2"><strong>{copyRow.stars}★ · {copyRow.quantity} copies</strong><span className="font-mono text-xs text-muted-foreground">Transcendence {copyRow.transcendenceLevel}</span></div><div className="mt-3 grid gap-3 sm:grid-cols-3"><label className="form-control"><span className="label-text">Quantity</span><Input aria-label={`${weapon.name} ${copyRow.stars} star quantity`} type="number" min="0" value={copyRow.quantity} onChange={(event) => void copy(weapon, copyRow.stars, { quantity: Number(event.target.value) })} /></label><label className="form-control"><span className="label-text">Transcendence</span><Input aria-label={`${weapon.name} transcendence`} type="number" min="0" max="5" value={copyRow.transcendenceLevel} onChange={(event) => void copy(weapon, copyRow.stars, { transcendence_level: Number(event.target.value) })} /></label><label className="form-control"><span className="label-text">Notes</span><Input aria-label={`${weapon.name} copy notes`} value={copyRow.notes} onChange={(event) => void copy(weapon, copyRow.stars, { notes: event.target.value })} /></label></div></div>)}</div>}
    </article>)}</div>
    {!visible.length && <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">No weapons match the current filters.</div>}
  </div>;
}
