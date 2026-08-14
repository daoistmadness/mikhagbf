import React from 'react';
import { ArrowLeft, BookOpen, CircleHelp, LockKeyhole } from 'lucide-react';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { CopyTemplateButton } from '../../lib/components/copy-template-button';
import { RelatedContent } from '../../lib/components/related-content';
import { getGbfPage, resolveGbfPages } from '../../lib/content/gbf-pages';
import { getPublicRelatedGbfSlugs } from '../../lib/content/setup-guides';
import { buildBreadcrumbJsonLd, buildSeoHead } from '../../lib/seo';
import { loadPublicSetupGuides } from '../../lib/setup-guide.functions';

export const Route = createFileRoute('/gbf/$slug')({
  loader: async ({ params }) => {
    const page = getGbfPage(params.slug);
    if (!page) throw notFound();

    const publicSetupGuides = await loadPublicSetupGuides();
    const relatedSetups = publicSetupGuides.filter((guide) => getPublicRelatedGbfSlugs(guide).includes(page.slug));
    return { page, relatedSetups };
  },
  head: ({ loaderData, params }) => buildSeoHead({
    title: loaderData ? `${loaderData.page.title} | Mikhagbf` : 'GBF Guide | Mikhagbf',
    description: loaderData?.page.intro ?? 'Granblue Fantasy planning guide.',
    pathname: `/gbf/${params.slug}`,
    type: 'article',
    structuredData: loaderData ? buildBreadcrumbJsonLd([
      { pathname: '/', name: 'Home' },
      { pathname: '/gbf', name: 'Planning Library' },
      { pathname: `/gbf/${params.slug}`, name: loaderData.page.h1 }
    ]) : undefined
  }),
  component: GbfDetailPage
});

function GbfDetailPage() {
  const { page, relatedSetups } = Route.useLoaderData();

  return (
    <main className="app-page space-y-6 px-4 py-8 sm:px-6 lg:py-10">
      <nav className="breadcrumbs text-sm" aria-label="Breadcrumbs"><ul><li><Link to="/">Home</Link></li><li><Link to="/gbf">Planning Library</Link></li><li aria-current="page">{page.h1}</li></ul></nav>

      <header className="app-surface-elevated grid gap-5 p-6 sm:p-8 lg:grid-cols-[auto_1fr] lg:items-start">
        <span className="grid size-11 place-items-center rounded-xl border border-primary/25 bg-primary/10 text-primary"><BookOpen aria-hidden="true" className="size-5" /></span>
        <div><div className="flex flex-wrap items-center gap-2"><p className="app-eyebrow">{page.hubBadge}</p><span className="badge badge-outline badge-sm">Public reference</span></div><h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{page.h1}</h1><p className="mt-3 max-w-3xl text-base leading-7 text-muted-foreground">{page.intro}</p></div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="space-y-4">
          {page.sections.map((section, index) => (
            <section key={section.title} className="app-surface p-5 sm:p-6">
              <div className="flex items-start gap-3"><span className="font-mono text-sm text-primary">0{index + 1}</span><div><h2 className="text-xl font-semibold">{section.title}</h2><p className="mt-3 whitespace-pre-line text-sm leading-7 text-muted-foreground">{section.content}</p></div></div>
            </section>
          ))}

          {page.template && (
            <section className="app-surface p-5 sm:p-6" aria-labelledby="copyable-template-heading">
              <div className="flex items-start gap-3">
                <span className="font-mono text-sm text-primary">T</span>
                <div className="min-w-0 flex-1">
                  <h2 id="copyable-template-heading" className="text-xl font-semibold">Copyable Markdown template</h2>
                  <p className="mt-3 text-sm leading-7 text-muted-foreground">Copy this public blank structure into a private document, then replace placeholders with your own account context. The page never fills it from a user roster.</p>
                  <div className="mt-5"><CopyTemplateButton value={page.template.markdown} /></div>
                  <pre className="mt-5 max-h-[34rem] overflow-auto rounded-xl border border-border bg-muted/35 p-4 text-xs leading-6 text-foreground"><code>{page.template.markdown}</code></pre>
                  <div className="mt-6 grid gap-3 border-t border-border pt-5 sm:grid-cols-2">
                    {page.template.fields.map((field) => (
                      <div key={field.name} className="rounded-lg border border-border bg-background/40 p-3">
                        <h3 className="text-sm font-semibold">{field.name}</h3>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">{field.explanation}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        <aside className="app-surface h-fit p-5 lg:sticky lg:top-6">
          <div className="flex items-center gap-2"><CircleHelp aria-hidden="true" className="size-4 text-primary" /><h2 className="text-sm font-semibold">Common questions</h2></div>
          <div className="mt-4 divide-y divide-border">{page.faq.map((item) => <div key={item.question} className="py-4 first:pt-0 last:pb-0"><h3 className="text-sm font-medium">{item.question}</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{item.answer}</p></div>)}</div>
          <div className="mt-5 border-t border-border pt-4"><p className="app-eyebrow">Next step</p><p className="mt-2 text-sm leading-6 text-muted-foreground">Use the private workspace to record your own account state when this reference is relevant.</p><Link to="/welcome" className="btn btn-primary btn-sm mt-4"><LockKeyhole aria-hidden="true" className="size-4" /> Open workspace</Link></div>
        </aside>
      </div>

      <RelatedContent setupGuides={relatedSetups} />

      <Link to="/gbf" className="btn btn-outline"><ArrowLeft aria-hidden="true" className="size-4" /> Back to library</Link>
    </main>
  );
}
