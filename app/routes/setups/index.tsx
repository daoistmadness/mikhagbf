import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowRight, BookOpen, LibraryBig } from 'lucide-react';
import { loadPublicSetupGuides } from '../../lib/setup-guide.functions';
import { buildCollectionPageJsonLd, buildSeoHead } from '../../lib/seo';

export const Route = createFileRoute('/setups/')({
  loader: () => loadPublicSetupGuides(),
  head: ({ loaderData }) => buildSeoHead({
    title: 'Granblue Fantasy Setup Guides | Mikhagbf',
    description: 'Read curated public Granblue Fantasy Setup Guides with team notes, grid assumptions, substitutions, failure points, and structured setup details.',
    pathname: '/setups',
    structuredData: buildCollectionPageJsonLd({
      pathname: '/setups',
      name: 'Granblue Fantasy Setup Guides',
      description: 'Curated public setup notes for teams, grids, substitutions, and failure points.',
      items: (loaderData ?? []).filter((guide) => guide.published === true).map((guide) => ({ pathname: `/setups/${guide.slug}`, name: guide.title }))
    })
  }),
  component: SetupsPage
});

function SetupsPage() {
  const guides: any[] = Route.useLoaderData();

  return (
    <main className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div className="max-w-3xl">
          <div className="flex flex-wrap gap-2">
            <p className="app-eyebrow">Knowledge base</p>
          </div>
          <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">GBF Setup Guides</h1>
          <p className="mt-2 text-sm leading-6 text-base-content/65 sm:text-base">
            Curated public setup notes for teams, grids, substitutions, and failure points. These guides do not expose private roster data.
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm text-base-content/55"><LibraryBig aria-hidden="true" className="size-5 text-primary" /><span>{guides.length} published guides</span></div>
      </header>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Published setup guides">
        {guides.map((guide) => (
          <Link key={guide.slug} to="/setups/$slug" params={{ slug: guide.slug }} preload="intent" className="app-surface group flex h-full flex-col p-5 transition-colors hover:border-primary/60">
            <article className="flex h-full flex-col">
              <div className="flex items-start justify-between gap-3"><span className="badge badge-primary badge-outline">{guide.element}</span><BookOpen aria-hidden="true" className="size-5 text-base-content/40 transition-colors group-hover:text-primary" /></div>
              <div className="mt-4 flex flex-wrap gap-2 text-xs text-base-content/55"><span>{guide.contentType}</span><span aria-hidden="true">/</span><span>{guide.difficulty}</span><span aria-hidden="true">/</span><span>{guide.teamType}</span></div>
              <h2 className="mt-3 text-lg font-semibold leading-snug">{guide.title}</h2>
              <p className="mt-2 line-clamp-3 text-sm leading-6 text-base-content/65">{guide.summary}</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-5">
                {guide.tags?.slice(0, 4).map((tag: string) => (
                  <span key={tag} className="badge badge-ghost border border-border">{tag}</span>
                ))}
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-border pt-4 text-xs text-base-content/50"><span>Updated {guide.updatedAt}</span><span className="inline-flex items-center gap-1 text-primary">Open guide <ArrowRight aria-hidden="true" className="size-3.5" /></span></div>
            </article>
          </Link>
        ))}
        {guides.length === 0 && (
          <div className="app-surface grid gap-3 p-8 text-center md:col-span-2 xl:col-span-3">
            <BookOpen aria-hidden="true" className="mx-auto size-8 text-base-content/40" />
            <p className="font-medium">No published setup guides available yet.</p>
            <p className="text-sm text-base-content/60">Published admin-authored notes will appear here when they are ready.</p>
          </div>
        )}
      </section>
    </main>
  );
}
