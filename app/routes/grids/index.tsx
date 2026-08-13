import React, { useState } from 'react';
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { ArrowRight, Grid2X2, Link2, Plus, ShieldCheck } from 'lucide-react';
import { loadGridList } from '../../lib/grid.functions';
import { PageHeader } from '../../lib/components/page-header';

type Grid = { id:number; name:string; element:string; category:string; weaponCount:number; summonCount:number; teamCount:number; highlanderReady:boolean; highlanderEnabled:boolean };
type GridResponse = { data: Grid[] };

export const Route = createFileRoute('/grids/')({
  loader: async (): Promise<GridResponse> => {
    const response = await loadGridList();
    return { data: response.data.map((grid) => ({ ...grid, highlanderReady: grid.highlanderReady ?? false })) };
  },
  head: () => ({ meta: [{ title: 'Grids | Mikhagbf' }, { name: 'description', content: 'Build and manage weapon and summon grids by element.' }] }),
  component: GridsPage
});

function GridsPage() {
  const initial = Route.useLoaderData(); const navigate = useNavigate(); const [grids, setGrids] = useState(initial.data); const [element, setElement] = useState('Earth'); const [name, setName] = useState('Earth Grid'); const [category, setCategory] = useState(''); const [error, setError] = useState<string | null>(null);
  const create = async () => { setError(null); const response = await fetch('/api/grids', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ element, name, category }) }); if (!response.ok) { setError('Grid creation failed.'); return; } const body = await response.json() as { data: Grid }; setGrids((rows) => [...rows, body.data]); void navigate({ to:'/grids/$element', params:{ element:body.data.element }, search:{ grid_id:body.data.id } }); };
  const linkedTeams = grids.reduce((total, grid) => total + grid.teamCount, 0); const readyGrids = grids.filter((grid) => grid.highlanderReady).length;
  return <div className="space-y-6"><PageHeader eyebrow="Planning / Grids" title="Grids" description="Build named weapon and summon loadouts, then connect them to teams and readiness checks." actions={<span className="badge badge-outline">{grids.length} saved</span>} />
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <section className="grid grid-cols-3 gap-2" aria-label="Grid summary"><div className="rounded-xl border border-border bg-card p-3"><Grid2X2 className="mb-2 size-4 text-primary" aria-hidden="true"/><p className="text-[0.65rem] uppercase text-muted-foreground">Saved grids</p><p className="text-xl font-semibold tabular-nums">{grids.length}</p></div><div className="rounded-xl border border-border bg-card p-3"><Link2 className="mb-2 size-4 text-primary" aria-hidden="true"/><p className="text-[0.65rem] uppercase text-muted-foreground">Linked teams</p><p className="text-xl font-semibold tabular-nums">{linkedTeams}</p></div><div className="rounded-xl border border-border bg-card p-3"><ShieldCheck className="mb-2 size-4 text-primary" aria-hidden="true"/><p className="text-[0.65rem] uppercase text-muted-foreground">HL ready</p><p className="text-xl font-semibold tabular-nums">{readyGrids}</p></div></section>
    <section className="app-surface p-4"><div className="mb-3 flex items-center gap-2"><Plus className="size-4 text-primary" aria-hidden="true"/><h2 className="font-semibold">Create a grid</h2></div><div className="grid gap-3 sm:grid-cols-4"><label className="form-control"><span className="label-text text-xs">Element</span><select className="select select-bordered select-sm" value={element} onChange={(e)=>{setElement(e.target.value);setName(`${e.target.value} Grid`);}}>{['Fire','Water','Earth','Wind','Light','Dark'].map((e)=><option key={e}>{e}</option>)}</select></label><label className="form-control"><span className="label-text text-xs">Name</span><input className="input input-bordered input-sm" value={name} onChange={(e)=>setName(e.target.value)} /></label><label className="form-control"><span className="label-text text-xs">Category</span><input className="input input-bordered input-sm" placeholder="FA, M3, Burst" value={category} onChange={(e)=>setCategory(e.target.value)} /></label><button className="btn btn-primary btn-sm self-end" onClick={()=>void create()}><Plus className="size-4"/>Create grid</button></div></section>
    <section className="overflow-hidden rounded-xl border border-border bg-card" aria-label="Saved grids"><div className="divide-y divide-border">{grids.map((grid)=><Link key={grid.id} to="/grids/$element" params={{element:grid.element}} search={{grid_id:grid.id}} className="grid gap-3 p-4 hover:bg-muted/40 sm:grid-cols-[minmax(0,1fr)_9rem_9rem_2rem] sm:items-center"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="truncate font-semibold">{grid.name}</h2><span className="badge badge-outline">{grid.element}</span></div><p className="mt-1 text-xs text-muted-foreground">{grid.category || 'No category'} · {grid.teamCount} linked teams</p></div><div><p className="text-[0.65rem] uppercase text-muted-foreground">Weapons</p><p className="font-semibold tabular-nums">{grid.weaponCount}/13</p></div><div><p className="text-[0.65rem] uppercase text-muted-foreground">Summons</p><p className="font-semibold tabular-nums">{grid.summonCount}/8</p></div><ArrowRight className="hidden size-4 text-muted-foreground sm:block" aria-hidden="true"/></Link>)}</div></section>
    {!grids.length && <div className="app-surface grid gap-4 p-6 sm:grid-cols-[1fr_auto] sm:items-center"><div><p className="app-eyebrow">First build</p><p className="mt-2 text-lg font-semibold">No grids yet.</p><p className="mt-1 text-sm leading-6 text-base-content/65">Track weapon and summon copies, then create an element grid to give teams and readiness something to evaluate.</p></div><button className="btn btn-primary" onClick={()=>void create()}>Create first grid</button></div>}
  </div>;
}
