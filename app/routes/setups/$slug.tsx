import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { apiFetch, type ServerLoaderContext } from '../../lib/api-fetch';

export const Route = createFileRoute('/setups/$slug')({
  loader: async ({ params, serverContext }: { params: { slug: string }; serverContext?: ServerLoaderContext }) => {
    const res = await apiFetch(`/api/setups?slug=${encodeURIComponent(params.slug)}`, undefined, serverContext);
    if (res.status === 404) throw new Error('Setup guide not found.');
    if (!res.ok) throw new Error('Failed to load setup guide.');
    const json: any = await res.json();
    return json.data;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? 'Setup Guide'} | GBF Setup Guide` },
      { name: 'description', content: loaderData?.summary ?? 'Granblue Fantasy setup guide.' }
    ]
  }),
  component: SetupDetailPage
});

function SetupDetailPage() {
  const guide: any = Route.useLoaderData();
  return (
    <article className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <nav className="breadcrumbs text-sm" aria-label="Breadcrumbs">
        <ul>
          <li><Link to="/">Home</Link></li>
          <li><Link to="/setups">Setup Guides</Link></li>
          <li aria-current="page">{guide.title}</li>
        </ul>
      </nav>

      <header className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <span className="badge badge-primary badge-outline">{guide.element}</span>
          <span className="badge badge-outline">{guide.contentType}</span>
          <span className="badge badge-outline">{guide.difficulty}</span>
          <span className="badge badge-outline">{guide.teamType}</span>
        </div>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{guide.title}</h1>
        <p className="max-w-3xl text-base-content/75 sm:text-lg">{guide.summary}</p>
        <div className="flex flex-wrap gap-2 border-y border-base-300 py-4">
          {guide.tags?.map((tag: string) => (
            <span key={tag} className="badge badge-ghost border border-base-300">
              {tag}
            </span>
          ))}
          <span className="text-xs uppercase tracking-wide text-base-content/60">Updated {guide.updatedAt}</span>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-5">
          {guide.sections?.map((section: any) => (
            <section key={section.title} className="card border border-base-300 bg-base-100">
              <div className="card-body gap-3">
                <h2 className="card-title text-xl">{section.title}</h2>
                <p className="whitespace-pre-line text-sm leading-relaxed text-base-content/80">{section.body}</p>
              </div>
            </section>
          ))}

          {guide.setup && (
            <section className="card border border-base-300 bg-base-100">
              <div className="card-body gap-5">
                <h2 className="card-title">Optional Structured Setup</h2>
                <p className="text-sm text-base-content/75">
                  Manually authored public setup notes; this block does not use private roster exports.
                </p>
                <dl className="space-y-3 text-sm">
                  {guide.setup.mcClass && <div><dt className="font-semibold">Main Character</dt><dd>{guide.setup.mcClass}</dd></div>}
                  {guide.setup.mcSkills?.length && <div><dt className="font-semibold">MC Skills</dt><dd>{guide.setup.mcSkills.join(', ')}</dd></div>}
                  {guide.setup.characters?.length && <div><dt className="font-semibold">Characters</dt><dd>{guide.setup.characters.map((row: any) => `${row.slot}: ${row.name}${row.role ? ` (${row.role})` : ''}`).join('; ')}</dd></div>}
                  {guide.setup.weapons?.length && <div><dt className="font-semibold">Weapons</dt><dd>{guide.setup.weapons.map((row: any) => `${row.slot}: ${row.name}`).join('; ')}</dd></div>}
                  {guide.setup.summons?.length && <div><dt className="font-semibold">Summons</dt><dd>{guide.setup.summons.map((row: any) => `${row.slot}: ${row.name}`).join('; ')}</dd></div>}
                </dl>
                {guide.setup.notes?.length && (
                  <ul className="list-disc space-y-1 pl-5 text-sm text-base-content/75">
                    {guide.setup.notes.map((note: string) => <li key={note}>{note}</li>)}
                  </ul>
                )}
              </div>
            </section>
          )}
        </div>

        <aside className="card h-fit border border-base-300 bg-base-100">
          <div className="card-body">
            <h2 className="text-sm font-bold uppercase tracking-wide text-base-content/70">Guide Metadata</h2>
            <dl className="space-y-3 text-sm">
              <div><dt className="text-base-content/60">Published</dt><dd>{guide.publishedAt ?? '—'}</dd></div>
              <div><dt className="text-base-content/60">Updated</dt><dd>{guide.updatedAt}</dd></div>
              <div><dt className="text-base-content/60">Type</dt><dd>{guide.contentType} / {guide.difficulty}</dd></div>
            </dl>
          </div>
        </aside>
      </div>

      <Link to="/setups" className="btn btn-outline">Back to Setup Guides</Link>
    </article>
  );
}
