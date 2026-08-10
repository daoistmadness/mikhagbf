import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { AlertCircle, Pencil } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ElementBadge } from '../../lib/components/element-badge';
import { EntityAvatar } from '../../lib/components/entity-avatar';
import { PageHeader } from '../../lib/components/page-header';
import { apiFetch, resolveLoaderRequest, type ServerLoaderContext } from '../../lib/api-fetch';
import { buildWikiImageRedirectUrl } from '../../lib/wiki-sync';
import { loadCharactersData } from '../../lib/server-loader-data';

type Character = { id:number; name:string; element:string; version:string; imageFile:string | null; imageUrl:string | null; isOwned:boolean; notes:string; level:number; awakeningType:string; awakeningLevel:number; empNotes:string; ringEarringNotes:string; roleTags:string; isFavorite:boolean };
type CharacterResponse = { data: Character[]; total: number; limit: number; offset: number };

export const Route = createFileRoute('/roster/characters')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }): Promise<CharacterResponse> => {
    if (resolveLoaderRequest(serverContext)) {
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

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow="Roster / Characters"
        title="Character Roster"
        description="Track owned units, awakening, level progression, and role notes without losing variant identity."
        actions={<span className="badge badge-outline">{visible.length} shown · {characters.filter((character) => character.isOwned).length} owned</span>}
      />

      {error && <Alert variant="destructive" role="alert"><AlertCircle className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      <section className="app-surface grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
        <label className="form-control"><span className="label-text">Search name</span><Input aria-label="Search characters" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="e.g. Narmaya" /></label>
        <label className="form-control"><span className="label-text">Element</span><select aria-label="Filter characters by element" className="select" value={element} onChange={(event) => setElement(event.target.value)}><option>All</option>{['Fire','Water','Earth','Wind','Light','Dark','Any'].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="flex min-h-9 items-center gap-3 sm:pb-1"><Checkbox checked={ownedOnly} onCheckedChange={(checked) => setOwnedOnly(checked === true)} /><span className="text-sm font-medium">Owned only</span></label>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card/70" aria-label="Character roster table">
        <div className="overflow-x-auto">
          <table className="table min-w-[760px]">
            <thead><tr className="border-b border-border bg-muted/40"><th>Unit</th><th>Element</th><th>Version</th><th>Level</th><th>Owned</th><th>Notes</th><th className="text-right">Action</th></tr></thead>
            <tbody>
              {visible.map((character) => {
                const imgUrl = character.imageUrl ?? (character.imageFile ? buildWikiImageRedirectUrl(character.imageFile) : null);
                return <tr key={character.id}>
                  <td><div className="flex items-center gap-3"><EntityAvatar name={character.name} src={imgUrl} /><div><div className="font-semibold">{character.name}</div>{character.roleTags && <div className="text-xs text-primary">{character.roleTags}</div>}</div></div></td>
                  <td><ElementBadge element={character.element} /></td>
                  <td className="text-xs text-muted-foreground">{character.version}</td>
                  <td><span className="rounded-md bg-muted px-2 py-1 font-mono text-xs font-semibold">Lv. {character.level || 80}</span></td>
                  <td><Checkbox aria-label={`Mark ${character.name} as owned`} checked={character.isOwned} onCheckedChange={(checked) => void save(character.id, { is_owned: checked === true })} /></td>
                  <td className="max-w-xs truncate text-xs text-muted-foreground">{character.notes || '—'}</td>
                  <td className="text-right"><Button variant="outline" size="sm" onClick={() => setEditing(character)}><Pencil />Edit</Button></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        {!visible.length && <div className="border-t border-border px-5 py-10 text-center text-sm text-muted-foreground">No characters match the current filters.</div>}
      </section>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => { if (!open) setEditing(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit {editing?.name}</DialogTitle><DialogDescription>Update the private progression notes for this registry variant.</DialogDescription></DialogHeader>
          {editing && <div className="space-y-4"><label className="form-control"><Label htmlFor="character-notes">Notes</Label><Textarea id="character-notes" value={editing.notes ?? ''} onChange={(event) => setEditing({ ...editing, notes: event.target.value })} /></label><label className="form-control"><Label htmlFor="character-level">Level</Label><Input id="character-level" type="number" min="0" value={editing.level} onChange={(event) => setEditing({ ...editing, level: Number(event.target.value) })} /></label></div>}
          <DialogFooter><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={() => { if (!editing) return; void save(editing.id, { notes: editing.notes, level: editing.level, awakening_type: editing.awakeningType, awakening_level: editing.awakeningLevel, emp_notes: editing.empNotes, ring_earring_notes: editing.ringEarringNotes, role_tags: editing.roleTags, is_favorite: editing.isFavorite }); setEditing(null); }}>Save changes</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
