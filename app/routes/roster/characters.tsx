import { useCallback, useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  AlertCircle,
  Heart,
  Pencil,
  Search,
  Users
} from 'lucide-react';
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  rowSortingFeature,
  rowPaginationFeature,
  tableFeatures,
  useTable,
  type ColumnFiltersState,
  type PaginationState,
  type SortingState
} from '@tanstack/react-table';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { DataTable } from '../../lib/components/data-table';
import { ElementBadge } from '../../lib/components/element-badge';
import { EntityAvatar } from '../../lib/components/entity-avatar';
import { PageHeader } from '../../lib/components/page-header';
import { ROSTER_PAGE_SIZE, RosterPagination } from '../../lib/components/roster-pagination';
import { apiFetch, resolveLoaderRequest, type ServerLoaderContext } from '../../lib/api-fetch';
import { buildWikiImageRedirectUrl } from '../../lib/wiki-sync';
import { loadCharactersData } from '../../lib/server-loader-data';

type Character = { id:number; name:string; element:string; version:string; imageFile:string | null; imageUrl:string | null; isOwned:boolean; notes:string; level:number; awakeningType:string; awakeningLevel:number; empNotes:string; ringEarringNotes:string; roleTags:string; isFavorite:boolean };
type CharacterResponse = { data: Character[]; total: number; limit: number; offset: number };

const characterTableFeatures = tableFeatures({
  columnFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel()
});
const characterColumnHelper = createColumnHelper<typeof characterTableFeatures, Character>();
const includesCharacterText = (row: any, columnId: string, filterValue: unknown) => String(row.getValue(columnId) ?? '').toLowerCase().includes(String(filterValue ?? '').trim().toLowerCase());
const matchesCharacterValue = (row: any, columnId: string, filterValue: unknown) => !filterValue || row.getValue(columnId) === filterValue;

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
    const response = await apiFetch('/api/characters?full=true', undefined, serverContext);
    if (!response.ok) throw new Error(response.status === 401 ? 'Sign in to view characters.' : 'Failed to load characters.');
    return await response.json() as CharacterResponse;
  },
  head: () => ({ meta: [{ title: 'Characters | Mikhagbf' }, { name: 'description', content: 'Manage owned Granblue Fantasy characters and progression.' }] }),
  component: CharactersPage
});

function SortIcon({ direction }: { direction: false | 'asc' | 'desc' }) {
  if (direction === 'asc') return <ArrowUp aria-hidden="true" className="size-3.5" />;
  if (direction === 'desc') return <ArrowDown aria-hidden="true" className="size-3.5" />;
  return <ArrowUpDown aria-hidden="true" className="size-3.5 opacity-60" />;
}

function CharactersPage() {
  const initial = Route.useLoaderData();
  const [characters, setCharacters] = useState(initial.data);
  const [element, setElement] = useState('All');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: ROSTER_PAGE_SIZE });
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Character | null>(null);

  const save = useCallback(async (id: number, patch: Record<string, unknown>) => {
    setError(null);
    const response = await fetch('/api/characters', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...patch }) });
    if (!response.ok) { setError('Character update failed.'); return; }
    const body = await response.json() as { data: Character };
    setCharacters((rows) => rows.map((row) => row.id === id ? body.data : row));
  }, []);

  const columns = useMemo(() => characterColumnHelper.columns([
    characterColumnHelper.accessor('name', {
      filterFn: includesCharacterText,
      header: ({ column }) => <button type="button" className="inline-flex min-h-10 items-center gap-1 rounded-md px-2 font-semibold" onClick={column.getToggleSortingHandler()} aria-label="Sort by Unit" aria-pressed={column.getIsSorted() !== false}><span>Unit</span><SortIcon direction={column.getIsSorted()} /></button>,
      cell: ({ row }) => {
        const character = row.original;
        const imgUrl = character.imageUrl ?? (character.imageFile ? buildWikiImageRedirectUrl(character.imageFile) : null);
        return <div className="flex items-center gap-3"><EntityAvatar name={character.name} src={imgUrl} /><div><div className="font-semibold">{character.name}</div>{character.roleTags && <div className="text-xs text-primary">{character.roleTags}</div>}</div></div>;
      }
    }),
    characterColumnHelper.accessor('element', {
      filterFn: matchesCharacterValue,
      header: ({ column }) => <button type="button" className="inline-flex min-h-10 items-center gap-1 rounded-md px-2 font-semibold" onClick={column.getToggleSortingHandler()} aria-label="Sort by Element" aria-pressed={column.getIsSorted() !== false}><span>Element</span><SortIcon direction={column.getIsSorted()} /></button>,
      cell: ({ getValue }) => <ElementBadge element={getValue()} />
    }),
    characterColumnHelper.accessor('version', {
      header: ({ column }) => <button type="button" className="inline-flex min-h-10 items-center gap-1 rounded-md px-2 font-semibold" onClick={column.getToggleSortingHandler()} aria-label="Sort by Version" aria-pressed={column.getIsSorted() !== false}><span>Version</span><SortIcon direction={column.getIsSorted()} /></button>,
      cell: ({ getValue }) => <span className="text-xs text-muted-foreground">{getValue()}</span>
    }),
    characterColumnHelper.accessor('level', {
      header: ({ column }) => <button type="button" className="inline-flex min-h-10 items-center gap-1 rounded-md px-2 font-semibold" onClick={column.getToggleSortingHandler()} aria-label="Sort by Level" aria-pressed={column.getIsSorted() !== false}><span>Level</span><SortIcon direction={column.getIsSorted()} /></button>,
      cell: ({ getValue }) => <span className="rounded-md bg-muted px-2 py-1 font-mono text-xs font-semibold">Lv. {getValue() || 80}</span>
    }),
    characterColumnHelper.accessor('isOwned', {
      header: 'Owned',
      filterFn: (row, columnId, filterValue) => filterValue !== true || row.getValue<boolean>(columnId),
      cell: ({ row }) => <Checkbox aria-label={`Mark ${row.original.name} as owned`} checked={row.original.isOwned} onCheckedChange={(checked) => void save(row.original.id, { is_owned: checked === true })} />
    }),
    characterColumnHelper.accessor('notes', {
      header: 'Notes',
      enableSorting: false,
      cell: ({ getValue }) => <span className="block max-w-xs truncate text-xs text-muted-foreground">{getValue() || '—'}</span>
    }),
    characterColumnHelper.display({
      id: 'action',
      header: 'Action',
      cell: ({ row }) => <Button variant="outline" size="sm" className="min-h-10" onClick={() => setEditing(row.original)}><Pencil aria-hidden="true" />Edit</Button>
    })
  ]), [save]);

  const table = useTable({
    features: characterTableFeatures,
    data: characters,
    columns,
    state: { columnFilters, sorting, pagination },
    onColumnFiltersChange: setColumnFilters,
    onSortingChange: setSorting,
    onPaginationChange: setPagination
  }, (state) => ({ columnFilters: state.columnFilters, sorting: state.sorting, pagination: state.pagination }));
  const filteredRows = table.getFilteredRowModel().rows;
  const paginatedCharacters = table.getRowModel().rows.map((row) => row.original);
  const filteredCharacters = paginatedCharacters;
  const filteredCount = filteredRows.length;
  const registryCount = characters.length;
  const ownedCount = characters.filter((character) => character.isOwned).length;
  const rosterSummary = [
    { label: 'Registry', value: registryCount, icon: Users },
    { label: 'Owned', value: ownedCount, icon: Users },
    { label: 'Favorites', value: characters.filter((character) => character.isFavorite).length, icon: Heart },
    { label: 'Filtered', value: filteredCount, icon: Search }
  ] as const;

  const updateFilter = (id: string, value: unknown) => {
    table.getColumn(id)?.setFilterValue(value);
    table.setPageIndex(0);
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow="Roster / Characters"
        title="Character Roster"
        description="Track owned units, awakening, level progression, and role notes without losing variant identity."
        actions={<span className="badge badge-outline">{filteredCount === registryCount ? `${registryCount} characters` : `${filteredCount} of ${registryCount} characters`} · {ownedCount} owned</span>}
      />

      {error && <Alert variant="destructive" role="alert"><AlertCircle className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Character roster summary">
        {rosterSummary.map(({ label, value, icon: Icon }) => <div key={label} className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-3 shadow-xs"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon aria-hidden="true" className="size-4" /></span><div className="min-w-0"><p className="truncate text-[0.65rem] uppercase tracking-wide text-muted-foreground">{label}</p><p className="text-lg font-semibold tabular-nums">{value}</p></div></div>)}
      </section>

      <section className="app-surface grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
        <label className="form-control"><span className="label-text">Search name</span><Input className="min-h-11 md:min-h-10" aria-label="Search characters" value={search} onChange={(event) => { setSearch(event.target.value); updateFilter('name', event.target.value); }} placeholder="e.g. Narmaya" /></label>
        <label className="form-control"><span className="label-text">Element</span><select aria-label="Filter characters by element" className="select min-h-11 md:min-h-10" value={element} onChange={(event) => { setElement(event.target.value); updateFilter('element', event.target.value === 'All' ? undefined : event.target.value); }}><option>All</option>{['Fire','Water','Earth','Wind','Light','Dark','Any'].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="flex min-h-11 items-center gap-3 sm:pb-1"><Checkbox checked={ownedOnly} onCheckedChange={(checked) => { const value = checked === true; setOwnedOnly(value); updateFilter('isOwned', value ? true : undefined); }} /><span className="text-sm font-medium">Owned only</span></label>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card" aria-label="Character roster">
        <div className="divide-y divide-border md:hidden">
          {filteredCharacters.map((character) => {
            const imgUrl = character.imageUrl ?? (character.imageFile ? buildWikiImageRedirectUrl(character.imageFile) : null);
            return <article key={character.id} className="p-4"><div className="flex items-start gap-3"><EntityAvatar name={character.name} src={imgUrl} /><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h2 className="truncate font-semibold">{character.name}</h2><p className="truncate text-xs text-muted-foreground">{character.version || 'Standard variant'}</p></div><Button variant="ghost" size="icon-sm" aria-label={`Edit ${character.name}`} onClick={() => setEditing(character)}><Pencil /></Button></div><div className="mt-3 flex flex-wrap items-center gap-2"><ElementBadge element={character.element} /><span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold">Lv. {character.level || 80}</span>{character.roleTags && <span className="text-xs text-primary">{character.roleTags}</span>}</div><div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3"><span className="truncate text-xs text-muted-foreground">{character.notes || 'No private notes'}</span><label className="flex shrink-0 items-center gap-2 text-xs font-medium"><Checkbox aria-label={`Mark ${character.name} as owned`} checked={character.isOwned} onCheckedChange={(checked) => void save(character.id, { is_owned: checked === true })} />Owned</label></div></div></div></article>;
          })}
        </div>
        <div className="hidden md:block">
          <DataTable table={table} ariaLabel="Character roster table" emptyMessage="No characters match the current filters." tableClassName="min-w-[760px]" />
        </div>
        {!filteredCount && <div className="border-t border-border px-5 py-10 text-center text-sm text-muted-foreground md:hidden">No characters match the current filters.</div>}
      </section>

      <RosterPagination itemLabel="characters" totalRows={filteredCount} pageIndex={pagination.pageIndex} pageSize={pagination.pageSize} onPageChange={(pageIndex) => table.setPageIndex(pageIndex)} />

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
