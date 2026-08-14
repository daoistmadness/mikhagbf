import React from 'react';
import { BookOpen, Swords } from 'lucide-react';
import { Link } from '@tanstack/react-router';

type PlanningGuideSummary = {
  slug: string;
  hubTitle: string;
  hubDescription: string;
};

type SetupGuideSummary = {
  slug: string;
  title: string;
  summary: string;
  element?: string;
};

export function RelatedContent({ planningGuides = [], setupGuides = [] }: { planningGuides?: PlanningGuideSummary[]; setupGuides?: SetupGuideSummary[] }) {
  if (planningGuides.length === 0 && setupGuides.length === 0) return null;

  return (
    <section className="app-surface p-5 sm:p-6" aria-labelledby="related-content-heading">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><BookOpen aria-hidden="true" className="size-4" /></span>
        <div>
          <p className="app-eyebrow">Continue exploring</p>
          <h2 id="related-content-heading" className="mt-1 text-xl font-semibold">Related planning resources</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Use these public references to connect the planning concept with a concrete example.</p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {planningGuides.length > 0 && (
          <div className="rounded-xl border border-border bg-background/40 p-4">
            <div className="flex items-center gap-2"><BookOpen aria-hidden="true" className="size-4 text-primary" /><h3 className="text-sm font-semibold">Planning guide</h3></div>
            <div className="mt-3 space-y-2">
              {planningGuides.map((guide) => (
                <Link key={guide.slug} to="/gbf/$slug" params={{ slug: guide.slug }} className="block rounded-lg border border-border p-3 transition-colors hover:border-primary/60">
                  <span className="font-medium">{guide.hubTitle}</span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">{guide.hubDescription}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {setupGuides.length > 0 && (
          <div className="rounded-xl border border-border bg-background/40 p-4">
            <div className="flex items-center gap-2"><Swords aria-hidden="true" className="size-4 text-primary" /><h3 className="text-sm font-semibold">Setup example</h3></div>
            <div className="mt-3 space-y-2">
              {setupGuides.map((guide) => (
                <Link key={guide.slug} to="/setups/$slug" params={{ slug: guide.slug }} className="block rounded-lg border border-border p-3 transition-colors hover:border-primary/60">
                  <span className="font-medium">{guide.title}</span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">{guide.element ? `${guide.element} · ` : ''}{guide.summary}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
