import React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { MarketingLanding } from '../lib/components/marketing-landing';
import { resolveRouteSession } from '../lib/route-session';
import { buildSeoHead } from '../lib/seo';

export const Route = createFileRoute('/')({
  loader: () => resolveRouteSession(),
  head: () => buildSeoHead({
    title: 'Mikhagbf | Granblue Fantasy Planning Workspace',
    description: 'Plan Granblue Fantasy rosters, weapon grids, teams, recurring work, and public Setup Guides in one privacy-first workspace.',
    pathname: '/'
  }),
  component: HomePage
});

function HomePage() {
  const session = Route.useLoaderData();
  return <MarketingLanding authenticated={session.status === 'authenticated'} />;
}
