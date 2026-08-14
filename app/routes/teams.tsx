import { useEffect, useRef, useState } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { CheckCircle2, Link2, Plus, ShieldCheck, Users } from 'lucide-react';
import { z } from 'zod';
import { PageHeader } from '../lib/components/page-header';
import { loadTeamsPageData } from '../lib/ssr-loader.functions';

const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;
const types = ['FA', 'Manual', 'Burst', 'OTK'] as const;
const roles = ['Standard', 'Sacrifice', 'Swap Target'] as const;
type Element = typeof elements[number];
type Character = { id: number; name: string; element: string; version: string; isOwned: boolean };
type Grid = { id: number; name: string; element: string; category: string };
type Team = { id: number; name: string; element: string; type: string; mcClass: string; mcSkills: string[]; mcNotes: string; mainhandNote: string; gridId: number; notes: string; grid: Grid | null; characters: Array<{ slotIndex: number; isEssential: boolean; slotRole: string; character: Character }> };
type Loader = { teams: { data: Team[] }; characters: { data: Character[] }; grids: { data: Grid[] } };
type TeamSearch = { element?: Element; team_id?: number };
type TeamDraft = { id?: number; name: string; element: Element; type: string; mc_class: string; mc_skills: string[]; mc_notes: string; mainhand_note: string; grid_id: number | null; notes: string; characters: Array<{ slotIndex: number; characterId: number | null; isEssential: boolean; slotRole: string }> };

const teamSearchSchema = z.object({ element: z.enum(elements).optional(), team_id: z.coerce.number().int().positive().optional() });

function validateTeamSearch(search: Record<string, unknown>): TeamSearch {
  const parsed = teamSearchSchema.safeParse(search);
  return parsed.success ? parsed.data : {};
}

async function readData<T>(response: Response, message: string): Promise<T> {
  if (!response.ok) throw new Error(message);
  const payload = await response.json().catch(() => null) as { data?: unknown } | null;
  if (!payload || typeof payload !== 'object' || !Object.prototype.hasOwnProperty.call(payload, 'data') || payload.data === undefined) throw new Error(message);
  return payload.data as T;
}

export const Route = createFileRoute('/teams')({
  validateSearch: validateTeamSearch,
  loader: (): Promise<Loader> => loadTeamsPageData(),
  head: () => ({ meta: [{ title: 'Teams | Mikhagbf' }, { name: 'description', content: 'Configure teams with linked grids, MC setup, and tactical character slots.' }] }),
  component: TeamsPage
});

function empty(element: Element, gridId: number | null): TeamDraft {
  return {
    id: undefined,
    name: `${element} FA`,
    element,
    type: 'FA',
    mc_class: '',
    mc_skills: ['', '', '', ''],
    mc_notes: '',
    mainhand_note: '',
    grid_id: gridId,
    notes: '',
    characters: Array.from({ length: 5 }, (_, slotIndex) => ({ slotIndex, characterId: null, isEssential: false, slotRole: 'Standard' }))
  };
}

function toDraft(team: Team): TeamDraft {
  const form = empty(team.element as Element, team.gridId);
  Object.assign(form, {
    id: team.id,
    name: team.name,
    type: team.type,
    mc_class: team.mcClass,
    mc_skills: [...(team.mcSkills || []), '', '', '', ''].slice(0, 4),
    mc_notes: team.mcNotes,
    mainhand_note: team.mainhandNote,
    grid_id: team.gridId,
    notes: team.notes
  });
  for (const slot of team.characters) form.characters[slot.slotIndex] = { slotIndex: slot.slotIndex, characterId: slot.character.id, isEssential: slot.isEssential, slotRole: slot.slotRole };
  return form;
}

function TeamsPage() {
  const initial = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const element = search.element ?? 'Earth';
  const [teams, setTeams] = useState(initial.teams.data);
  const [editing, setEditing] = useState<TeamDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const mutationInFlight = useRef(false);
  const appliedTeamSearch = useRef<number | undefined>(undefined);
  const hasAppliedTeamSearch = useRef(false);
  const chars = initial.characters.data.filter((character) => character.isOwned);
  const grids = initial.grids.data;

  useEffect(() => {
    if (hasAppliedTeamSearch.current && appliedTeamSearch.current === search.team_id) return;
    hasAppliedTeamSearch.current = true;
    appliedTeamSearch.current = search.team_id;
    if (!search.team_id) {
      setEditing(null);
      return;
    }
    const team = teams.find((row) => row.id === search.team_id);
    if (team) {
      setExpanded(team.id);
      setEditing(toDraft(team));
    } else {
      setEditing(null);
    }
  }, [search.team_id, teams]);

  const beginMutation = () => {
    if (mutationInFlight.current) return false;
    mutationInFlight.current = true;
    setPending(true);
    setError(null);
    setStatus(null);
    return true;
  };

  const finishMutation = () => {
    mutationInFlight.current = false;
    setPending(false);
  };

  const open = (team?: Team) => {
    setError(null);
    setStatus(null);
    if (team) {
      setExpanded(team.id);
      setEditing(toDraft(team));
      void navigate({ search: (previous) => ({ ...previous, element: team.element as Element, team_id: team.id }) });
      return;
    }
    setEditing(empty(element, grids.find((grid) => grid.element === element)?.id ?? null));
    void navigate({ search: (previous) => ({ ...previous, team_id: undefined }) });
  };

  const save = async () => {
    const draft = editing;
    if (!draft) return;
    if (!draft.name.trim()) {
      setError('Team name is required.');
      return;
    }
    if (!draft.grid_id) {
      setError('A team must link to a matching grid.');
      return;
    }
    if (!beginMutation()) return;
    try {
      const response = await fetch('/api/teams', { method: draft.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft) });
      const saved = await readData<Team>(response, 'Team could not be saved.');
      setTeams((rows) => draft.id ? rows.map((row) => row.id === draft.id ? saved : row) : [...rows, saved]);
      setEditing(null);
      setStatus('Team saved.');
    } catch {
      setError('Team could not be saved. Your current teams remain available; please retry.');
    } finally {
      finishMutation();
    }
  };

  const remove = async (team: Team) => {
    if (mutationInFlight.current || !window.confirm(`Delete ${team.name}?`)) return;
    if (!beginMutation()) return;
    try {
      const response = await fetch('/api/teams', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: team.id }) });
      await readData<{ id: number }>(response, 'Team could not be deleted.');
      setTeams((rows) => rows.filter((row) => row.id !== team.id));
      if (search.team_id === team.id) await navigate({ search: (previous) => ({ ...previous, team_id: undefined }) });
      if (expanded === team.id) setExpanded(null);
      if (editing?.id === team.id) setEditing(null);
      setStatus('Team deleted.');
    } catch {
      setError('Team could not be deleted. Your current teams remain available; please retry.');
    } finally {
      finishMutation();
    }
  };

  const chooseElement = (value: Element) => {
    setError(null);
    setStatus(null);
    void navigate({ search: (previous) => ({ ...previous, element: value, team_id: undefined }) });
    setEditing(null);
  };

  const updateCharacter = (index: number, update: Partial<TeamDraft['characters'][number]>) => setEditing((current) => current ? { ...current, characters: current.characters.map((slot, slotIndex) => slotIndex === index ? { ...slot, ...update } : slot) } : current);
  const visible = teams.filter((team) => team.element === element);
  const linked = visible.filter((team) => team.grid).length;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Planning / Teams" title="Teams" description="Compose five-slot parties around element-matched grids and explicit tactical roles." actions={<button type="button" className="btn btn-primary" disabled={pending} onClick={() => open()}><Plus className="size-4" />New team</button>} />
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {status && <div className="alert alert-success" role="status" aria-live="polite"><CheckCircle2 aria-hidden="true" className="size-4" />{status}</div>}

      <section className="grid grid-cols-3 gap-2" aria-label="Team summary">
        <div className="rounded-xl border border-border bg-card p-3"><Users className="mb-2 size-4 text-primary" aria-hidden="true" /><p className="text-[0.65rem] uppercase text-muted-foreground">{element} teams</p><p className="text-lg font-semibold">{visible.length}</p></div>
        <div className="rounded-xl border border-border bg-card p-3"><Link2 className="mb-2 size-4 text-primary" aria-hidden="true" /><p className="text-[0.65rem] uppercase text-muted-foreground">Linked grids</p><p className="text-lg font-semibold">{linked}</p></div>
        <div className="rounded-xl border border-border bg-card p-3"><ShieldCheck className="mb-2 size-4 text-primary" aria-hidden="true" /><p className="text-[0.65rem] uppercase text-muted-foreground">Complete</p><p className="text-lg font-semibold">{visible.filter((team) => team.characters.length === 5).length}</p></div>
      </section>

      <div className="app-surface flex flex-wrap gap-2 p-3" aria-label="Team element filter">
        {elements.map((value) => <button key={value} type="button" className={`btn btn-sm ${value === element ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={value === element} onClick={() => chooseElement(value)}>{value}</button>)}
      </div>

      {editing && (
        <section className="card border border-base-200 bg-base-100 shadow-sm" aria-busy={pending} aria-labelledby="team-editor-heading">
          <form className="card-body" onSubmit={(event) => { event.preventDefault(); void save(); }}>
            <h2 id="team-editor-heading" className="card-title">{editing.id ? 'Edit' : 'New'} team</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="form-control" htmlFor="team-name"><span className="label-text">Name</span><input id="team-name" required disabled={pending} className="input input-bordered input-sm" value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} /></label>
              <label className="form-control" htmlFor="team-element"><span className="label-text">Element</span><select id="team-element" disabled={pending} className="select select-bordered select-sm" value={editing.element} onChange={(event) => { const value = event.target.value as Element; setEditing({ ...editing, element: value, grid_id: grids.find((grid) => grid.element === value)?.id ?? null }); }}>{elements.map((value) => <option key={value}>{value}</option>)}</select></label>
              <label className="form-control" htmlFor="team-type"><span className="label-text">Type</span><select id="team-type" disabled={pending} className="select select-bordered select-sm" value={editing.type} onChange={(event) => setEditing({ ...editing, type: event.target.value })}>{types.map((value) => <option key={value}>{value}</option>)}</select></label>
              <label className="form-control" htmlFor="team-grid"><span className="label-text">Linked grid</span><select id="team-grid" required disabled={pending} className="select select-bordered select-sm" value={editing.grid_id ?? ''} onChange={(event) => setEditing({ ...editing, grid_id: Number(event.target.value) || null })}><option value="">Select matching grid</option>{grids.filter((grid) => grid.element === editing.element).map((grid) => <option key={grid.id} value={grid.id}>{grid.name}</option>)}</select></label>
            </div>
            <div className="grid gap-3 sm:grid-cols-5">
              <label className="form-control" htmlFor="team-mc-class"><span className="label-text">MC class</span><input id="team-mc-class" disabled={pending} className="input input-bordered input-sm" value={editing.mc_class} onChange={(event) => setEditing({ ...editing, mc_class: event.target.value })} /></label>
              {editing.mc_skills.map((skill, index) => <label key={index} className="form-control" htmlFor={`team-skill-${index}`}><span className="label-text">Skill {index + 1}</span><input id={`team-skill-${index}`} disabled={pending} className="input input-bordered input-sm" value={skill} onChange={(event) => { const skills = [...editing.mc_skills]; skills[index] = event.target.value; setEditing({ ...editing, mc_skills: skills }); }} /></label>)}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="form-control" htmlFor="team-mc-notes"><span className="label-text">MC notes</span><input id="team-mc-notes" disabled={pending} className="input input-bordered input-sm" value={editing.mc_notes} onChange={(event) => setEditing({ ...editing, mc_notes: event.target.value })} /></label>
              <label className="form-control" htmlFor="team-mainhand-note"><span className="label-text">Mainhand note</span><input id="team-mainhand-note" disabled={pending} className="input input-bordered input-sm" value={editing.mainhand_note} onChange={(event) => setEditing({ ...editing, mainhand_note: event.target.value })} /></label>
            </div>
            <div className="grid gap-3 sm:grid-cols-5" aria-label="Team character slots">
              {editing.characters.map((slot, index) => {
                const slotLabel = index < 3 ? `Front ${index + 1}` : `Back ${index - 2}`;
                return <div key={index} className="rounded border border-base-200 p-3"><h3 className="font-bold">{slotLabel}</h3><label className="form-control mt-2" htmlFor={`team-character-${index}`}><span className="label-text text-xs">Character</span><select id={`team-character-${index}`} disabled={pending} className="select select-bordered select-sm" aria-label={`Character slot ${index + 1}`} value={slot.characterId ?? ''} onChange={(event) => updateCharacter(index, { characterId: Number(event.target.value) || null })}><option value="">Empty</option>{chars.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}</select></label><label className="label cursor-pointer gap-2" htmlFor={`team-essential-${index}`}><input id={`team-essential-${index}`} disabled={pending} type="checkbox" className="checkbox checkbox-primary checkbox-sm" checked={slot.isEssential} onChange={(event) => updateCharacter(index, { isEssential: event.target.checked })} /><span className="label-text text-xs">Essential</span></label><label className="form-control" htmlFor={`team-role-${index}`}><span className="label-text text-xs">Role</span><select id={`team-role-${index}`} disabled={pending} className="select select-bordered select-xs" aria-label={`${slotLabel} role`} value={slot.slotRole} onChange={(event) => updateCharacter(index, { slotRole: event.target.value })}>{roles.map((role) => <option key={role}>{role}</option>)}</select></label></div>;
              })}
            </div>
            <label className="form-control" htmlFor="team-notes"><span className="label-text">Notes</span><textarea id="team-notes" disabled={pending} className="textarea textarea-bordered" value={editing.notes} onChange={(event) => setEditing({ ...editing, notes: event.target.value })} /></label>
            <div className="flex justify-end gap-2"><button type="button" className="btn btn-outline" disabled={pending} onClick={() => setEditing(null)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={pending}>{pending ? 'Saving…' : 'Save team'}</button></div>
          </form>
        </section>
      )}

      {visible.length === 0 && !editing && <div className="app-surface grid gap-4 p-6 sm:grid-cols-[1fr_auto] sm:items-center"><div><p className="app-eyebrow">First team</p><p className="mt-2 text-lg font-semibold">No {element} teams yet.</p><p className="mt-1 text-sm leading-6 text-base-content/65">Create a team after linking a matching grid and choosing the five tactical character slots.</p></div><button type="button" className="btn btn-primary" disabled={pending} onClick={() => open()}>Create {element} team</button></div>}

      <section className="overflow-hidden rounded-xl border border-border bg-card" aria-label={`${element} teams`}>
        <div className="divide-y divide-border">
          {visible.map((team) => {
            const detailsId = `team-details-${team.id}`;
            return <article key={team.id}><button type="button" className="w-full p-4 text-left hover:bg-muted/40" aria-expanded={expanded === team.id} aria-controls={detailsId} onClick={() => setExpanded(expanded === team.id ? null : team.id)}><div className="flex flex-wrap justify-between gap-2"><div><h2 className="font-semibold">{team.name}</h2><p className="text-xs text-base-content/70">{team.mcClass || 'No MC class'} · {team.grid?.name || 'No grid'} · {team.type}</p></div><span className={`badge ${team.grid ? 'badge-success' : 'badge-error'}`}>{team.grid ? 'Linked grid' : 'Missing grid'}</span></div></button>{expanded === team.id && <div id={detailsId} className="border-t border-border"><div className="grid gap-2 p-4 sm:grid-cols-5">{[0, 1, 2, 3, 4].map((index) => { const slot = team.characters.find((item) => item.slotIndex === index); return <div key={index} className="rounded-lg border border-border bg-muted/40 p-3 text-xs"><b>{index < 3 ? `Front ${index + 1}` : `Back ${index - 2}`}</b><p className="mt-1 truncate">{slot?.character.name || 'Empty'}</p>{slot && <p className="text-muted-foreground">{slot.isEssential ? 'Essential · ' : ''}{slot.slotRole}</p>}</div>; })}</div><div className="flex flex-wrap justify-end gap-2 border-t border-border p-3"><Link className="btn btn-outline btn-sm" to="/grids/$element" params={{ element: team.element }} search={{ grid_id: team.gridId }}>Edit grid</Link><button type="button" className="btn btn-outline btn-sm" disabled={pending} onClick={() => open(team)}>Edit team</button><button type="button" className="btn btn-error btn-outline btn-sm" disabled={pending} onClick={() => void remove(team)}>Delete</button></div></div>}</article>;
          })}
        </div>
      </section>
    </div>
  );
}
