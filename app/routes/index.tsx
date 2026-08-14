import React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { MarketingLanding } from '../lib/components/marketing-landing';
import { resolveRouteSession } from '../lib/route-session';
import { buildCanonicalUrl } from '../lib/site';

export const Route = createFileRoute('/')({
  loader: () => resolveRouteSession(),
  head: () => ({
    meta: [
      { title: 'Mikhagbf | Granblue Fantasy Planning Workspace' },
      { name: 'description', content: 'Plan Granblue Fantasy rosters, weapon grids, teams, recurring work, and public Setup Guides in one privacy-first workspace.' }
    ],
    links: [{ rel: 'canonical', href: buildCanonicalUrl('/', 'https://gbfroster.mikuy.my.id') }]
  }),
  component: HomePage
});

function HomePage() {
  const session = Route.useLoaderData();
  return <MarketingLanding authenticated={session.status === 'authenticated'} />;
}
