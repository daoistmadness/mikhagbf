import React, { useState } from 'react';
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { apiFetch, type ServerLoaderContext } from '../../lib/api-fetch';
import { PageHeader } from '../../lib/components/page-header';

type Grid = { id:number; name:string; element:string; category:string; weaponCount:number; summonCount:number; teamCount:number; highlanderReady:boolean; highlanderEnabled:boolean };
type GridResponse = { data: Grid[] };

export const Route = createFileRoute('/grids/')({
  loader: async (ctx: any): Promise<GridResponse> => { const response = await apiFetch('/api/grids', undefined, ctx); if (!response.ok) return { data: [] }; return response.json() as Promise<GridResponse>; },
  head: () => ({ meta: [{ title: 'Grids | Mikhagbf' }, { name: 'description', content: 'Build and manage weapon and summon grids by element.' }] }),
  component: GridsPage
});

function GridsPage() {
  const initial = Route.useLoaderData(); const navigate = useNavigate(); const [grids, setGrids] = useState(initial.data); const [element, setElement] = useState('Earth'); const [name, setName] = useState('Earth Grid'); const [category, setCategory] = useState(''); const [error, setError] = useState<string | null>(null);
  const create = async () => { setError(null); const response = await fetch('/api/grids', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ element, name, category }) }); if (!response.ok) { setError('Grid creation failed.'); return; } const body = await response.json() as { data: Grid }; setGrids((rows) => [...rows, body.data]); void navigate({ to:'/grids/$element', params:{ element:body.data.element }, search:{ grid_id:body.data.id } as any }); };
  return <div className="space-y-6"><PageHeader eyebrow="Planning / Grids" title="Grids" description="Multiple named grids per element for teams, raids, and farming setups." actions={<span className="badge badge-outline">{grids.length} saved</span>} />
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <section className="card bg-base-100 border border-base-200 shadow-sm"><div className="card-body grid gap-3 sm:grid-cols-4"><label className="form-control"><span className="label-text text-xs">Element</span><select className="select select-bordered select-sm" value={element} onChange={(e)=>{setElement(e.target.value);setName(`${e.target.value} Grid`);}}>{['Fire','Water','Earth','Wind','Light','Dark'].map((e)=><option key={e}>{e}</option>)}</select></label><label className="form-control"><span className="label-text text-xs">Name</span><input className="input input-bordered input-sm" value={name} onChange={(e)=>setName(e.target.value)} /></label><label className="form-control"><span className="label-text text-xs">Category</span><input className="input input-bordered input-sm" placeholder="FA, M3, Burst" value={category} onChange={(e)=>setCategory(e.target.value)} /></label><button className="btn btn-primary btn-sm self-end" onClick={()=>void create()}>Create grid</button></div></section>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{grids.map((grid)=><Link key={grid.id} to="/grids/$element" params={{element:grid.element}} search={{grid_id:grid.id} as any} className="card bg-base-100 border border-base-200 shadow-sm hover:border-primary"><div className="card-body p-5"><div className="flex justify-between gap-2"><h2 className="card-title text-base">{grid.name}</h2><span className="badge badge-outline">{grid.element}</span></div><p className="text-xs text-base-content/70">{grid.category || 'No category'} · {grid.teamCount} linked teams</p><div className="grid grid-cols-2 gap-2 text-sm"><span className="rounded bg-base-200 px-2 py-2">Weapons {grid.weaponCount}/13</span><span className="rounded bg-base-200 px-2 py-2">Summons {grid.summonCount}/8</span></div><span className={`badge ${grid.highlanderReady ? 'badge-success' : 'badge-neutral'} w-fit`}>{grid.highlanderReady ? 'Highlander ready' : 'Standard'}</span></div></Link>)}</div>
    {!grids.length && <div className="app-surface grid gap-4 p-6 sm:grid-cols-[1fr_auto] sm:items-center"><div><p className="app-eyebrow">First build</p><p className="mt-2 text-lg font-semibold">No grids yet.</p><p className="mt-1 text-sm leading-6 text-base-content/65">Track weapon and summon copies, then create an element grid to give teams and readiness something to evaluate.</p></div><button className="btn btn-primary" onClick={()=>void create()}>Create first grid</button></div>}
  </div>;
}
