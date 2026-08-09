import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { apiFetch, extractRequestFromContext, type ServerLoaderContext } from '../../lib/api-fetch';
import { buildWikiImageRedirectUrl } from '../../lib/wiki-sync';
import { loadCharactersData } from '../../lib/server-loader-data';

type Character = { id:number; name:string; element:string; version:string; imageFile:string | null; imageUrl:string | null; isOwned:boolean; notes:string; level:number; awakeningType:string; awakeningLevel:number; empNotes:string; ringEarringNotes:string; roleTags:string; isFavorite:boolean };
type CharacterResponse = { data: Character[]; total: number; limit: number; offset: number };

export const Route = createFileRoute('/roster/characters')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }): Promise<CharacterResponse> => {
    if (extractRequestFromContext(serverContext)) {
      try {
        const data = await loadCharactersData();
        if (!data) throw new Error('Sign in to view characters.');
        return data as CharacterResponse;
      } catch (error) {
        console.error('[characters] SSR data load failed', error);
        throw new Error('Failed to load characters.');
      }
    }
    const response = await apiFetch('/api/characters?limit=100&offset=0', undefined, serverContext);
    if (!response.ok) throw new Error(response.status === 401 ? 'Sign in to view characters.' : 'Failed to load characters.');
    return await response.json() as CharacterResponse;
  },
  head: () => ({ meta: [{ title: 'Characters | Mikhagbf' }, { name: 'description', content: 'Manage owned Granblue Fantasy characters and progression.' }] }),
  component: CharactersPage
});

function CharactersPage() {
  const initial = Route.useLoaderData();
  const [characters, setCharacters] = useState(initial.data);
  const [element, setElement] = useState('All');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Character | null>(null);
  const visible = characters.filter((character) => (element === 'All' || character.element === element) && (!ownedOnly || character.isOwned) && character.name.toLowerCase().includes(search.toLowerCase()));
  const save = async (id: number, patch: Record<string, unknown>) => {
    setError(null);
    const response = await fetch('/api/characters', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...patch }) });
    if (!response.ok) { setError('Character update failed.'); return; }
    const body = await response.json() as { data: Character };
    setCharacters((rows) => rows.map((row) => row.id === id ? body.data : row));
  };
  return <div className="space-y-6">
    <header className="border-b border-base-300 pb-4">
      <h1 className="text-3xl font-extrabold tracking-tight text-base-content">Character Roster</h1>
      <p className="text-sm text-base-content/70 mt-1">Track owned units, awakening, level progression, and role notes.</p>
    </header>
    {error && <div className="alert alert-error shadow-sm" role="alert">{error}</div>}
    <div className="card bg-base-200/50 border border-base-300 p-4 shadow-sm grid gap-4 sm:grid-cols-3">
      <label className="form-control"><span className="label-text text-xs font-medium text-base-content/70">Search name</span><input aria-label="Search characters" className="input input-bordered input-sm bg-base-100" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="e.g. Narmaya" /></label>
      <label className="form-control"><span className="label-text text-xs font-medium text-base-content/70">Element</span><select aria-label="Filter characters by element" className="select select-bordered select-sm bg-base-100" value={element} onChange={(event) => setElement(event.target.value)}><option>All</option>{['Fire','Water','Earth','Wind','Light','Dark','Any'].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="label cursor-pointer justify-start gap-3 self-end pb-1"><input type="checkbox" className="checkbox checkbox-primary" checked={ownedOnly} onChange={(event) => setOwnedOnly(event.target.checked)} /><span className="label-text font-medium">Owned only</span></label>
    </div>
    <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-200/30 shadow-md">
      <table className="table table-zebra">
        <thead>
          <tr className="border-b border-base-300 bg-base-300/40 text-xs font-bold uppercase tracking-wider text-base-content/70">
            <th>Unit</th>
            <th>Element</th>
            <th>Version</th>
            <th>Level</th>
            <th>Owned</th>
            <th>Notes</th>
            <th className="text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((character) => {
            const elClass = character.element ? `element-badge-${character.element.toLowerCase()}` : '';
            const imgUrl = character.imageUrl ?? (character.imageFile ? buildWikiImageRedirectUrl(character.imageFile) : null);
            return (
              <tr key={character.id} className="hover:bg-base-200/60 transition-colors">
                <td>
                  <div className="flex items-center gap-3">
                    <div className="avatar placeholder">
                      <div className="w-10 h-10 rounded-lg bg-base-300 border border-base-300 flex items-center justify-center overflow-hidden shrink-0">
                        {imgUrl && <img src={imgUrl} alt={character.name} className="object-cover w-full h-full" onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }} />}
                        <span className="text-xs font-bold text-base-content/60">{character.name.charAt(0)}</span>
                      </div>
                    </div>
                    <div>
                      <div className="font-bold text-base-content">{character.name}</div>
                      {character.roleTags && <div className="text-xs text-primary font-medium">{character.roleTags}</div>}
                    </div>
                  </div>
                </td>
                <td>
                  <span className={`badge badge-sm font-semibold border ${elClass || 'badge-outline'}`}>
                    {character.element}
                  </span>
                </td>
                <td><span className="text-xs font-medium text-base-content/80">{character.version}</span></td>
                <td>
                  <span className="text-xs font-mono bg-base-300/60 px-2 py-0.5 rounded text-base-content/90 font-semibold">
                    Lv. {character.level || 80}
                  </span>
                </td>
                <td>
                  <input type="checkbox" className="checkbox checkbox-primary checkbox-sm" aria-label={`Mark ${character.name} as owned`} checked={character.isOwned} onChange={(event) => void save(character.id, { is_owned: event.target.checked })} />
                </td>
                <td className="max-w-xs truncate text-xs text-base-content/70">{character.notes || '—'}</td>
                <td className="text-right">
                  <button className="btn btn-outline btn-xs btn-primary" onClick={() => setEditing(character)}>Edit</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    {editing && <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="edit-character-title"><div className="modal-box bg-base-200 border border-base-300"><h2 id="edit-character-title" className="font-bold text-lg text-base-content">Edit {editing.name}</h2><label className="form-control mt-4"><span className="label-text">Notes</span><textarea className="textarea textarea-bordered bg-base-100" value={editing.notes ?? ''} onChange={(event) => setEditing({ ...editing, notes: event.target.value })} /></label><label className="form-control mt-3"><span className="label-text">Level</span><input className="input input-bordered bg-base-100" type="number" min="0" value={editing.level} onChange={(event) => setEditing({ ...editing, level: Number(event.target.value) })} /></label><div className="modal-action"><button className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button><button className="btn btn-primary" onClick={() => { void save(editing.id, { notes: editing.notes, level: editing.level, awakening_type: editing.awakeningType, awakening_level: editing.awakeningLevel, emp_notes: editing.empNotes, ring_earring_notes: editing.ringEarringNotes, role_tags: editing.roleTags, is_favorite: editing.isFavorite }); setEditing(null); }}>Save</button></div></div></div>}
  </div>;
}
