import { useCallback, useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Database,
  PackageOpen,
  Search,
  Star,
  Wrench
} from 'lucide-react';
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnFiltersState,
  type PaginationState,
  type SortingState
} from '@tanstack/react-table';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { DataTable } from '../../lib/components/data-table';
import { ElementBadge } from '../../lib/components/element-badge';
import { EntityAvatar } from '../../lib/components/entity-avatar';
import { InventoryCopyEditor, type InventoryCopy, type InventoryCopyEditorValues } from '../../lib/components/inventory-copy-editor';
import { PageHeader } from '../../lib/components/page-header';
import { ROSTER_PAGE_SIZE, RosterPagination } from '../../lib/components/roster-pagination';
import { buildWikiImageRedirectUrl } from '../../lib/wiki-sync';
import { loadSummonsPageData } from '../../lib/ssr-loader.functions';

type Copy = InventoryCopy & { subAuraRelevance: boolean };
type Summon = { id: number; name: string; element: string; series: string; imageFile: string | null; imageUrl: string | null; isOwned: boolean; totalCopies: number; copies: Copy[] };
type ResponseShape = { data: Summon[]; total: number; limit: number; offset: number };

const summonSeries = ['Omega', 'Primal', 'Dark Opus', 'Ultima', 'Bahamut', 'Arcarum', 'Providence', 'Event', 'Other'];
const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'];
const summonTableFeatures = tableFeatures({
  columnFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel()
});
const summonColumnHelper = createColumnHelper<typeof summonTableFeatures, Summon>();

export const Route = createFileRoute('/roster/summons')({
  loader: (): Promise<ResponseShape> => loadSummonsPageData(),
  head: () => ({ meta: [{ title: 'Summons | Mikhagbf' }, { name: 'description', content: 'Manage summon copies, transcendence, sub-aura relevance, and notes.' }] }),
  component: SummonsPage
});

function SortIcon({ direction }: { direction: false | 'asc' | 'desc' }) {
  if (direction === 'asc') return <ArrowUp aria-hidden="true" className="size-3.5" />;
  if (direction === 'desc') return <ArrowDown aria-hidden="true" className="size-3.5" />;
  return <ArrowUpDown aria-hidden="true" className="size-3.5 opacity-60" />;
}

const includesText = (row: any, columnId: string, filterValue: unknown) => String(row.getValue(columnId) ?? '').toLowerCase().includes(String(filterValue ?? '').trim().toLowerCase());
const matchesValue = (row: any, columnId: string, filterValue: unknown) => !filterValue || filterValue === 'All' || row.getValue(columnId) === filterValue;
const matchesOwned = (row: any, columnId: string, filterValue: unknown) => filterValue !== true || Number(row.getValue(columnId)) > 0;

function imageUrl(summon: Summon) {
  return summon.imageUrl ?? (summon.imageFile ? buildWikiImageRedirectUrl(summon.imageFile) : null);
}

function editorValues(): InventoryCopyEditorValues {
  return { quantity: 1, transcendenceLevel: 0, notes: '', plusMarks: 0, skillLevel: 1, axSkills: '', isFavorite: false, subAuraRelevance: false };
}

function SummonCopyPanel({ summon, fieldScope, onSave, onQuickAdd, onRemove }: { summon: Summon; fieldScope: string; onSave: (stars: number, values: InventoryCopyEditorValues) => Promise<Copy>; onQuickAdd: (stars: number) => Promise<void>; onRemove: (stars: number) => Promise<void> }) {
  return (
    <div className="space-y-4 bg-background/20">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
        <div><p className="app-eyebrow">Copy state</p><p className="mt-1 text-sm text-muted-foreground">Add a star level or edit an owned copy. Registry metadata stays read-only.</p></div>
        <div className="flex flex-wrap gap-2" aria-label={`Quick add ${summon.name} copies`}>
          {[0, 1, 2, 3, 4, 5].map((stars) => <Button key={stars} type="button" size="sm" variant="outline" onClick={() => void onQuickAdd(stars)}><Star aria-hidden="true" />{stars}★</Button>)}
        </div>
      </div>
      {summon.copies.length > 0 ? summon.copies.map((copy) => <InventoryCopyEditor key={copy.id} kind="summon" entityName={summon.name} copy={copy} fieldScope={fieldScope} onSave={(values) => onSave(copy.stars, values)} onRemove={() => onRemove(copy.stars)} />) : <p className="px-4 pb-4 text-sm text-muted-foreground">No owned copy state yet. Use a star level above to add one.</p>}
    </div>
  );
}

function SummonsPage() {
  const initial = Route.useLoaderData();
  const [rows, setRows] = useState(initial.data);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: ROSTER_PAGE_SIZE });
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const persistCopy = useCallback(async (summonId: number, stars: number, values: InventoryCopyEditorValues) => {
    const response = await fetch(`/api/summons/${summonId}/copies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stars, quantity: values.quantity, transcendence_level: values.transcendenceLevel, notes: values.notes, plus_marks: values.plusMarks, sub_aura_relevance: values.subAuraRelevance, is_favorite: values.isFavorite }) });
    const body = await response.json().catch(() => ({})) as { data?: Copy; error?: { message?: string } };
    if (!response.ok || !body.data) throw new Error(body.error?.message ?? 'Summon copy update failed.');
    return body.data;
  }, []);

  const saveCopy = useCallback(async (summon: Summon, stars: number, values: InventoryCopyEditorValues) => {
    const saved = await persistCopy(summon.id, stars, values);
    setRows((current) => current.map((row) => {
      if (row.id !== summon.id) return row;
      const copies = [...row.copies.filter((copy) => copy.stars !== stars), saved].sort((a, b) => b.stars - a.stars);
      return { ...row, copies, totalCopies: copies.reduce((total, copy) => total + copy.quantity, 0), isOwned: copies.length > 0 };
    }));
    return saved;
  }, [persistCopy]);

  const removeCopy = useCallback(async (summon: Summon, stars: number) => {
    const response = await fetch(`/api/summons/${summon.id}/copies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stars, quantity: 0 }) });
    const body = await response.json().catch(() => ({})) as { error?: { message?: string } };
    if (!response.ok) throw new Error(body.error?.message ?? 'Summon copy removal failed.');
    setRows((current) => current.map((row) => {
      if (row.id !== summon.id) return row;
      const copies = row.copies.filter((copy) => copy.stars !== stars);
      return { ...row, copies, totalCopies: copies.reduce((total, copy) => total + copy.quantity, 0), isOwned: copies.length > 0 };
    }));
    setOpen(null);
  }, []);

  const quickAdd = useCallback(async (summon: Summon, stars: number) => {
    setError(null);
    try { await saveCopy(summon, stars, editorValues()); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Summon copy update failed.'); }
  }, [saveCopy]);

  const columns = useMemo(() => summonColumnHelper.columns([
    summonColumnHelper.accessor('name', {
      filterFn: includesText,
      header: ({ column }) => <button type="button" className="inline-flex min-h-10 items-center gap-1 rounded-md px-2 font-semibold" onClick={column.getToggleSortingHandler()} aria-label="Sort by Summon" aria-pressed={column.getIsSorted() !== false}><span>Summon</span><SortIcon direction={column.getIsSorted()} /></button>,
      cell: ({ row }) => <div className="flex items-center gap-3"><EntityAvatar name={row.original.name} src={imageUrl(row.original)} /><div className="min-w-0"><div className="truncate font-semibold">{row.original.name}</div><div className="truncate text-xs text-muted-foreground">{row.original.series || 'No series'}</div></div></div>
    }),
    summonColumnHelper.accessor('element', { filterFn: matchesValue, header: ({ column }) => <button type="button" className="inline-flex min-h-10 items-center gap-1 rounded-md px-2 font-semibold" onClick={column.getToggleSortingHandler()} aria-label="Sort by Element" aria-pressed={column.getIsSorted() !== false}><span>Element</span><SortIcon direction={column.getIsSorted()} /></button>, cell: ({ getValue }) => <ElementBadge element={getValue()} /> }),
    summonColumnHelper.accessor('series', { filterFn: matchesValue, header: 'Series', cell: ({ getValue }) => <span className="text-xs text-muted-foreground">{getValue() || '—'}</span> }),
    summonColumnHelper.accessor('totalCopies', { filterFn: matchesOwned, header: ({ column }) => <button type="button" className="inline-flex min-h-10 items-center gap-1 rounded-md px-2 font-semibold" onClick={column.getToggleSortingHandler()} aria-label="Sort by Copies" aria-pressed={column.getIsSorted() !== false}><span>Copies</span><SortIcon direction={column.getIsSorted()} /></button>, cell: ({ getValue }) => <span className="badge badge-success badge-outline whitespace-nowrap">{getValue()} owned</span> }),
    summonColumnHelper.display({ id: 'action', header: 'Manage', cell: ({ row }) => <Button type="button" variant="outline" size="sm" aria-expanded={open === row.id} aria-controls={`summon-desktop-details-${row.id}`} onClick={() => setOpen((current) => current === row.id ? null : row.id)}>{open === row.id ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}<span className="sr-only sm:not-sr-only">{open === row.id ? 'Close' : 'Edit'}</span></Button> })
  ]), [open]);

  const table = useTable({ features: summonTableFeatures, data: rows, columns, getRowId: (row) => String(row.id), state: { columnFilters, sorting, pagination }, onColumnFiltersChange: setColumnFilters, onSortingChange: setSorting, onPaginationChange: setPagination }, (state) => ({ columnFilters: state.columnFilters, sorting: state.sorting, pagination: state.pagination }));
  const filteredCount = table.getFilteredRowModel().rows.length;
  const visibleRows = table.getRowModel().rows.map((row) => row.original);
  const ownedCount = rows.filter((summon) => summon.isOwned).length;
  const copyCount = rows.reduce((total, summon) => total + summon.totalCopies, 0);
  const updateFilter = (id: string, value: unknown) => { table.getColumn(id)?.setFilterValue(value); table.setPageIndex(0); };
  const filterValue = (id: string) => table.getColumn(id)?.getFilterValue() as string | undefined;
  const renderCopyPanel = (summon: Summon, fieldScope: string) => <SummonCopyPanel summon={summon} fieldScope={fieldScope} onSave={(stars, values) => saveCopy(summon, stars, values)} onQuickAdd={(stars) => quickAdd(summon, stars)} onRemove={(stars) => removeCopy(summon, stars)} />;

  return <div className="space-y-6 pb-10">
    <PageHeader eyebrow="Roster / Summons" title="Summons" description="Scan registry metadata, filter the inventory, and edit private copy state only when needed." actions={<span className="badge badge-outline">{filteredCount === rows.length ? `${rows.length} summons` : `${filteredCount} of ${rows.length} summons`} · {copyCount} copies</span>} />
    {error && <Alert variant="destructive" role="alert"><AlertCircle className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}
    <section className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Summon inventory summary">{[{ label: 'Registry', value: rows.length, icon: Database }, { label: 'Owned', value: ownedCount, icon: Wrench }, { label: 'Copies', value: copyCount, icon: PackageOpen }, { label: 'Filtered', value: filteredCount, icon: Search }].map(({ label, value, icon: Icon }) => <div key={label} className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-3 shadow-xs"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon aria-hidden="true" className="size-4" /></span><div className="min-w-0"><p className="truncate text-[0.65rem] uppercase tracking-wide text-muted-foreground">{label}</p><p className="text-lg font-semibold tabular-nums">{value}</p></div></div>)}</section>
    <section className="app-surface grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 lg:items-end" aria-label="Summon filters">
      <label className="form-control"><span className="label-text">Search name</span><Input className="min-h-11 md:min-h-10" aria-label="Search summons" value={filterValue('name') ?? ''} onChange={(event) => updateFilter('name', event.target.value)} placeholder="e.g. Bahamut" /></label>
      <label className="form-control"><span className="label-text">Element</span><select aria-label="Filter summons by element" className="select min-h-11 md:min-h-10" value={filterValue('element') ?? 'All'} onChange={(event) => updateFilter('element', event.target.value === 'All' ? undefined : event.target.value)}><option>All</option>{elements.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="form-control"><span className="label-text">Series</span><select aria-label="Filter summons by series" className="select min-h-11 md:min-h-10" value={filterValue('series') ?? 'All'} onChange={(event) => updateFilter('series', event.target.value === 'All' ? undefined : event.target.value)}><option>All</option>{summonSeries.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="flex min-h-11 items-center gap-3 sm:col-span-2 lg:col-span-3"><Checkbox checked={table.getColumn('totalCopies')?.getFilterValue() === true} onCheckedChange={(checked) => updateFilter('totalCopies', checked === true ? true : undefined)} /><span className="text-sm font-medium">Owned copies only</span></label>
    </section>

    <section className="overflow-hidden rounded-xl border border-border bg-card" aria-label="Summon inventory">
      <div className="md:hidden divide-y divide-border">{visibleRows.map((summon) => <article key={summon.id}>
        <button type="button" className="grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 text-left hover:bg-muted/40" aria-expanded={open === String(summon.id)} aria-controls={`summon-mobile-details-${summon.id}`} onClick={() => setOpen((current) => current === String(summon.id) ? null : String(summon.id))}><div className="flex min-w-0 items-center gap-3"><EntityAvatar name={summon.name} src={imageUrl(summon)} /><div className="min-w-0"><h2 className="truncate font-semibold">{summon.name}</h2><p className="truncate text-xs text-muted-foreground">{summon.series || 'No series'}</p></div></div><div className="flex items-center gap-2"><span className="badge badge-success badge-outline whitespace-nowrap">{summon.totalCopies} owned</span>{open === String(summon.id) ? <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" /> : <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />}</div><span className="col-span-2"><ElementBadge element={summon.element} /></span></button>
        {open === String(summon.id) && <div id={`summon-mobile-details-${summon.id}`}>{renderCopyPanel(summon, 'mobile')}</div>}
      </article>)}</div>
      {!visibleRows.length && <div className="px-5 py-10 text-center text-sm text-muted-foreground md:hidden">No summons match the current filters. Adjust the filters or search term.</div>}
      <div className="hidden md:block"><DataTable table={table} ariaLabel="Summon inventory table" emptyMessage="No summons match the current filters." tableClassName="min-w-[760px]" expandedRowId={open} renderExpandedRow={(row) => <div id={`summon-desktop-details-${row.id}`}>{renderCopyPanel(row.original, 'desktop')}</div>} /></div>
    </section>
    <RosterPagination itemLabel="summons" totalRows={filteredCount} pageIndex={pagination.pageIndex} pageSize={pagination.pageSize} onPageChange={(pageIndex) => table.setPageIndex(pageIndex)} />
  </div>;
}
