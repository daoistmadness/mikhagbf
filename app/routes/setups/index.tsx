import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { apiFetch, type ServerLoaderContext } from '../../lib/api-fetch';

export const Route = createFileRoute('/setups/')({
  loader: async (ctx: any) => {
    try {
      const res = await apiFetch('/api/setups', undefined, ctx);
      if (!res.ok) return [];
      const json: any = await res.json();
      return json.data ?? [];
    } catch {
      return [];
    }
  },
  head: () => ({
    meta: [
      { title: 'GBF Setup Guides | Mikhagbf' },
      { name: 'description', content: 'Read curated admin-authored Granblue Fantasy setup guides with team notes, grid notes, substitutions, and public structured setup data.' }
    ]
  }),
  component: SetupsPage
});

function SetupsPage() {
  const guides: any[] = Route.useLoaderData();

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-base-300 pb-6">
        <div className="max-w-3xl space-y-3">
          <div className="flex flex-wrap gap-2">
            <span className="badge badge-primary badge-outline">Setup Library</span>
            <span className="text-xs uppercase tracking-wide text-base-content/70">Admin-authored notes</span>
          </div>
          <h1 className="text-3xl font-extrabold">GBF Setup Guides</h1>
          <p className="text-base-content/75">
            Curated public setup notes for teams, grids, substitutions, and failure points. These guides do not expose private roster data.
          </p>
        </div>
        <div>
          <Link to="/setups/manage" className="btn btn-outline btn-sm">
            Manage Guides (Admin)
          </Link>
        </div>
      </header>

      <section className="grid gap-5 md:grid-cols-2" aria-label="Published setup guides">
        {guides.map((guide) => (
          <Link key={guide.slug} to="/setups/$slug" params={{ slug: guide.slug }} className="card border border-base-300 bg-base-100 transition-colors hover:border-primary">
            <article className="card-body gap-4">
              <div className="flex flex-wrap gap-2">
                <span className="badge badge-primary badge-outline">{guide.element}</span>
                <span className="badge badge-outline">{guide.contentType}</span>
                <span className="badge badge-outline">{guide.difficulty}</span>
                <span className="badge badge-outline">{guide.teamType}</span>
              </div>
              <h2 className="card-title text-lg">{guide.title}</h2>
              <p className="text-sm text-base-content/75">{guide.summary}</p>
              <div className="flex flex-wrap gap-2">
                {guide.tags?.map((tag: string) => (
                  <span key={tag} className="badge badge-ghost border border-base-300">
                    {tag}
                  </span>
                ))}
              </div>
              <p className="text-xs uppercase tracking-wide text-base-content/60">Updated {guide.updatedAt}</p>
            </article>
          </Link>
        ))}
        {guides.length === 0 && (
          <div className="alert border border-base-300 bg-base-200 md:col-span-2">
            <p>No published setup guides available yet.</p>
          </div>
        )}
      </section>
    </main>
  );
}
