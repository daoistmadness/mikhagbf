import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { apiFetch, type ServerLoaderContext } from '../lib/api-fetch';
import { MarketingLanding } from '../lib/components/marketing-landing';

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

type DashboardData = {
  charactersTotal: number;
  registryCharactersTotal: number;
  weaponsTotal: number;
  registryWeaponsTotal: number;
  summonsTotal: number;
  registrySummonsTotal: number;
  teams: Array<{ gridId: number | null; mcClass: string; mcSkills: string[]; characters: Array<unknown> }>;
  grids: Array<{ weaponCount: number; summonCount: number; highlanderReady: boolean }>;
  tasks: Task[];
  readiness: ReadinessResponse;
  authState: 'authenticated' | 'unauthenticated' | 'error';
  error?: string;
};

export const Route = createFileRoute('/')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }): Promise<DashboardData> => {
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

  if (isUnauthenticated) {
    return <MarketingLanding />;
  }

  return (
    <div className="max-w-7xl space-y-8">
      <div className="breadcrumbs text-sm">
        <ul>
          <li><span>Home</span></li>
        </ul>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">Dashboard</p>
          {readinessReady ? (
            <span className="badge badge-success badge-sm">Export ready</span>
          ) : (
            <span className="badge badge-warning badge-sm">Review setup gaps</span>
          )}
        </div>
        <h1 className="text-3xl font-bold text-base-content sm:text-4xl">GBF roster manager</h1>
        <p className="max-w-3xl text-base-content/70">
          Track account state, follow the next setup step, build grids and teams, and generate structured exports for external AI analysis.
        </p>
      </section>

      {hasDataError && (
        <div className="alert alert-error shadow-sm" role="alert">
          <div>
            <p className="font-bold">Dashboard data unavailable.</p>
            <p className="text-sm">{data.error}</p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => window.location.reload()}>Retry</button>
        </div>
      )}

      {!hasDataError && <section className="card border border-base-200 bg-base-100 shadow-sm">
        <div className="card-body gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="card-title text-lg">Account setup</h2>
              <p className="text-sm text-base-content/60">Follow these steps to turn a fresh account into a useful GBF planning workspace.</p>
            </div>
            <span className="badge badge-primary badge-sm">
              {onboardingCompleteCount}/{onboardingSteps.length} complete
            </span>
          </div>

          {showOnboardingHint && (
            <div className="alert alert-info" role="note">
              <div>
                <p className="font-semibold">Start by syncing the GBF Wiki registry. After that, you can mark owned characters, weapons, and summons.</p>
              </div>
            </div>
          )}

          <ol className="grid gap-3 md:grid-cols-2">
            {onboardingSteps.map((step, index) => (
              <li
                key={step.label}
                className={`rounded-box border p-4 transition-colors ${
                  step.complete ? 'border-success/20 bg-success/10' : 'border-base-200 bg-base-200/20'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-content">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-base-content">{step.label}</h3>
                        <span className={`badge badge-sm ${step.complete ? 'badge-success' : 'badge-outline'}`}>
                          {step.complete ? 'Done' : 'Pending'}
                        </span>
                      </div>
                      <p className="mt-1 text-sm leading-5 text-base-content/70">{step.description}</p>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link to={step.href as any} className="btn btn-primary btn-sm min-h-9">
                    {step.action}
                  </Link>
                  {step.secondaryHref && (
                    <Link to={step.secondaryHref as any} className="btn btn-outline btn-sm min-h-9">
                      {step.secondaryAction}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>}

      {hasDataError ? null : isEmptyAccount ? (
        <section className="card bg-base-100 border border-base-200 shadow-sm">
          <div className="card-body p-8 gap-6 items-center text-center max-w-2xl mx-auto">
            <div className="bg-primary/10 p-4 rounded-full">
              <svg className="h-12 w-12 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-7.714 2.143L11 21l-2.286-6.857L1 12l7.714-2.143L11 3z" />
              </svg>
            </div>
            <div className="space-y-2">
              <h2 className="card-title text-3xl font-bold justify-center">Welcome to GBF Roster Manager</h2>
              <p className="text-base-content/70 text-lg">
                Your account is currently empty. Start by syncing GBF Wiki registry data, restore a previous backup, or intentionally create the Rank 120 Wind Omega starter account.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 w-full justify-center pt-4">
              <Link to="/sync-tool" className="btn btn-primary btn-lg px-8">Sync Catalog from Wiki</Link>
              <Link to="/backup" className="btn btn-outline btn-lg px-8">Upload Backup JSON</Link>
              <Link to="/setups" className="btn btn-outline btn-lg px-8">Browse Setup Guides</Link>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="stats stats-vertical bg-base-100 border border-base-200 shadow-sm">
              <div className="stat">
                <div className="stat-title">Owned characters</div>
                <div className="stat-value text-primary">{counts.characters}</div>
                <div className="stat-desc">Roster coverage for exports</div>
              </div>
            </div>
            <div className="stats stats-vertical bg-base-100 border border-base-200 shadow-sm">
              <div className="stat">
                <div className="stat-title">Owned weapons</div>
                <div className="stat-value text-secondary">{counts.weapons}</div>
                <div className="stat-desc">Including copy states</div>
              </div>
            </div>
            <div className="stats stats-vertical bg-base-100 border border-base-200 shadow-sm">
              <div className="stat">
                <div className="stat-title">Owned summons</div>
                <div className="stat-value text-accent">{counts.summons}</div>
                <div className="stat-desc">Summon registry rows</div>
              </div>
            </div>
            <div className="stats stats-vertical bg-base-100 border border-base-200 shadow-sm">
              <div className="stat">
                <div className="stat-title">Complete teams</div>
                <div className="stat-value text-success">{counts.completeTeams}</div>
                <div className="stat-desc">{counts.teams} total teams tracked</div>
              </div>
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <div className="card bg-base-100 border border-base-200 shadow-sm">
              <div className="card-body gap-4 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="card-title text-lg">Grid health</h2>
                    <p className="text-sm text-base-content/60">Complete versus incomplete grids from the current registry.</p>
                  </div>
                  <span className="badge badge-outline shrink-0">{counts.grids} total</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-box border border-success/20 bg-success/10 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-success">Complete</p>
                    <p className="mt-1 text-2xl font-bold text-base-content">{counts.completeGrids}</p>
                  </div>
                  <div className="rounded-box border border-warning/20 bg-warning/10 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-warning">Incomplete</p>
                    <p className="mt-1 text-2xl font-bold text-base-content">{counts.incompleteGrids}</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-base-content/50">Recent / important</h3>
                  <div className="space-y-2">
                    {nextFixes.slice(0, 4).map((fix) => (
                      <div key={`${fix.element}-${fix.message}`} className="flex items-start gap-3 rounded-lg border border-base-200 bg-base-200/20 px-3 py-2 text-sm">
                        <span className={`badge badge-sm ${fix.severity === 'Warning' ? 'badge-warning' : 'badge-error'}`}>{fix.element}</span>
                        <span className="min-w-0 flex-1 text-base-content/80">{fix.message}</span>
                      </div>
                    ))}
                    {!nextFixes.length && (
                      <div className="rounded-lg border border-dashed border-base-300 bg-base-200/20 px-4 py-5 text-sm text-base-content/70">
                        <p className="font-semibold text-base-content">No setup blockers found.</p>
                        <p className="mt-1">Generate a structured export when you want to review the account in an external AI tool.</p>
                        <Link to="/export" className="btn btn-primary btn-sm mt-3 min-h-10">Open Export</Link>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="card bg-base-100 border border-base-200 shadow-sm">
                <div className="card-body p-5">
                  <h2 className="card-title text-lg">Task progress</h2>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-base-200 bg-base-200/20 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-base-content/50">Daily</p>
                      <p className="mt-1 text-xl font-bold">{counts.daily.complete}/{counts.daily.total}</p>
                    </div>
                    <div className="rounded-lg border border-base-200 bg-base-200/20 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-base-content/50">Weekly</p>
                      <p className="mt-1 text-xl font-bold">{counts.weekly.complete}/{counts.weekly.total}</p>
                    </div>
                    <div className="rounded-lg border border-base-200 bg-base-200/20 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-base-content/50">Monthly</p>
                      <p className="mt-1 text-xl font-bold">{counts.monthly.complete}/{counts.monthly.total}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card bg-base-100 border border-base-200 shadow-sm">
                <div className="card-body p-5">
                  <h2 className="card-title text-lg">Quick actions</h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {quickActions.map((action) => (
                      <Link
                        key={action.href}
                        to={action.href as any}
                        className="rounded-box border border-base-200 bg-base-200/20 p-4 transition-colors hover:border-primary hover:bg-base-200/50"
                      >
                        <p className="font-semibold text-base-content">{action.label}</p>
                        <p className="mt-1 text-sm leading-5 text-base-content/65">{action.description}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
