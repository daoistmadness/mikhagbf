import React from 'react';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { ArrowLeft, BookOpen, CheckCircle2, Info } from 'lucide-react';
import { RelatedContent } from '../../lib/components/related-content';
import { getPublicRelatedGbfSlugs } from '../../lib/content/setup-guides';
import { resolveGbfPages } from '../../lib/content/gbf-pages';
import { loadPublicSetupGuide } from '../../lib/setup-guide.functions';
import { buildBreadcrumbJsonLd, buildSeoHead } from '../../lib/seo';

export const Route = createFileRoute('/setups/$slug')({
  loader: async ({ params }) => {
    const guide = await loadPublicSetupGuide({ data: { slug: params.slug } });
    if (!guide) throw notFound();
    return guide;
  },
  head: ({ loaderData, params }) => buildSeoHead({
    title: `${loaderData?.title ?? 'Setup Guide'} | Mikhagbf`,
    description: loaderData?.summary ?? 'Granblue Fantasy setup guide.',
    pathname: `/setups/${params.slug}`,
    type: 'article',
    structuredData: loaderData ? buildBreadcrumbJsonLd([
      { pathname: '/', name: 'Home' },
      { pathname: '/setups', name: 'Setup Guides' },
      { pathname: `/setups/${params.slug}`, name: loaderData.title }
    ]) : undefined
  }),
  component: SetupDetailPage
});

function SetupDetailPage() {
  const guide: any = Route.useLoaderData();
  const relatedPlanningGuides = resolveGbfPages(getPublicRelatedGbfSlugs(guide));
  return (
    <article className="mx-auto max-w-7xl space-y-6">
      <nav className="breadcrumbs text-sm" aria-label="Breadcrumbs">
        <ul>
          <li><Link to="/">Home</Link></li>
          <li><Link to="/setups">Setup Guides</Link></li>
          <li aria-current="page">{guide.title}</li>
        </ul>
      </nav>

      <header className="app-surface p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-primary badge-outline">{guide.element}</span>
          <span className="badge badge-outline">{guide.contentType}</span>
          <span className="badge badge-outline">{guide.difficulty}</span>
          <span className="badge badge-outline">{guide.teamType}</span>
        </div>
        <h1 className="mt-4 text-3xl font-semibold sm:text-4xl">{guide.title}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-base-content/65 sm:text-base">{guide.summary}</p>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
          {guide.tags?.map((tag: string) => (
            <span key={tag} className="badge badge-ghost border border-base-300">
              {tag}
            </span>
          ))}
          <span className="text-xs text-base-content/55">Updated {guide.updatedAt}</span>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          {guide.sections?.map((section: any) => (
            <section key={section.title} className="app-surface p-5 sm:p-6"><div className="flex items-start gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><BookOpen aria-hidden="true" className="size-4" /></span><div><h2 className="text-xl font-semibold">{section.title}</h2><p className="mt-3 whitespace-pre-line text-sm leading-7 text-base-content/75">{section.body}</p></div></div>
            </section>
          ))}

          {guide.setup && (
            <section className="app-surface p-5 sm:p-6">
              <div className="flex items-start gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-success/10 text-success"><CheckCircle2 aria-hidden="true" className="size-4" /></span><div><h2 className="text-xl font-semibold">Optional Structured Setup</h2><p className="mt-2 text-sm leading-6 text-base-content/65">Manually authored public setup notes; this block does not use private roster exports.</p></div></div>
              <dl className="mt-5 grid gap-4 border-t border-border pt-5 text-sm sm:grid-cols-2">
                {guide.setup.mcClass && <div><dt className="font-semibold">Main Character</dt><dd>{guide.setup.mcClass}</dd></div>}
                {guide.setup.mcSkills?.length && <div><dt className="font-semibold">MC Skills</dt><dd>{guide.setup.mcSkills.join(', ')}</dd></div>}
                {guide.setup.characters?.length && <div><dt className="font-semibold">Characters</dt><dd>{guide.setup.characters.map((row: any) => `${row.slot}: ${row.name}${row.role ? ` (${row.role})` : ''}`).join('; ')}</dd></div>}
                {guide.setup.weapons?.length && <div><dt className="font-semibold">Weapons</dt><dd>{guide.setup.weapons.map((row: any) => `${row.slot}: ${row.name}`).join('; ')}</dd></div>}
                {guide.setup.summons?.length && <div><dt className="font-semibold">Summons</dt><dd>{guide.setup.summons.map((row: any) => `${row.slot}: ${row.name}`).join('; ')}</dd></div>}
              </dl>
              {guide.setup.notes?.length && <ul className="mt-5 list-disc space-y-1 border-t border-border pt-5 pl-5 text-sm text-base-content/75">{guide.setup.notes.map((note: string) => <li key={note}>{note}</li>)}</ul>}
            </section>
          )}
        </div>

        <aside className="app-surface h-fit p-5 lg:sticky lg:top-6"><div className="flex items-center gap-2"><Info aria-hidden="true" className="size-4 text-primary" /><h2 className="text-sm font-semibold">Guide metadata</h2></div><dl className="mt-5 space-y-4 text-sm">
              <div><dt className="text-base-content/60">Published</dt><dd>{guide.publishedAt ?? '—'}</dd></div>
              <div><dt className="text-base-content/60">Updated</dt><dd>{guide.updatedAt}</dd></div>
              <div><dt className="text-base-content/60">Type</dt><dd>{guide.contentType} / {guide.difficulty}</dd></div>
            </dl>
        </aside>
      </div>

      <RelatedContent planningGuides={relatedPlanningGuides} />

      <Link to="/setups" className="btn btn-outline"><ArrowLeft aria-hidden="true" className="size-4" /> Back to Setup Guides</Link>
    </article>
  );
}
