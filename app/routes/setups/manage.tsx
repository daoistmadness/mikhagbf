import { useCallback, useMemo, useState } from 'react';
import { useForm } from '@tanstack/react-form';
import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Edit3,
  Eye,
  EyeOff,
  FilePlus2,
  Save,
  Trash2,
  X
} from 'lucide-react';
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnFiltersState,
  type SortingState
} from '@tanstack/react-table';
import { apiFetch, type ServerLoaderContext } from '../../lib/api-fetch';
import { DataTable } from '../../lib/components/data-table';
import { FieldError, FormError, FormHint } from '../../lib/components/form-fields';

type SetupGuide = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  element: string;
  contentType: string;
  difficulty: string;
  teamType: string;
  tags: string[];
  published: boolean;
  sections?: Array<{ title: string; body: string }>;
};
type SetupGuideFormValues = { slug: string; title: string; summary: string; element: string; contentType: string; difficulty: string; teamType: string; tags: string; sectionTitle: string; sectionBody: string; published: boolean };
interface ManageLoaderData { isAdmin: boolean; guides: SetupGuide[]; error?: string }
type SetupApiResponse = { error?: string | { message?: string }; message?: string; data?: SetupGuide };

function setupApiError(data: SetupApiResponse, fallback: string) {
  if (typeof data.error === 'string') return data.error;
  if (data.error?.message) return data.error.message;
  return data.message || fallback;
}

const DEFAULT_GUIDE_FORM: SetupGuideFormValues = { slug: '', title: '', summary: '', element: 'Fire', contentType: 'Unite and Fight', difficulty: 'NM200', teamType: 'FA', tags: 'Fire, Full Auto', sectionTitle: 'Overview', sectionBody: '', published: false };
const setupTableFeatures = tableFeatures({
  columnFilteringFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel()
});
const setupColumnHelper = createColumnHelper<typeof setupTableFeatures, SetupGuide>();

export const Route = createFileRoute('/setups/manage')({
  loader: async (): Promise<ManageLoaderData> => {
    const { loadSetupManagePageData } = await import('../../lib/ssr-loader.functions');
    return loadSetupManagePageData();
  },
  head: () => ({
    meta: [
      { title: 'Manage Setup Guides (Admin) | Mikhagbf' },
      { name: 'description', content: 'Admin CRUD manager for database-backed setup guides.' }
    ]
  }),
  component: ManageSetupGuidesPage
});

function SortIcon({ direction }: { direction: false | 'asc' | 'desc' }) {
  if (direction === 'asc') return <ArrowUp aria-hidden="true" className="size-3.5" />;
  if (direction === 'desc') return <ArrowDown aria-hidden="true" className="size-3.5" />;
  return <ArrowUpDown aria-hidden="true" className="size-3.5 opacity-60" />;
}

function ManageSetupGuidesPage() {
  const { isAdmin, guides: initialGuides, error: loaderError } = Route.useLoaderData();
  const router = useRouter();
  const [guides, setGuides] = useState<SetupGuide[]>(initialGuides);
  const [editingGuide, setEditingGuide] = useState<SetupGuide | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [busyGuideId, setBusyGuideId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [sorting, setSorting] = useState<SortingState>([]);
  const refreshAfterMutation = useCallback(async () => {
    try {
      await router.invalidate({ sync: true });
    } catch {
      setErrorMsg('The change was saved, but setup data could not be refreshed. Reload the page to see the latest data.');
    }
  }, [router]);

  const form = useForm({
    defaultValues: DEFAULT_GUIDE_FORM,
    onSubmit: async ({ value }) => {
      setErrorMsg('');
      setSuccessMsg('');
      const body = {
        id: editingGuide?.id,
        slug: value.slug.trim(),
        title: value.title.trim(),
        summary: value.summary.trim(),
        element: value.element,
        contentType: value.contentType.trim(),
        difficulty: value.difficulty.trim(),
        teamType: value.teamType.trim(),
        tags: value.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        published: value.published,
        sections: [{ title: value.sectionTitle.trim(), body: value.sectionBody.trim() }]
      };
      try {
        const res = await fetch('/api/setups', { method: editingGuide ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json().catch(() => ({})) as SetupApiResponse;
        if (!res.ok) throw new Error(setupApiError(data, 'Failed to save setup guide.'));
        const savedGuide = data.data;
        if (savedGuide) setGuides((current) => editingGuide ? current.map((guide) => guide.id === savedGuide.id ? savedGuide : guide) : [...current, savedGuide]);
        setSuccessMsg(editingGuide ? 'Guide updated successfully.' : 'Guide created successfully.');
        setIsCreating(false);
        setEditingGuide(null);
        await refreshAfterMutation();
      } catch (error) {
        setErrorMsg(error instanceof Error ? error.message : 'Failed to save setup guide');
      }
    }
  });

  const openCreate = useCallback(() => {
    setEditingGuide(null);
    form.reset(DEFAULT_GUIDE_FORM);
    setErrorMsg('');
    setSuccessMsg('');
    setIsCreating(true);
  }, [form]);

  const openEdit = useCallback((guide: SetupGuide) => {
    setEditingGuide(guide);
    form.reset({ slug: guide.slug, title: guide.title, summary: guide.summary, element: guide.element, contentType: guide.contentType, difficulty: guide.difficulty, teamType: guide.teamType, tags: guide.tags?.join(', ') ?? '', sectionTitle: guide.sections?.[0]?.title ?? 'Overview', sectionBody: guide.sections?.[0]?.body ?? '', published: guide.published });
    setErrorMsg('');
    setSuccessMsg('');
    setIsCreating(true);
  }, [form]);

  const handleDelete = useCallback(async (guide: SetupGuide) => {
    if (!confirm(`Delete "${guide.title}"? This cannot be undone.`)) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusyGuideId(guide.id);
    try {
      const res = await fetch(`/api/setups?id=${guide.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({})) as SetupApiResponse;
      if (!res.ok) throw new Error(setupApiError(data, 'Failed to delete guide.'));
      setGuides((current) => current.filter((item) => item.id !== guide.id));
      setSuccessMsg('Guide deleted.');
      await refreshAfterMutation();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Failed to delete guide');
    } finally {
      setBusyGuideId(null);
    }
  }, [refreshAfterMutation]);

  const togglePublish = useCallback(async (guide: SetupGuide) => {
    setErrorMsg('');
    setSuccessMsg('');
    setBusyGuideId(guide.id);
    try {
      const res = await fetch('/api/setups', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...guide, published: !guide.published }) });
      const data = await res.json().catch(() => ({})) as SetupApiResponse;
      if (!res.ok) throw new Error(setupApiError(data, 'Failed to toggle publish state.'));
      setGuides((current) => current.map((item) => item.id === guide.id ? { ...item, published: !guide.published } : item));
      setSuccessMsg(`Guide "${guide.title}" ${!guide.published ? 'published' : 'unpublished'}.`);
      await refreshAfterMutation();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Failed to toggle publish state');
    } finally {
      setBusyGuideId(null);
    }
  }, [refreshAfterMutation]);

  const columns = useMemo(() => setupColumnHelper.columns([
    setupColumnHelper.accessor('published', {
      header: 'Status',
      cell: ({ getValue }) => getValue() ? <span className="badge badge-success badge-sm">Published</span> : <span className="badge badge-warning badge-sm">Draft</span>
    }),
    setupColumnHelper.accessor('title', {
      header: ({ column }) => <button type="button" className="inline-flex items-center gap-1 font-semibold" onClick={column.getToggleSortingHandler()} aria-label="Sort by Title" aria-pressed={column.getIsSorted() !== false}><span>Title / Slug</span><SortIcon direction={column.getIsSorted()} /></button>,
      cell: ({ row }) => <div><div className="font-bold">{row.original.title}</div><div className="font-mono text-xs text-base-content/60">{row.original.slug}</div></div>
    }),
    setupColumnHelper.accessor('element', {
      header: ({ column }) => <button type="button" className="inline-flex items-center gap-1 font-semibold" onClick={column.getToggleSortingHandler()} aria-label="Sort by Element" aria-pressed={column.getIsSorted() !== false}><span>Element</span><SortIcon direction={column.getIsSorted()} /></button>,
      cell: ({ getValue }) => <span className="badge badge-outline">{getValue()}</span>
    }),
    setupColumnHelper.accessor('contentType', {
      header: 'Type',
      cell: ({ row }) => `${row.original.contentType} (${row.original.difficulty})`
    }),
    setupColumnHelper.display({
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => openEdit(row.original)} disabled={busyGuideId !== null} className="btn btn-xs btn-outline"><Edit3 aria-hidden="true" className="size-3.5" /> Edit</button><button type="button" onClick={() => void togglePublish(row.original)} disabled={busyGuideId !== null} aria-busy={busyGuideId === row.original.id} className="btn btn-xs btn-ghost">{row.original.published ? <EyeOff aria-hidden="true" className="size-3.5" /> : <Eye aria-hidden="true" className="size-3.5" />} {busyGuideId === row.original.id ? 'Updating…' : row.original.published ? 'Unpublish' : 'Publish'}</button><button type="button" onClick={() => void handleDelete(row.original)} disabled={busyGuideId !== null} aria-busy={busyGuideId === row.original.id} className="btn btn-xs btn-error btn-outline"><Trash2 aria-hidden="true" className="size-3.5" /> {busyGuideId === row.original.id ? 'Working…' : 'Delete'}</button></div>
    })
  ]), [busyGuideId, handleDelete, openEdit, togglePublish]);

  const table = useTable({
    features: setupTableFeatures,
    data: guides,
    columns,
    state: { columnFilters, sorting },
    onColumnFiltersChange: setColumnFilters,
    onSortingChange: setSorting
  }, (state) => ({ columnFilters: state.columnFilters, sorting: state.sorting }));

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 text-center">
        <h1 className="text-2xl font-bold">Access Denied</h1>
        <div className="alert alert-error" role="alert">
          <span>{loaderError || 'Access denied: administrator privileges are required.'}</span>
        </div>
        <Link to="/setups" className="btn btn-primary">Return to Setup Guides</Link>
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6">
      <nav className="breadcrumbs text-sm" aria-label="Breadcrumbs"><ul><li><Link to="/">Home</Link></li><li><Link to="/setups">Setup Guides</Link></li><li aria-current="page">Admin Manager</li></ul></nav>

      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6"><div><p className="app-eyebrow">Tools / Content</p><h1 className="mt-2 text-3xl font-semibold">Setup Guide Admin Manager</h1><p className="mt-2 text-sm text-base-content/65">Create, edit, publish, and manage database-backed setup guides.</p></div><button type="button" onClick={openCreate} className="btn btn-primary btn-sm"><FilePlus2 aria-hidden="true" className="size-4" /> Create New Guide</button></header>

      {errorMsg && <FormError id="setup-form-error">{errorMsg}</FormError>}
      {successMsg && <div className="alert alert-success" role="status"><span>{successMsg}</span></div>}

      {isCreating && <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Editor</p><h2 className="mt-1 text-xl font-semibold">{editingGuide ? 'Edit Setup Guide' : 'Create Setup Guide'}</h2></div><button type="button" onClick={() => { setIsCreating(false); setEditingGuide(null); }} className="btn btn-ghost btn-sm" aria-label="Close guide editor"><X aria-hidden="true" className="size-4" /></button></div>
        <form onSubmit={(event) => { event.preventDefault(); event.stopPropagation(); void form.handleSubmit(); }} className="space-y-4" aria-describedby={errorMsg ? 'setup-form-error' : undefined}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <form.Field name="title" validators={{ onChange: ({ value }) => value.trim() ? undefined : 'Title is required.' }}>{(field) => <div><label htmlFor="guide-title" className="label text-sm font-semibold">Title</label><input id="guide-title" type="text" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby="guide-title-error" className="input input-bordered w-full" placeholder="Water NM200 Full Auto Setup" /><FieldError id="guide-title-error" errors={field.state.meta.errors} /></div>}</form.Field>
            <form.Field name="slug" validators={{ onChange: ({ value }) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.trim()) ? undefined : 'Use lowercase letters, numbers, and hyphens for the slug.' }}>{(field) => <div><label htmlFor="guide-slug" className="label text-sm font-semibold">Slug</label><input id="guide-slug" type="text" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby="guide-slug-error" className="input input-bordered w-full" placeholder="water-nm200-fa" /><FieldError id="guide-slug-error" errors={field.state.meta.errors} /></div>}</form.Field>
          </div>

          <form.Field name="summary" validators={{ onChange: ({ value }) => value.trim() ? undefined : 'Summary is required.' }}>{(field) => <div><label htmlFor="guide-summary" className="label text-sm font-semibold">Summary</label><textarea id="guide-summary" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby="guide-summary-error" required className="textarea textarea-bordered w-full" rows={2} placeholder="Brief summary of setup..." /><FieldError id="guide-summary-error" errors={field.state.meta.errors} /></div>}</form.Field>

          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <form.Field name="element">{(field) => <div><label htmlFor="guide-element" className="label text-sm font-semibold">Element</label><select id="guide-element" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} className="select select-bordered w-full">{['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'].map((element) => <option key={element} value={element}>{element}</option>)}</select></div>}</form.Field>
            <form.Field name="contentType">{(field) => <div><label htmlFor="guide-content-type" className="label text-sm font-semibold">Content Type</label><input id="guide-content-type" type="text" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} className="input input-bordered w-full" /></div>}</form.Field>
            <form.Field name="difficulty">{(field) => <div><label htmlFor="guide-difficulty" className="label text-sm font-semibold">Difficulty</label><input id="guide-difficulty" type="text" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} className="input input-bordered w-full" /></div>}</form.Field>
            <form.Field name="teamType">{(field) => <div><label htmlFor="guide-team-type" className="label text-sm font-semibold">Team Type</label><input id="guide-team-type" type="text" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} className="input input-bordered w-full" /></div>}</form.Field>
          </div>

          <form.Field name="tags">{(field) => <div><label htmlFor="guide-tags" className="label text-sm font-semibold">Tags (comma-separated)</label><input id="guide-tags" type="text" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} className="input input-bordered w-full" /><FormHint id="guide-tags-hint">Use short tags that help filter and scan the guide inventory.</FormHint></div>}</form.Field>

          <div className="space-y-3 border-t border-base-300 pt-4"><h3 className="text-md font-bold">Guide Section 1</h3><form.Field name="sectionTitle" validators={{ onChange: ({ value }) => value.trim() ? undefined : 'Section title is required.' }}>{(field) => <div><label htmlFor="guide-section-title" className="sr-only">Section title</label><input id="guide-section-title" type="text" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} onBlur={field.handleBlur} aria-invalid={field.state.meta.errors.length > 0} aria-describedby="guide-section-title-error" className="input input-bordered w-full" placeholder="Section Title" /><FieldError id="guide-section-title-error" errors={field.state.meta.errors} /></div>}</form.Field><form.Field name="sectionBody">{(field) => <div><label htmlFor="guide-section-body" className="sr-only">Section body</label><textarea id="guide-section-body" value={field.state.value} onChange={(event) => field.handleChange(event.target.value)} className="textarea textarea-bordered w-full" rows={4} placeholder="Detailed guide content..." /></div>}</form.Field></div>

          <form.Field name="published">{(field) => <div className="flex items-center gap-3 pt-2"><input type="checkbox" checked={field.state.value} onChange={(event) => field.handleChange(event.target.checked)} className="checkbox checkbox-primary" id="published-chk" /><label htmlFor="published-chk" className="cursor-pointer text-sm font-medium">Publish immediately</label></div>}</form.Field>

          <div className="flex gap-3 pt-4"><form.Subscribe selector={(state) => ({ canSubmit: state.canSubmit, isSubmitting: state.isSubmitting })}>{({ canSubmit, isSubmitting }) => <button type="submit" disabled={!canSubmit || isSubmitting} className="btn btn-primary"><Save aria-hidden="true" className="size-4" /> {isSubmitting ? 'Saving…' : editingGuide ? 'Save Changes' : 'Create Guide'}</button>}</form.Subscribe><button type="button" onClick={() => { setIsCreating(false); setEditingGuide(null); }} className="btn btn-ghost">Cancel</button></div>
        </form>
      </section>}

      <section className="app-surface overflow-hidden"><header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4"><div><p className="app-eyebrow">Content inventory</p><h2 className="mt-1 text-lg font-semibold">All Database Guides</h2></div><div className="flex items-center gap-3"><input aria-label="Search setup guides" className="input input-bordered input-sm w-52" value={search} onChange={(event) => { setSearch(event.target.value); table.getColumn('title')?.setFilterValue(event.target.value); }} placeholder="Search guides" /><span className="badge badge-outline">{table.getRowModel().rows.length} shown · {guides.length} total</span></div></header><DataTable table={table} ariaLabel="Setup guide inventory" emptyMessage="No setup guides are available yet. Create a draft to begin the library." tableClassName="min-w-[760px]" /></section>
    </main>
  );
}
