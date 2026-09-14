import React from 'react';
import { ArrowRight, BookOpen, ClipboardList, FileText, Layers3, LockKeyhole } from 'lucide-react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { gbfPages } from '../../lib/content/gbf-pages';
import { buildCollectionPageJsonLd, buildSeoHead } from '../../lib/seo';

export const Route = createFileRoute('/gbf/')({
  loader: () => Object.values(gbfPages),
  head: ({ loaderData }) => buildSeoHead({
    title: 'Granblue Fantasy Planning Library | Mikhagbf',
    description: 'Explore practical Granblue Fantasy planning resources for roster ownership, weapon grids, teams, progression, recurring checklists, and reusable templates.',
    pathname: '/gbf',
    structuredData: buildCollectionPageJsonLd({
      pathname: '/gbf',
      name: 'Granblue Fantasy Planning Library',
      description: 'A curated collection of practical Granblue Fantasy planning resources.',
      items: (loaderData ?? []).filter((page) => page.indexable !== false).map((page) => ({ pathname: `/gbf/${page.slug}`, name: page.hubTitle }))
    })
  }),
  component: GbfHubPage
});

const sections = [
  { category: 'core', title: 'Core planning guides', description: 'Build the structural record behind your roster, grids, and teams.', icon: Layers3 },
  { category: 'workflow', title: 'Workflows and checklists', description: 'Keep recurring work, events, exports, and long-term audits organized.', icon: ClipboardList },
  { category: 'template', title: 'Manual planning templates', description: 'Use copyable formats when a lightweight planning document is enough.', icon: FileText }
] as const;

function GbfHubPage() {
  const pages = Route.useLoaderData();

  return (
    <main className="app-page space-y-8 px-4 pb-12 pt-10 sm:px-6 lg:pt-14">
      <header className="app-surface-elevated grid gap-8 p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="max-w-3xl">
          <p className="app-eyebrow">Planning resources · library hub</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Granblue Fantasy Planning Library</h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">A curated collection of operational manuals for roster, grid, team, setup, sync, export, and backup planning.</p>
        </div>
        <div className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-1">
          <div className="rounded-lg border border-border bg-muted/35 px-4 py-3"><p className="app-eyebrow">Guides</p><p className="mt-1 text-xl font-semibold tabular-nums">{pages.length}</p></div>
          <div className="rounded-lg border border-border bg-muted/35 px-4 py-3"><p className="app-eyebrow">Access</p><p className="mt-1 font-medium">Public reference</p></div>
        </div>
      </header>

      <section className="app-surface grid gap-3 p-5 sm:grid-cols-[auto_1fr] sm:items-start">
        <span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary"><LockKeyhole aria-hidden="true" className="size-4" /></span>
        <div><p className="font-semibold">Privacy-first policy</p><p className="mt-1 text-sm leading-6 text-muted-foreground">No email, username, or game credentials are collected. Roster data remains isolated behind private Token + PIN access.</p></div>
      </section>

      <div className="space-y-8">
        {sections.map(({ category, title, description, icon: Icon }) => {
          const categoryPages = pages.filter((page) => page.hubCategory === category);
          return (
            <section key={category} className="space-y-4" aria-labelledby={`${category}-heading`}>
              <header className="flex items-end justify-between gap-4 border-b border-border pb-3">
                <div><p className="app-eyebrow">{categoryPages.length} guides</p><h2 id={`${category}-heading`} className="mt-1 text-2xl font-semibold tracking-tight">{title}</h2><p className="mt-1 text-sm text-muted-foreground">{description}</p></div>
                <Icon aria-hidden="true" className="hidden size-5 text-primary sm:block" />
              </header>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {categoryPages.map((page) => (
                  <Link key={page.slug} to="/gbf/$slug" params={{ slug: page.slug }} preload="intent" className="app-surface group flex h-full flex-col p-5 transition-colors hover:border-primary/60">
                    <div className="flex items-start justify-between gap-3"><span className="badge badge-outline badge-sm">{page.hubBadge}</span><ArrowRight aria-hidden="true" className="size-4 text-primary opacity-60 transition-transform group-hover:translate-x-1" /></div>
                    <h3 className="mt-5 text-base font-semibold leading-6">{page.hubTitle}</h3>
                    <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{page.hubDescription}</p>
                    <span className="mt-5 text-xs font-semibold uppercase tracking-[0.12em] text-primary">Read manual</span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <section className="app-surface-elevated grid gap-5 p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
        <div><p className="app-eyebrow">Private workspace</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">Ready to start planning your account?</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Create a private roster partition, import public registry data, and export structured JSON when you need a tactical review.</p></div>
        <div className="flex flex-wrap gap-2"><Link to="/welcome" className="btn btn-primary">Create private account</Link><Link to="/login" className="btn btn-outline">Log in</Link></div>
      </section>
    </main>
  );
}
