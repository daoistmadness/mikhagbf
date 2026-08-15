import { useEffect, useRef, useState, useMemo } from 'react';
import { createFileRoute, Link, useNavigate, useRouter } from '@tanstack/react-router';
import { z } from 'zod';
import { ArrowLeft, CheckCircle2, Save, ShieldCheck, Sparkles, Swords } from 'lucide-react';
import { loadGridBuilderData, loadGridBuilderInventory } from '../../lib/grid.functions';
import { findGridSlot } from '../../lib/grid-slot';

type Copy = { id: number; stars: number; quantity: number; transcendenceLevel: number };
type Item = { id: number; name: string; element: string; copies: Copy[]; isHighlanderEligible?: boolean };
type Slot = { slotIndex: number; stars: number; transcendenceLevel: number; augmentation?: string | null; weaponCopyId?: number | null; summonCopyId?: number | null; keySkill2?: string | null; keySkill3?: string | null; weapon?: { id: number; name: string }; summon?: { id: number; name: string } };
type GridDetail = { grid: { id: number; name: string; element: string; category: string; highlanderEnabled: boolean; highlanderReason: string | null }; weapons: { mainhand: Slot[]; basic: Slot[]; extra: Slot[] }; summons: { main: Slot[]; friend: Slot[]; sub: Slot[]; sub_aura: Slot[] } };
type Summary = { id: number; name: string; element: string; category: string; highlanderEnabled: boolean; highlanderReason: string | null };
type LoaderData = { grids: { data: Summary[] }; weapons: { data: Item[] }; summons: { data: Item[] }; detail: { data: GridDetail | null } };
type GridSearch = { grid_id?: number };
type SkillName = 'keySkill2' | 'keySkill3';

const gridSearchSchema = z.object({ grid_id: z.coerce.number().int().positive().optional() });

function validateGridSearch(search: Record<string, unknown>): GridSearch {
  const parsed = gridSearchSchema.safeParse(search);
  return parsed.success ? parsed.data : {};
}

async function readData<T>(response: Response, message: string): Promise<T> {
  if (!response.ok) throw new Error(message);
  const payload = await response.json().catch(() => null) as { data?: unknown } | null;
  if (!payload || typeof payload !== 'object' || !Object.prototype.hasOwnProperty.call(payload, 'data')) throw new Error(message);
  return payload.data as T;
}

export const Route = createFileRoute('/grids/$element')({
  validateSearch: validateGridSearch,
  loaderDeps: ({ search }) => ({ gridId: search.grid_id }),
  loader: async (ctx): Promise<LoaderData> => {
    const [gridData, inventory] = await Promise.all([
      loadGridBuilderData({ data: { element: ctx.params.element, gridId: ctx.deps.gridId } }),
      loadGridBuilderInventory()
    ]);
    return { grids: gridData.grids, weapons: { data: inventory.weapons.data }, summons: { data: inventory.summons.data }, detail: gridData.detail };
  },
  head: ({ params }) => ({ meta: [{ title: `${params.element} Grid | Mikhagbf` }, { name: 'description', content: `Build your ${params.element} weapon and summon grid.` }] }),
  component: GridBuilderPage
});

function optionValue(item: Item, copy: Copy) { return `${item.id}-${copy.id}`; }

function GridBuilderPage() {
  const { element } = Route.useParams();
  const search = Route.useSearch();
  const data = Route.useLoaderData();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const detail = data.detail.data;
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mutationInFlight = useRef(false);
  const weaponsById = useMemo(() => new Map(data.weapons.data.map((w) => [w.id, w])), [data.weapons.data]);
  const summonsById = useMemo(() => new Map(data.summons.data.map((s) => [s.id, s])), [data.summons.data]);
  const detailKey = `${element}:${detail?.grid.id ?? 'none'}`;
  const lastDetailKey = useRef(detailKey);
  const [name, setName] = useState(detail?.grid.name ?? `${element} Grid`);
  const [category, setCategory] = useState(detail?.grid.category ?? '');
  const [highlander, setHighlander] = useState(detail?.grid.highlanderEnabled ?? false);
  const [reason, setReason] = useState(detail?.grid.highlanderReason ?? '');
  const [skillDrafts, setSkillDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (lastDetailKey.current === detailKey) return;
    lastDetailKey.current = detailKey;
    setName(detail?.grid.name ?? `${element} Grid`);
    setCategory(detail?.grid.category ?? '');
    setHighlander(detail?.grid.highlanderEnabled ?? false);
    setReason(detail?.grid.highlanderReason ?? '');
    setSkillDrafts({});
    setStatus(null);
  }, [detail, detailKey, element]);

  const beginMutation = () => {
    if (mutationInFlight.current) return false;
    mutationInFlight.current = true;
    setBusy(true);
    setError(null);
    setStatus(null);
    return true;
  };

  const finishMutation = () => {
    mutationInFlight.current = false;
    setBusy(false);
  };

  const saveMeta = async () => {
    if (!detail) return;
    if (!name.trim()) {
      setError('Grid name is required.');
      return;
    }
    if (!beginMutation()) return;
    try {
      const response = await fetch(`/api/grids/${element}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: detail.grid.id, name, category, highlanderEnabled: highlander, highlanderReason: reason }) });
      await readData(response, 'Grid details could not be saved.');
      await router.invalidate({ sync: true });
      setStatus('Grid details saved.');
    } catch {
      setError('Grid details could not be saved. Your current grid remains available; please retry.');
    } finally {
      finishMutation();
    }
  };

  const currentWeaponSlots = () => !detail ? [] : (['mainhand', 'basic', 'extra'] as const).flatMap((slotType) => detail.weapons[slotType].flatMap((slot) => slot.weapon ? [{ slotType, slotIndex: slot.slotIndex, weaponId: slot.weapon.id, weaponCopyId: slot.weaponCopyId ?? null, stars: slot.stars, transcendenceLevel: slot.transcendenceLevel, augmentation: slot.augmentation ?? null, keySkill2: slot.keySkill2 ?? null, keySkill3: slot.keySkill3 ?? null }] : []));
  const currentSummonSlots = () => !detail ? [] : (['main', 'friend', 'sub', 'sub_aura'] as const).flatMap((slotType) => detail.summons[slotType].flatMap((slot) => slot.summon ? [{ slotType, slotIndex: slot.slotIndex, summonId: slot.summon.id, summonCopyId: slot.summonCopyId ?? null, stars: slot.stars, transcendenceLevel: slot.transcendenceLevel }] : []));

  const saveSlot = async (slotType: string, slotIndex: number, value: string, kind: 'weapon' | 'summon', skills: { keySkill2?: string | null; keySkill3?: string | null } = {}) => {
    if (!detail) {
      setError('Create a grid before assigning slots.');
      return false;
    }
    if (mutationInFlight.current) return false;
    const [itemId, copyId] = value ? value.split('-').map(Number) : [null, null];
    const item = kind === 'weapon' ? weaponsById.get(itemId as number) : summonsById.get(itemId as number);
    const copy = item?.copies.find((x) => x.id === copyId);
    if (value && (!item || !copy)) {
      setError('Slot reference is no longer available.');
      return false;
    }
    if (!beginMutation()) return false;
    try {
      const weaponSlots = (kind === 'weapon' ? currentWeaponSlots().filter((slot) => slot.slotType !== slotType || slot.slotIndex !== slotIndex) : currentWeaponSlots());
      const summonSlots = (kind === 'summon' ? currentSummonSlots().filter((slot) => slot.slotType !== slotType || slot.slotIndex !== slotIndex) : currentSummonSlots());
      if (value && kind === 'weapon' && item && copy) weaponSlots.push({ slotType: slotType as 'mainhand' | 'basic' | 'extra', slotIndex, weaponId: item.id, weaponCopyId: copy.id, stars: copy.stars, transcendenceLevel: copy.transcendenceLevel, augmentation: null, keySkill2: skills.keySkill2 ?? null, keySkill3: skills.keySkill3 ?? null });
      if (value && kind === 'summon' && item && copy) summonSlots.push({ slotType: slotType as 'main' | 'friend' | 'sub' | 'sub_aura', slotIndex, summonId: item.id, summonCopyId: copy.id, stars: copy.stars, transcendenceLevel: copy.transcendenceLevel });
      const response = await fetch(`/api/grids/${element}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gridId: detail.grid.id, weaponSlots, summonSlots }) });
      await readData(response, 'Slot update failed.');
      await router.invalidate({ sync: true });
      setStatus('Grid slot saved.');
      return true;
    } catch {
      setError('Slot update failed. Your current grid remains available; please retry.');
      return false;
    } finally {
      finishMutation();
    }
  };

  const clearSlot = (slotType: string, slotIndex: number, kind: 'weapon' | 'summon') => void saveSlot(slotType, slotIndex, '', kind);
  const selectGrid = (id: string) => {
    if (id && !busy) void navigate({ search: (previous) => ({ ...previous, grid_id: Number(id) }) });
  };
  const skillKey = (slotType: string, slotIndex: number, skill: SkillName) => `${slotType}-${slotIndex}-${skill}`;
  const skillValue = (slotType: string, slotIndex: number, skill: SkillName, fallback: string | null | undefined) => skillDrafts[skillKey(slotType, slotIndex, skill)] ?? fallback ?? '';
  const updateSkillDraft = (slotType: string, slotIndex: number, skill: SkillName, value: string) => setSkillDrafts((drafts) => ({ ...drafts, [skillKey(slotType, slotIndex, skill)]: value }));
  const commitSkills = async (slotType: 'basic' | 'extra', slotIndex: number, slot: Slot) => {
    if (!slot.weapon) return;
    const value = `${slot.weapon.id}-${slot.weaponCopyId ?? ''}`;
    const saved = await saveSlot(slotType, slotIndex, value, 'weapon', {
      keySkill2: skillValue(slotType, slotIndex, 'keySkill2', slot.keySkill2),
      keySkill3: skillValue(slotType, slotIndex, 'keySkill3', slot.keySkill3)
    });
    if (saved) {
      setSkillDrafts((drafts) => {
        const next = { ...drafts };
        delete next[skillKey(slotType, slotIndex, 'keySkill2')];
        delete next[skillKey(slotType, slotIndex, 'keySkill3')];
        return next;
      });
    }
  };

  const weaponOptions = data.weapons.data.flatMap((item) => item.copies.map((copy) => ({ value: optionValue(item, copy), label: `${item.name} (${copy.stars}★${copy.transcendenceLevel ? ` · Trans ${copy.transcendenceLevel}` : ''})` })));
  const summonOptions = data.summons.data.flatMap((item) => item.copies.map((copy) => ({ value: optionValue(item, copy), label: `${item.name} (${copy.stars}★${copy.transcendenceLevel ? ` · Trans ${copy.transcendenceLevel}` : ''})` })));
  const renderWeapon = (slotType: 'mainhand' | 'basic' | 'extra', slotIndex: number, slot: Slot | undefined) => {
    const heading = slotType === 'mainhand' ? 'Mainhand' : `${slotType === 'basic' ? 'Basic' : 'Extra'} ${slotIndex + 1}`;
    const selectId = `weapon-${slotType}-${slotIndex}`;
    return <div key={`${slotType}-${slotIndex}`} className="grid-slot-card rounded-lg border bg-base-100 p-3"><h3 className="font-bold" id={`${selectId}-heading`}>{heading}</h3><label className="sr-only" htmlFor={selectId}>{`${heading} weapon slot`}</label><select id={selectId} aria-labelledby={`${selectId}-heading`} className="select select-bordered select-sm mt-2 min-h-11 sm:min-h-10" disabled={busy} value={slot?.weapon ? `${slot.weapon.id}-${slot.weaponCopyId ?? ''}` : ''} onChange={(event) => void saveSlot(slotType, slotIndex, event.target.value, 'weapon')}><option value="">Empty</option>{weaponOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{slot && <div className="mt-2 space-y-2"><p className="text-sm text-base-content/80">{slot.weapon?.name ?? 'Weapon'} · {slot.stars}★ · Trans {slot.transcendenceLevel}</p>{slotType !== 'mainhand' && <div className="grid gap-2 sm:grid-cols-2"><label className="form-control"><span className="label-text text-xs">Key skill 2</span><input id={`${selectId}-key-skill-2`} disabled={busy} className="grid-skill-input input input-bordered input-sm" aria-describedby={`${selectId}-skill-hint`} value={skillValue(slotType, slotIndex, 'keySkill2', slot.keySkill2)} onChange={(event) => updateSkillDraft(slotType, slotIndex, 'keySkill2', event.target.value)} onBlur={() => void commitSkills(slotType, slotIndex, slot)} /></label><label className="form-control"><span className="label-text text-xs">Key skill 3</span><input id={`${selectId}-key-skill-3`} disabled={busy} className="grid-skill-input input input-bordered input-sm" aria-describedby={`${selectId}-skill-hint`} value={skillValue(slotType, slotIndex, 'keySkill3', slot.keySkill3)} onChange={(event) => updateSkillDraft(slotType, slotIndex, 'keySkill3', event.target.value)} onBlur={() => void commitSkills(slotType, slotIndex, slot)} /></label><span id={`${selectId}-skill-hint`} className="sr-only">Saved when leaving the field.</span></div>}<button type="button" disabled={busy} className="btn btn-outline btn-xs grid-clear-action" aria-label={`Clear ${slotType} weapon slot ${slotIndex + 1}`} onClick={() => clearSlot(slotType, slotIndex, 'weapon')}>Clear</button></div>}</div>;
  };
  const renderSummon = (slotType: 'main' | 'friend' | 'sub' | 'sub_aura', slotIndex: number, slot: Slot | undefined) => {
    const heading = slotType === 'sub_aura' ? `Sub Aura ${slotIndex + 1}` : `${slotType[0].toUpperCase() + slotType.slice(1)}${slotType === 'sub' ? ` ${slotIndex + 1}` : ''}`;
    const selectId = `summon-${slotType}-${slotIndex}`;
    return <div key={`${slotType}-${slotIndex}`} className="grid-slot-card rounded-lg border bg-base-100 p-3"><h3 className="font-bold" id={`${selectId}-heading`}>{heading}</h3><label className="sr-only" htmlFor={selectId}>{`${heading} summon slot`}</label><select id={selectId} aria-labelledby={`${selectId}-heading`} className="select select-bordered select-sm mt-2 min-h-11 sm:min-h-10" disabled={busy} value={slot?.summon ? `${slot.summon.id}-${slot.summonCopyId ?? ''}` : ''} onChange={(event) => void saveSlot(slotType, slotIndex, event.target.value, 'summon')}><option value="">Empty</option>{summonOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{slot && <div className="mt-2 space-y-2"><p className="text-sm text-base-content/80">{slot.summon?.name ?? 'Summon'} · {slot.stars}★ · Trans {slot.transcendenceLevel}</p><button type="button" disabled={busy} className="btn btn-outline btn-xs grid-clear-action" aria-label={`Clear ${slotType} summon slot ${slotIndex + 1}`} onClick={() => clearSlot(slotType, slotIndex, 'summon')}>Clear</button></div>}</div>;
  };

  if (!detail) return <div className="space-y-4"><header><h1 className="text-2xl font-bold">{element} Grid Builder</h1><p className="text-sm text-base-content/70">No grid exists yet. Create one from the grids list.</p></header><Link className="btn btn-primary" to="/grids">Back to grids</Link></div>;
  const weapons = detail.weapons;
  const summons = detail.summons;
  const highlanderRows = [...weapons.basic, ...weapons.extra];
  const duplicates = highlanderRows.map((slot) => slot.weapon?.name).filter(Boolean).filter((name, index, names) => names.indexOf(name) !== index);
  const eligible = highlanderRows.every((slot) => {
    if (!slot.weapon?.id) return true;
    return weaponsById.get(slot.weapon.id)?.isHighlanderEligible !== false;
  });
  const hlReady = highlanderRows.length > 0 && duplicates.length === 0 && eligible;
  const weaponCount = [...weapons.mainhand, ...weapons.basic, ...weapons.extra].filter((slot) => slot.weapon).length;
  const summonCount = [...summons.main, ...summons.friend, ...summons.sub, ...summons.sub_aura].filter((slot) => slot.summon).length;
  return <div className="space-y-6"><div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-5"><div><div className="breadcrumbs text-sm"><ul><li><Link to="/grids">Grids</Link></li><li>{element}</li></ul></div><h1 className="mt-2 text-2xl font-bold">{element} Grid Builder</h1><p className="text-sm text-base-content/70">Keep mainhand, basic, extra, and summon roles explicit while composing the loadout.</p></div><Link className="btn btn-outline btn-sm" to="/grids"><ArrowLeft className="size-4" />All grids</Link></div>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {status && <div className="alert alert-success" role="status" aria-live="polite"><CheckCircle2 aria-hidden="true" className="size-4" />{status}</div>}
    <section className="grid grid-cols-3 gap-2" aria-label="Grid slot summary"><div className="rounded-xl border border-border bg-card p-3"><Swords className="mb-2 size-4 text-primary" aria-hidden="true" /><p className="text-[0.65rem] uppercase text-muted-foreground">Weapons</p><p className="text-lg font-semibold">{weaponCount}/13</p></div><div className="rounded-xl border border-border bg-card p-3"><Sparkles className="mb-2 size-4 text-primary" aria-hidden="true" /><p className="text-[0.65rem] uppercase text-muted-foreground">Summons</p><p className="text-lg font-semibold">{summonCount}/8</p></div><div className="rounded-xl border border-border bg-card p-3"><ShieldCheck className="mb-2 size-4 text-primary" aria-hidden="true" /><p className="text-[0.65rem] uppercase text-muted-foreground">Highlander</p><p className="truncate text-sm font-semibold">{highlander ? (hlReady ? 'Ready' : 'Review') : 'Off'}</p></div></section>
    <section className="app-surface p-4" aria-labelledby="grid-details-heading"><h2 id="grid-details-heading" className="sr-only">Grid details</h2><form className="grid gap-3 sm:grid-cols-5" onSubmit={(event) => { event.preventDefault(); void saveMeta(); }}><label className="form-control"><span className="label-text text-xs">Selected grid</span><select aria-label="Selected grid" className="select select-bordered select-sm" value={search.grid_id ?? detail.grid.id} disabled={busy} onChange={(event) => selectGrid(event.target.value)}>{data.grids.data.map((grid) => <option key={grid.id} value={grid.id}>{grid.name}</option>)}</select></label><label className="form-control"><span className="label-text text-xs">Name</span><input id="grid-name" disabled={busy} className="input input-bordered input-sm" value={name} onChange={(event) => setName(event.target.value)} /></label><label className="form-control"><span className="label-text text-xs">Category</span><input id="grid-category" disabled={busy} className="input input-bordered input-sm" value={category} onChange={(event) => setCategory(event.target.value)} /></label><label className="label cursor-pointer gap-2 self-end" htmlFor="grid-highlander"><input id="grid-highlander" disabled={busy} type="checkbox" className="checkbox checkbox-primary" checked={highlander} onChange={(event) => setHighlander(event.target.checked)} /><span className="label-text">Highlander</span></label><button type="submit" className="btn btn-primary btn-sm self-end" disabled={busy}><Save className="size-4" />{busy ? 'Saving…' : 'Save details'}</button></form>{highlander && <div className="mt-4 border-t border-border pt-4"><label className="form-control" htmlFor="grid-highlander-reason"><span className="label-text text-xs">Highlander reason</span><input id="grid-highlander-reason" disabled={busy} className="input input-bordered input-sm" value={reason} onChange={(event) => setReason(event.target.value)} /></label><div className={`alert mt-3 ${hlReady ? 'alert-success' : 'alert-warning'}`} role="status">{hlReady ? 'Highlander ready: basic and extra weapon names are unique and eligible.' : `Highlander needs attention. Duplicates: ${duplicates.join(', ') || 'none'}; mainhand is excluded.`}</div></div>}</section>
    <section className="rounded-xl border border-border bg-card" aria-labelledby="grid-weapons-heading"><div className="border-b border-border p-4"><h2 id="grid-weapons-heading" className="text-lg font-bold">Weapons</h2><p className="text-xs text-muted-foreground">Mainhand is distinct; Highlander checks only basic and extra slots.</p></div><div className="grid gap-3 p-4 lg:grid-cols-3">{[...Array(1)].map((_, index) => renderWeapon('mainhand', index, weapons.mainhand[index]))}{[...Array(9)].map((_, index) => renderWeapon('basic', index, findGridSlot(weapons.basic, index)))}{[...Array(3)].map((_, index) => renderWeapon('extra', index, findGridSlot(weapons.extra, index)))}</div></section>
    <section className="rounded-xl border border-border bg-card" aria-labelledby="grid-summons-heading"><div className="border-b border-border p-4"><h2 id="grid-summons-heading" className="text-lg font-bold">Summons</h2><p className="text-xs text-muted-foreground">Main, friend, sub, and sub-aura roles remain separate.</p></div><div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">{renderSummon('main', 0, summons.main[0])}{renderSummon('friend', 0, summons.friend[0])}{[...Array(4)].map((_, index) => renderSummon('sub', index, findGridSlot(summons.sub, index)))}{[...Array(2)].map((_, index) => renderSummon('sub_aura', index, findGridSlot(summons.sub_aura, index)))}</div></section>
  </div>;
}
