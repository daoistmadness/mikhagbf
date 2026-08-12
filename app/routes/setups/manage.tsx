import React, { useState } from 'react';
import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { Edit3, Eye, EyeOff, FilePlus2, Save, Trash2, X } from 'lucide-react';
import { apiFetch, type ServerLoaderContext } from '../../lib/api-fetch';

interface ManageLoaderData {
  isAdmin: boolean;
  guides: any[];
  error?: string;
}

export const Route = createFileRoute('/setups/manage')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }): Promise<ManageLoaderData> => {
    try {
      const sessionResponse = await apiFetch('/api/auth/session', undefined, serverContext);
      if (sessionResponse.status === 401) return { isAdmin: false, guides: [], error: 'Sign in to manage setup guides.' };
      if (!sessionResponse.ok) return { isAdmin: false, guides: [], error: 'Could not verify administrator access.' };
      const sessionJson: any = await sessionResponse.json();
      if (sessionJson.user?.role !== 'admin') return { isAdmin: false, guides: [], error: 'Administrator privileges are required.' };

      const res = await apiFetch('/api/setups', undefined, serverContext);
      if (!res.ok) return { isAdmin: false, guides: [], error: 'Could not load setup guides.' };
      const json: any = await res.json();
      return { isAdmin: true, guides: json.data ?? json ?? [] };
    } catch {
      return { isAdmin: false, guides: [], error: 'Could not verify administrator access.' };
    }
  },
  head: () => ({
    meta: [
      { title: 'Manage Setup Guides (Admin) | Mikhagbf' },
      { name: 'description', content: 'Admin CRUD manager for database-backed setup guides.' }
    ]
  }),
  component: ManageSetupGuidesPage
});

function ManageSetupGuidesPage() {
  const { isAdmin, guides: initialGuides } = Route.useLoaderData();
  const router = useRouter();
  const [guides, setGuides] = useState<any[]>(initialGuides);
  const [editingGuide, setEditingGuide] = useState<any>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form State
  const [formSlug, setFormSlug] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formSummary, setFormSummary] = useState('');
  const [formElement, setFormElement] = useState('Fire');
  const [formContentType, setFormContentType] = useState('Unite and Fight');
  const [formDifficulty, setFormDifficulty] = useState('NM200');
  const [formTeamType, setFormTeamType] = useState('FA');
  const [formTags, setFormTags] = useState('Fire, Full Auto');
  const [formPublished, setFormPublished] = useState(false);
  const [sectionTitle, setSectionTitle] = useState('Overview');
  const [sectionBody, setSectionBody] = useState('');

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 text-center">
        <div className="alert alert-error">
          <span>Access denied: administrator privileges are required.</span>
        </div>
        <Link to="/setups" className="btn btn-primary">
          Return to Setup Guides
        </Link>
      </div>
    );
  }

  const openCreate = () => {
    setEditingGuide(null);
    setFormSlug('');
    setFormTitle('');
    setFormSummary('');
    setFormElement('Fire');
    setFormContentType('Unite and Fight');
    setFormDifficulty('NM200');
    setFormTeamType('FA');
    setFormTags('Fire, Full Auto');
    setFormPublished(false);
    setSectionTitle('Overview');
    setSectionBody('');
    setErrorMsg('');
    setSuccessMsg('');
    setIsCreating(true);
  };

  const openEdit = (guide: any) => {
    setEditingGuide(guide);
    setFormSlug(guide.slug);
    setFormTitle(guide.title);
    setFormSummary(guide.summary);
    setFormElement(guide.element);
    setFormContentType(guide.contentType);
    setFormDifficulty(guide.difficulty);
    setFormTeamType(guide.teamType);
    setFormTags(guide.tags ? guide.tags.join(', ') : '');
    setFormPublished(guide.published);
    setSectionTitle(guide.sections?.[0]?.title || 'Overview');
    setSectionBody(guide.sections?.[0]?.body || '');
    setErrorMsg('');
    setSuccessMsg('');
    setIsCreating(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const body = {
      id: editingGuide?.id,
      slug: formSlug,
      title: formTitle,
      summary: formSummary,
      element: formElement,
      contentType: formContentType,
      difficulty: formDifficulty,
      teamType: formTeamType,
      tags: formTags.split(',').map((s) => s.trim()).filter(Boolean),
      published: formPublished,
      sections: [{ title: sectionTitle, body: sectionBody }]
    };

    const method = editingGuide ? 'PUT' : 'POST';
    try {
      const res = await fetch('/api/setups', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data: any = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || data.message || 'Failed to save setup guide');
      }

      setSuccessMsg(editingGuide ? 'Guide updated successfully.' : 'Guide created successfully.');
      setIsCreating(false);
      router.invalidate();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this setup guide?')) return;
    try {
      const res = await fetch(`/api/setups?id=${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete guide');
      setSuccessMsg('Guide deleted.');
      router.invalidate();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const togglePublish = async (guide: any) => {
    try {
      const res = await fetch('/api/setups', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...guide, published: !guide.published })
      });
      if (!res.ok) throw new Error('Failed to toggle publish state');
      setSuccessMsg(`Guide "${guide.title}" ${!guide.published ? 'published' : 'unpublished'}.`);
      router.invalidate();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  return (
    <main className="mx-auto max-w-7xl space-y-6">
      <nav className="breadcrumbs text-sm" aria-label="Breadcrumbs">
        <ul>
          <li><Link to="/">Home</Link></li>
          <li><Link to="/setups">Setup Guides</Link></li>
          <li aria-current="page">Admin Manager</li>
        </ul>
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="app-eyebrow">Tools / Content</p><h1 className="mt-2 text-3xl font-semibold">Setup Guide Admin Manager</h1>
          <p className="mt-2 text-sm text-base-content/65">Create, edit, publish, and manage database-backed setup guides.</p>
        </div>
        <button type="button" onClick={openCreate} className="btn btn-primary btn-sm">
          <FilePlus2 aria-hidden="true" className="size-4" /> Create New Guide
        </button>
      </header>

      {errorMsg && <div className="alert alert-error"><span>{errorMsg}</span></div>}
      {successMsg && <div className="alert alert-success"><span>{successMsg}</span></div>}

      {isCreating && (
        <section className="app-surface p-5">
          <div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Editor</p><h2 className="mt-1 text-xl font-semibold">{editingGuide ? 'Edit Setup Guide' : 'Create Setup Guide'}</h2></div><button type="button" onClick={() => setIsCreating(false)} className="btn btn-ghost btn-sm" aria-label="Close guide editor"><X aria-hidden="true" className="size-4" /></button></div>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="guide-title" className="label text-sm font-semibold">Title</label>
                <input id="guide-title" type="text" value={formTitle} onChange={(e) => setFormTitle(e.target.value)} required className="input input-bordered w-full" placeholder="Water NM200 Full Auto Setup" />
              </div>
              <div>
                <label htmlFor="guide-slug" className="label text-sm font-semibold">Slug</label>
                <input id="guide-slug" type="text" value={formSlug} onChange={(e) => setFormSlug(e.target.value)} required className="input input-bordered w-full" placeholder="water-nm200-fa" />
              </div>
            </div>

            <div>
              <label htmlFor="guide-summary" className="label text-sm font-semibold">Summary</label>
              <textarea id="guide-summary" value={formSummary} onChange={(e) => setFormSummary(e.target.value)} required className="textarea textarea-bordered w-full" rows={2} placeholder="Brief summary of setup..." />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label htmlFor="guide-element" className="label text-sm font-semibold">Element</label>
                <select id="guide-element" value={formElement} onChange={(e) => setFormElement(e.target.value)} className="select select-bordered w-full">
                  {['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'].map((el) => <option key={el} value={el}>{el}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="guide-content-type" className="label text-sm font-semibold">Content Type</label>
                <input id="guide-content-type" type="text" value={formContentType} onChange={(e) => setFormContentType(e.target.value)} className="input input-bordered w-full" />
              </div>
              <div>
                <label htmlFor="guide-difficulty" className="label text-sm font-semibold">Difficulty</label>
                <input id="guide-difficulty" type="text" value={formDifficulty} onChange={(e) => setFormDifficulty(e.target.value)} className="input input-bordered w-full" />
              </div>
              <div>
                <label htmlFor="guide-team-type" className="label text-sm font-semibold">Team Type</label>
                <input id="guide-team-type" type="text" value={formTeamType} onChange={(e) => setFormTeamType(e.target.value)} className="input input-bordered w-full" />
              </div>
            </div>

            <div>
              <label htmlFor="guide-tags" className="label text-sm font-semibold">Tags (comma-separated)</label>
              <input id="guide-tags" type="text" value={formTags} onChange={(e) => setFormTags(e.target.value)} className="input input-bordered w-full" />
            </div>

            <div className="border-t border-base-300 pt-4 space-y-3">
              <h3 className="font-bold text-md">Guide Section 1</h3>
              <label htmlFor="guide-section-title" className="sr-only">Section title</label><input id="guide-section-title" type="text" value={sectionTitle} onChange={(e) => setSectionTitle(e.target.value)} className="input input-bordered w-full" placeholder="Section Title" />
              <label htmlFor="guide-section-body" className="sr-only">Section body</label><textarea id="guide-section-body" value={sectionBody} onChange={(e) => setSectionBody(e.target.value)} className="textarea textarea-bordered w-full" rows={4} placeholder="Detailed guide content..." />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <input type="checkbox" checked={formPublished} onChange={(e) => setFormPublished(e.target.checked)} className="checkbox checkbox-primary" id="published-chk" />
              <label htmlFor="published-chk" className="text-sm font-medium cursor-pointer">Publish immediately</label>
            </div>

            <div className="flex gap-3 pt-4">
              <button type="submit" className="btn btn-primary"><Save aria-hidden="true" className="size-4" /> {editingGuide ? 'Save Changes' : 'Create Guide'}</button>
              <button type="button" onClick={() => setIsCreating(false)} className="btn btn-ghost">Cancel</button>
            </div>
          </form>
        </section>
      )}

      <section className="app-surface overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4"><div><p className="app-eyebrow">Content inventory</p><h2 className="mt-1 text-lg font-semibold">All Database Guides</h2></div><span className="badge badge-outline">{guides.length} total</span></header><div className="overflow-x-auto">
          <table className="table border border-base-300 w-full">
            <thead>
              <tr className="bg-base-200">
                <th>Status</th>
                <th>Title / Slug</th>
                <th>Element</th>
                <th>Type</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {guides.map((guide: any) => (
                <tr key={guide.id}>
                  <td>
                    {guide.published ? (
                      <span className="badge badge-success badge-sm">Published</span>
                    ) : (
                      <span className="badge badge-warning badge-sm">Draft</span>
                    )}
                  </td>
                  <td>
                    <div className="font-bold">{guide.title}</div>
                    <div className="text-xs text-base-content/60 font-mono">{guide.slug}</div>
                  </td>
                  <td><span className="badge badge-outline">{guide.element}</span></td>
                  <td>{guide.contentType} ({guide.difficulty})</td>
                  <td className="flex items-center gap-2">
                    <button type="button" onClick={() => openEdit(guide)} className="btn btn-xs btn-outline"><Edit3 aria-hidden="true" className="size-3.5" /> Edit</button>
                    <button type="button" onClick={() => togglePublish(guide)} className="btn btn-xs btn-ghost">
                      {guide.published ? <EyeOff aria-hidden="true" className="size-3.5" /> : <Eye aria-hidden="true" className="size-3.5" />} {guide.published ? 'Unpublish' : 'Publish'}
                    </button>
                    <button type="button" onClick={() => handleDelete(guide.id)} className="btn btn-xs btn-error btn-outline"><Trash2 aria-hidden="true" className="size-3.5" /> Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {guides.length === 0 && <div className="p-10 text-center text-sm text-base-content/60">No setup guides are available yet. Create a draft to begin the library.</div>}
        </div>
      </section>
    </main>
  );
}
