import React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { MarketingLanding } from '../lib/components/marketing-landing';

export const Route = createFileRoute('/landing')({
  head: () => ({
    meta: [
      { title: 'Mikhagbf | GBF Roster & Grid Manager' },
      { name: 'description', content: 'Plan Granblue Fantasy grids, teams, weapons, summons, tasks, and structured roster exports in one private workspace with Token + PIN login.' }
    ]
  }),
  component: MarketingLanding
});
