import React from 'react';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { AlertCircle, ArrowRight, CheckCircle2, Grid2X2, Sparkles, Swords, Users } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress, ProgressLabel } from '@/components/ui/progress';
import { apiFetch, resolveLoaderRequest, type ServerLoaderContext } from '../lib/api-fetch';
import { MarketingLanding } from '../lib/components/marketing-landing';
import { PageHeader } from '../lib/components/page-header';
import { resolveRouteSession } from '../lib/route-session';
import { loadDashboardData } from '../lib/server-loader-data';
import type { DashboardData } from '../lib/services/dashboard';

type Task = {
  frequency: 'daily' | 'weekly' | 'monthly';
  status: { is_completed: boolean };
};

type ReadinessFix = {
  element: string;
  severity: string;
  message: string;
  fixHref?: string;
};

type ReadinessResponse = {
  aiExportReady: boolean;
  nextFixes: ReadinessFix[];
};

export const Route = createFileRoute('/')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }): Promise<DashboardData> => {
    const session = await resolveRouteSession();
    if (session.status === 'anonymous') throw redirect({ href: '/landing' });
    if (session.status === 'error') throw new Error('Authentication service unavailable.');

    if (resolveLoaderRequest(serverContext)) {
      try {
        const data = await loadDashboardData();
        if (!data) throw redirect({ href: '/landing' });
        return data;
      } catch (error) {
        if (error instanceof Response) throw error;
        console.error('[dashboard] SSR data load failed', error);
        throw new Error('Dashboard data could not be loaded. Please try again.');
      }
    }

    try {
      const [
        charOwnedRes,
        charRegistryRes,
        wepOwnedRes,
        wepRegistryRes,
        sumOwnedRes,
        sumRegistryRes,
        teamsRes,
        gridsRes,
        tasksRes,
        readinessRes
      ] = await Promise.all([
        apiFetch('/api/characters?owned=true&limit=1', undefined, serverContext),
        apiFetch('/api/characters?limit=1', undefined, serverContext),
        apiFetch('/api/weapons?owned=true&limit=1', undefined, serverContext),
        apiFetch('/api/weapons?limit=1', undefined, serverContext),
        apiFetch('/api/summons?owned=true&limit=1', undefined, serverContext),
        apiFetch('/api/summons?limit=1', undefined, serverContext),
        apiFetch('/api/teams', undefined, serverContext),
        apiFetch('/api/grids', undefined, serverContext),
        apiFetch('/api/recurring-tasks', undefined, serverContext),
        apiFetch('/api/readiness', undefined, serverContext)
      ]);

      const responses = [
        charOwnedRes,
        charRegistryRes,
        wepOwnedRes,
        wepRegistryRes,
        sumOwnedRes,
        sumRegistryRes,
        teamsRes,
        gridsRes,
        tasksRes,
        readinessRes
      ];
      const hasUnauthorizedResponse = responses.some((response) => response.status === 401);
      const hasServerError = responses.some((response) => !response.ok && response.status !== 401);

      const rawData = await Promise.all([
        charOwnedRes.ok ? charOwnedRes.json() : { total: 0 },
        charRegistryRes.ok ? charRegistryRes.json() : { total: 0 },
        wepOwnedRes.ok ? wepOwnedRes.json() : { total: 0 },
        wepRegistryRes.ok ? wepRegistryRes.json() : { total: 0 },
        sumOwnedRes.ok ? sumOwnedRes.json() : { total: 0 },
        sumRegistryRes.ok ? sumRegistryRes.json() : { total: 0 },
        teamsRes.ok ? teamsRes.json() : { data: [] },
        gridsRes.ok ? gridsRes.json() : { data: [] },
        tasksRes.ok ? tasksRes.json() : { data: [] },
        readinessRes.ok ? readinessRes.json() : { data: { aiExportReady: false, nextFixes: [] } }
      ]);

      return {
        charactersTotal: (rawData[0] as { total: number }).total ?? 0,
        registryCharactersTotal: (rawData[1] as { total: number }).total ?? 0,
        weaponsTotal: (rawData[2] as { total: number }).total ?? 0,
        registryWeaponsTotal: (rawData[3] as { total: number }).total ?? 0,
        summonsTotal: (rawData[4] as { total: number }).total ?? 0,
        registrySummonsTotal: (rawData[5] as { total: number }).total ?? 0,
        teams: (rawData[6] as { data: any[] }).data ?? [],
        grids: (rawData[7] as { data: any[] }).data ?? [],
        tasks: (rawData[8] as { data: any[] }).data ?? [],
        readiness: (rawData[9] as { data: ReadinessResponse }).data ?? { aiExportReady: false, nextFixes: [] },
        authState: hasUnauthorizedResponse ? 'unauthenticated' : hasServerError ? 'error' : 'authenticated',
        error: hasServerError ? 'Some dashboard data could not be loaded. Please try again.' : undefined
      };
    } catch (err: any) {
      return {
        charactersTotal: 0,
        registryCharactersTotal: 0,
        weaponsTotal: 0,
        registryWeaponsTotal: 0,
        summonsTotal: 0,
        registrySummonsTotal: 0,
        teams: [],
        grids: [],
        tasks: [],
        readiness: { aiExportReady: false, nextFixes: [] },
        authState: 'error',
        error: err instanceof Error ? err.message : 'Dashboard data could not be loaded. Please try again.'
      };
    }
  },
  head: () => ({
    meta: [
      { title: 'Mikhagbf | GBF Roster & Grid Manager' },
      { name: 'description', content: 'Plan Granblue Fantasy grids, teams, weapons, summons, tasks, and structured roster exports in one private workspace with Token + PIN login.' }
    ]
  }),
  component: DashboardPage
});

const quickActions = [
  { href: '/sync-tool', label: 'Sync registry', description: 'Import GBF Wiki character, weapon, and summon catalog data.' },
  { href: '/roster/characters', label: 'Manage roster', description: 'Mark owned characters and add role or readiness notes.' },
  { href: '/roster/weapons', label: 'Add copy state', description: 'Record weapon and summon copies before building grids.' },
  { href: '/grids', label: 'Build grids', description: 'Create element grids from your real roster and copy state.' },
  { href: '/export', label: 'Export for analysis', description: 'Build structured roster JSON for external AI review.' },
  { href: '/backup', label: 'Backup data', description: 'Save a database backup before destructive changes.' }
] as const;

function DashboardPage() {
  const data = Route.useLoaderData();

  const teamData = data.teams ?? [];
  const gridData = data.grids ?? [];
  const taskData = data.tasks ?? [];

  const counts = {
    characters: data.charactersTotal ?? 0,
    weapons: data.weaponsTotal ?? 0,
    summons: data.summonsTotal ?? 0,
    teams: teamData.length,
    grids: gridData.length,
    completeTeams: teamData.filter(
      (t) => t.gridId && t.mcClass.trim() && (t.mcSkills ?? []).filter(Boolean).length > 0 && (t.characters ?? []).length > 0
    ).length,
    completeGrids: gridData.filter((g) => g.weaponCount > 0 && g.summonCount > 0 && g.highlanderReady).length,
    incompleteGrids: gridData.filter((g) => !(g.weaponCount > 0 && g.summonCount > 0 && g.highlanderReady)).length,
    daily: {
      complete: taskData.filter((t) => t.frequency === 'daily' && t.status?.is_completed).length,
      total: taskData.filter((t) => t.frequency === 'daily').length
    },
    weekly: {
      complete: taskData.filter((t) => t.frequency === 'weekly' && t.status?.is_completed).length,
      total: taskData.filter((t) => t.frequency === 'weekly').length
    },
    monthly: {
      complete: taskData.filter((t) => t.frequency === 'monthly' && t.status?.is_completed).length,
      total: taskData.filter((t) => t.frequency === 'monthly').length
    }
  };

  const registrySynced =
    (data.registryCharactersTotal ?? 0) > 0 &&
    (data.registryWeaponsTotal ?? 0) > 0 &&
    (data.registrySummonsTotal ?? 0) > 0;
  const ownedCharacters = counts.characters > 0;
  const ownedCopies = counts.weapons > 0 || counts.summons > 0;
  const hasGrid = counts.grids > 0;
  const hasTeam = counts.teams > 0;

  const onboardingSteps = [
    {
      label: 'Account created',
      description: 'Your authenticated account is ready to store roster data.',
      complete: true,
      href: '/profile',
      action: 'Open account'
    },
    {
      label: 'Token + PIN saved',
      description: 'Keep your one-time recovery token stored safely with your PIN. The app cannot recover a lost token.',
      complete: true,
      href: '/profile',
      action: 'Review profile'
    },
    {
      label: 'Sync wiki registry',
      description: 'Populate the shared GBF Wiki registry for characters, weapons, and summons.',
      complete: registrySynced,
      href: '/sync-tool',
      action: 'Go to Sync Tool'
    },
    {
      label: 'Mark owned characters',
      description: 'Mark owned characters and add level, awakening, role, or note context where useful.',
      complete: ownedCharacters,
      href: '/roster/characters',
      action: 'Manage roster'
    },
    {
      label: 'Add weapon/summon copies',
      description: 'Record copy counts, plus marks, skill levels, AX skills, and summon utility before building grids.',
      complete: ownedCopies,
      href: '/roster/weapons',
      secondaryHref: '/roster/summons',
      action: 'Add weapon copies',
      secondaryAction: 'Add summon copies'
    },
    {
      label: 'Build first grid',
      description: 'Create a grid so teams and readiness checks have something to evaluate.',
      complete: hasGrid,
      href: '/grids',
      action: 'Build grid'
    },
    {
      label: 'Create first team',
      description: 'Link a grid and assign characters to create a complete team.',
      complete: hasTeam,
      href: '/teams',
      action: 'Create team'
    },
    {
      label: 'Export or share roster',
      description: 'Generate structured JSON for external AI analysis or manage your public share link.',
      complete: false,
      href: '/export',
      secondaryHref: '/profile',
      action: 'Export roster',
      secondaryAction: 'Share roster'
    },
    {
      label: 'Back up before destructive changes',
      description: 'Download a backup before restore, setup reset, starter account creation, or major manual edits.',
      complete: false,
      href: '/backup',
      secondaryHref: '/setup',
      action: 'Open backup',
      secondaryAction: 'Setup utilities'
    }
  ];

  const onboardingCompleteCount = onboardingSteps.filter((s) => s.complete).length;
  const onboardingIncompleteCount = onboardingSteps.length - onboardingCompleteCount;
  const showOnboardingHint = onboardingIncompleteCount > onboardingCompleteCount;

  const readinessReady = Boolean(data.readiness?.aiExportReady);
  const nextFixes = data.readiness?.nextFixes ?? [];
  const isEmptyAccount = counts.characters === 0 && counts.weapons === 0 && counts.summons === 0;
  const isUnauthenticated = data.authState === 'unauthenticated';
  const hasDataError = data.authState === 'error';
  const progressPercent = Math.round((onboardingCompleteCount / onboardingSteps.length) * 100);
  const nextStep = onboardingSteps.find((step) => !step.complete) ?? onboardingSteps[onboardingSteps.length - 1];
  const taskSummary = [
    { label: 'Daily', value: counts.daily },
    { label: 'Weekly', value: counts.weekly },
    { label: 'Monthly', value: counts.monthly }
  ];
  const percent = (current: number, total: number) => total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
  const completedTasks = counts.daily.complete + counts.weekly.complete + counts.monthly.complete;
  const totalTasks = counts.daily.total + counts.weekly.total + counts.monthly.total;
  const statCards = [
    { label: 'Characters', current: counts.characters, total: data.registryCharactersTotal ?? 0, href: '/roster/characters', icon: Users },
    { label: 'Weapons', current: counts.weapons, total: data.registryWeaponsTotal ?? 0, href: '/roster/weapons', icon: Swords },
    { label: 'Summons', current: counts.summons, total: data.registrySummonsTotal ?? 0, href: '/roster/summons', icon: Sparkles },
    { label: 'Ready grids', current: counts.completeGrids, total: counts.grids, href: '/readiness', icon: Grid2X2 }
  ] as const;

  if (isUnauthenticated) {
    return <MarketingLanding />;
  }

  return (
    <div className="app-page space-y-8 pb-10">
      <PageHeader eyebrow="Planning desk" title="Your account, in view." description="A working snapshot of roster coverage, build readiness, and the next useful thing to do." actions={<><Badge variant={readinessReady ? 'default' : 'outline'} className={readinessReady ? 'border-success/30 bg-success/10 text-success' : 'border-warning/30 bg-warning/10 text-warning'}>{readinessReady ? 'Export ready' : 'Review setup'}</Badge><Link to="/export" className={buttonVariants({ variant: 'default' })}>Open export <ArrowRight /></Link></>} />

      {hasDataError && <Alert variant="destructive"><AlertCircle className="size-4" /><div><AlertTitle>Dashboard data unavailable.</AlertTitle><AlertDescription>{data.error}</AlertDescription></div><Button type="button" variant="outline" size="sm" className="ml-auto" onClick={() => window.location.reload()}>Retry</Button></Alert>}

      {!hasDataError && isEmptyAccount ? <section className="app-surface-elevated grid gap-8 p-6 sm:p-10 lg:grid-cols-[1fr_0.8fr] lg:items-start"><div><p className="app-eyebrow">Fresh workspace</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Start with the registry, then make it yours.</h2><p className="mt-4 max-w-2xl text-base leading-7 text-base-content/80">Your account is empty. Sync the GBF Wiki registry, restore a previous backup, or intentionally create the Rank 120 Wind Omega starter account.</p><div className="mt-7 flex flex-wrap gap-3"><Link to="/sync-tool" className="btn btn-primary">Sync catalog</Link><Link to="/backup" className="btn btn-outline">Restore backup</Link><Link to="/setups" className="btn btn-ghost">Browse guides</Link></div></div><div className="rounded-xl border border-base-content/10 bg-base-100/35 p-5"><p className="text-sm font-semibold">First planning pass</p><ol className="mt-4 space-y-4 text-sm">{['Sync the shared registry', 'Mark the roster you own', 'Build a first grid or team'].map((label, index) => <li key={label} className="flex items-start gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">{index + 1}</span><span className="pt-0.5 text-base-content/70">{label}</span></li>)}</ol></div></section> : !hasDataError && <>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Account collection summary">
          {statCards.map(({ label, current, total, href, icon: Icon }) => {
            const progress = percent(current, total);
            return <Link key={label} to={href as any} className="group rounded-xl border border-border bg-card p-4 shadow-xs transition hover:border-primary/40 hover:shadow-sm">
              <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{current}<span className="ml-1 text-sm font-normal text-muted-foreground">/ {total}</span></p></div><span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary"><Icon aria-hidden="true" className="size-4" /></span></div>
              <Progress value={progress} className="mt-4 gap-2"><ProgressLabel className="text-xs text-muted-foreground">Coverage</ProgressLabel><span className="ml-auto text-xs tabular-nums text-muted-foreground">{progress}%</span></Progress>
            </Link>;
          })}
        </section>

        <section className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(19rem,0.65fr)]">
          <div className="app-surface-elevated p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="app-eyebrow">Next decision</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">{nextStep?.label}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-base-content/80">{nextStep?.description}</p></div><Link to={nextStep?.href as any} className="btn btn-primary">{nextStep?.action}</Link></div>
            <div className="mt-7 flex items-end justify-between gap-4"><div><p className="text-sm font-medium">Account readiness</p><p className="mt-1 text-sm text-base-content/75">{onboardingCompleteCount} of {onboardingSteps.length} milestones complete</p></div><p className="text-2xl font-semibold text-primary">{progressPercent}%</p></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-base-300"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${progressPercent}%` }} /></div>
            {showOnboardingHint && <p className="mt-4 rounded-xl border border-info/20 bg-info/10 px-4 py-3 text-sm text-base-content/75">Start by syncing the registry. It gives the rest of the workspace something reliable to work from.</p>}
            <ol className="mt-6 divide-y divide-base-content/10">{onboardingSteps.slice(0, 6).map((step, index) => <li key={step.label} className="flex flex-wrap items-center gap-3 py-3"><span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${step.complete ? 'bg-success/15 text-success' : 'bg-base-300 text-base-content/55'}`}>{step.complete ? '✓' : index + 1}</span><span className={`min-w-0 flex-1 text-sm ${step.complete ? 'text-base-content/55 line-through' : 'font-medium'}`}>{step.label}</span><span className={`badge badge-sm ${step.complete ? 'badge-success badge-outline' : 'badge-ghost'}`}>{step.complete ? 'Done' : 'Next'}</span>{!step.complete && <Link to={step.href as any} className="btn btn-ghost btn-sm text-primary">Open</Link>}</li>)}</ol>
          </div>

          <div className="space-y-4">
            <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Build health</p><h2 className="mt-2 text-xl font-semibold">Grid readiness</h2></div><Link to="/readiness" className="btn btn-ghost btn-sm">Details</Link></div><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl bg-success/10 p-4"><p className="text-sm text-base-content/65">Complete</p><p className="mt-1 text-2xl font-semibold text-success">{counts.completeGrids}</p></div><div className="rounded-xl bg-warning/10 p-4"><p className="text-sm text-base-content/65">Needs review</p><p className="mt-1 text-2xl font-semibold text-warning">{counts.incompleteGrids}</p></div></div><div className="mt-5 space-y-2">{nextFixes.slice(0, 3).map((fix) => <div key={`${fix.element}-${fix.message}`} className="flex items-start gap-2 text-sm"><span className={`badge badge-sm ${fix.severity === 'Warning' ? 'badge-warning' : 'badge-error'}`}>{fix.element}</span><span className="text-base-content/70">{fix.message}</span></div>)}{!nextFixes.length && <p className="text-sm text-base-content/60">No setup blockers found.</p>}</div></section>
            <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Routine</p><h2 className="mt-2 text-xl font-semibold">Task pulse</h2></div><Link to="/recurring-tasks" className="btn btn-ghost btn-sm">Open tasks</Link></div><Progress value={percent(completedTasks, totalTasks)} className="mt-5"><ProgressLabel>{completedTasks} completed</ProgressLabel><span className="ml-auto text-sm tabular-nums text-muted-foreground">{totalTasks} active</span></Progress><div className="mt-4 grid grid-cols-3 gap-2 text-center">{taskSummary.map(({ label, value }) => <div key={label} className="rounded-lg border border-border bg-muted/45 p-2.5"><p className="text-[0.65rem] uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 text-base font-semibold tabular-nums">{value.complete}/{value.total}</p></div>)}</div></section>
            <section className="app-surface p-5"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">Workspace</p><h2 className="mt-2 text-xl font-semibold">Current signals</h2></div><CheckCircle2 aria-hidden="true" className="size-5 text-muted-foreground" /></div><ul className="mt-4 divide-y divide-border text-sm"><li className="flex items-center justify-between gap-4 py-3"><span className="text-muted-foreground">Roster records owned</span><strong className="tabular-nums">{counts.characters + counts.weapons + counts.summons}</strong></li><li className="flex items-center justify-between gap-4 py-3"><span className="text-muted-foreground">Builds configured</span><strong className="tabular-nums">{counts.grids + counts.teams}</strong></li><li className="flex items-center justify-between gap-4 py-3"><span className="text-muted-foreground">Readiness blockers</span><strong className="tabular-nums">{nextFixes.length}</strong></li></ul><p className="mt-3 text-xs leading-5 text-muted-foreground">The app does not currently store a timestamped activity feed, so this panel reports live account signals only.</p></section>
          </div>
        </section>

            <section className="app-surface p-5 sm:p-7"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="app-eyebrow">Shortcuts</p><h2 className="mt-2 text-2xl font-semibold">Move the account forward</h2></div><p className="text-sm text-base-content/75">Keep the next action close.</p></div><div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{quickActions.slice(0, 6).map((action) => <Link key={action.href} to={action.href as any} className="group rounded-xl border border-base-content/10 bg-base-100/35 p-4 hover:border-primary/40 hover:bg-primary/5 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"><p className="font-semibold">{action.label}</p><p className="mt-1 text-sm leading-6 text-base-content/75">{action.description}</p><span className="mt-4 block text-sm font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">Open →</span></Link>)}</div></section>
      </>}
    </div>
  );
}
