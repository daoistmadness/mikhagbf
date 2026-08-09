<script lang="ts">
	import { invalidate } from '$app/navigation';
	import type { PageData } from './$types';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import MutationStatus from '$lib/components/MutationStatus.svelte';

	let { data }: { data: PageData } = $props();

	type Task = {
		frequency: 'daily' | 'weekly' | 'monthly';
		status: { is_completed: boolean };
	};

	type ReadinessResponse = {
		data: {
			aiExportReady: boolean;
			nextFixes: Array<{ element: string; severity: string; message: string }>;
		};
	};

	type SummaryCounts = {
		characters: number;
		weapons: number;
		summons: number;
		teams: number;
		grids: number;
		completeTeams: number;
		completeGrids: number;
		incompleteGrids: number;
		daily: { complete: number; total: number };
		weekly: { complete: number; total: number };
		monthly: { complete: number; total: number };
	};

	let loading = $state(false);
	let error = $state<string | null>(null);
	let counts = $state<SummaryCounts | null>(null);
	let readinessReady = $state(false);
	let nextFixes = $state<ReadinessResponse['data']['nextFixes']>([]);
	let status = $state<'idle' | 'saving' | 'success' | 'error'>('idle');
	let statusMessage = $state('');
	let statusTimer = $state<ReturnType<typeof setTimeout> | null>(null);

	const quickActions = [
		{ href: '/sync-tool', label: 'Sync registry', description: 'Import GBF Wiki character, weapon, and summon catalog data.' },
		{ href: '/roster/characters', label: 'Manage roster', description: 'Mark owned characters and add role or readiness notes.' },
		{ href: '/roster/weapons', label: 'Add copy state', description: 'Record weapon and summon copies before building grids.' },
		{ href: '/grids', label: 'Build grids', description: 'Create element grids from your real roster and copy state.' },
		{ href: '/export', label: 'Export for analysis', description: 'Build structured roster JSON for external AI review.' },
		{ href: '/backup', label: 'Backup data', description: 'Save a database backup before destructive changes.' }
	];

	function setStatus(next: typeof status, message = '') {
		status = next;
		statusMessage = message;
		if (statusTimer) clearTimeout(statusTimer);
		if (next === 'success') {
			statusTimer = setTimeout(() => {
				status = 'idle';
				statusMessage = '';
			}, 2000);
		}
	}

	function calculateCounts(d: PageData): SummaryCounts {
		const teamData = (d.teams ?? []) as Array<{ gridId: number | null; mcClass: string; mcSkills: string[]; characters: Array<unknown> }>;
		const gridData = (d.grids ?? []) as Array<{ weaponCount: number; summonCount: number; highlanderReady: boolean }>;
		const taskData = (d.tasks ?? []) as Task[];

		return {
			characters: d.charactersTotal ?? 0,
			weapons: d.weaponsTotal ?? 0,
			summons: d.summonsTotal ?? 0,
			teams: teamData.length,
			grids: gridData.length,
			completeTeams: teamData.filter((team) => team.gridId && team.mcClass.trim() && (team.mcSkills ?? []).filter(Boolean).length > 0 && (team.characters ?? []).length > 0).length,
			completeGrids: gridData.filter((grid) => grid.weaponCount > 0 && grid.summonCount > 0 && grid.highlanderReady).length,
			incompleteGrids: gridData.filter((grid) => !(grid.weaponCount > 0 && grid.summonCount > 0 && grid.highlanderReady)).length,
			daily: { complete: taskData.filter((task) => task.frequency === 'daily' && task.status.is_completed).length, total: taskData.filter((task) => task.frequency === 'daily').length },
			weekly: { complete: taskData.filter((task) => task.frequency === 'weekly' && task.status.is_completed).length, total: taskData.filter((task) => task.frequency === 'weekly').length },
			monthly: { complete: taskData.filter((task) => task.frequency === 'monthly' && task.status.is_completed).length, total: taskData.filter((task) => task.frequency === 'monthly').length }
		};
	}

	const onboardingSteps = $derived.by(() => {
		const registrySynced =
			(data.registryCharactersTotal ?? 0) > 0 &&
			(data.registryWeaponsTotal ?? 0) > 0 &&
			(data.registrySummonsTotal ?? 0) > 0;
		const ownedCharacters = (counts?.characters ?? 0) > 0;
		const ownedCopies = (counts?.weapons ?? 0) > 0 || (counts?.summons ?? 0) > 0;
		const hasGrid = (counts?.grids ?? 0) > 0;
		const hasTeam = (counts?.teams ?? 0) > 0;

		return [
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
	});

	const onboardingCompleteCount = $derived(onboardingSteps.filter((step) => step.complete).length);
	const onboardingIncompleteCount = $derived(onboardingSteps.length - onboardingCompleteCount);
	const showOnboardingHint = $derived(onboardingIncompleteCount > onboardingCompleteCount);

	$effect(() => {
		counts = calculateCounts(data);
		readinessReady = Boolean(data.readiness?.aiExportReady);
		nextFixes = data.readiness?.nextFixes ?? [];
		error = data.error || null;
	});

	async function loadDashboard() {
		loading = true;
		error = null;
		setStatus('saving', 'Refreshing dashboard metrics.');

		try {
			await invalidate('app:dashboard');
			if (data.error) {
				throw new Error(data.error);
			}
			setStatus('success', 'Dashboard metrics updated.');
		} catch (err: any) {
			error = err.message || 'Failed to load dashboard';
			setStatus('error', error ?? 'Failed to load dashboard');
		} finally {
			loading = false;
		}
	}
</script>

<svelte:head>
	<title>Dashboard | Mikhagbf</title>
	<meta
		name="description"
		content="Overview of your GBF account readiness, team completion, and roster stats."
	/>
</svelte:head>

<div class="max-w-7xl space-y-8">
	<Breadcrumbs items={[{ label: 'Home' }]} />

	<section class="space-y-3">
		<div class="flex flex-wrap items-center gap-3">
			<p class="text-sm font-semibold uppercase tracking-wide text-primary">Dashboard</p>
			{#if readinessReady}
				<span class="badge badge-success badge-sm">Export ready</span>
			{:else}
				<span class="badge badge-warning badge-sm">Review setup gaps</span>
			{/if}
		</div>
		<h1 class="text-3xl font-bold text-base-content sm:text-4xl">GBF roster manager</h1>
		<p class="max-w-3xl text-base-content/70">
			Track account state, follow the next setup step, build grids and teams, and generate structured exports for external AI analysis.
		</p>
	</section>

	<MutationStatus state={status} message={statusMessage} />

	<section class="card border border-base-200 bg-base-100 shadow-sm">
		<div class="card-body gap-4 p-5">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="card-title text-lg">Account setup</h2>
					<p class="text-sm text-base-content/60">Follow these steps to turn a fresh account into a useful GBF planning workspace.</p>
				</div>
				<span class="badge badge-primary badge-sm">{onboardingCompleteCount}/{onboardingSteps.length} complete</span>
			</div>

			{#if showOnboardingHint}
				<div class="alert alert-info items-start" role="note">
					<div>
						<p class="font-semibold">Start by syncing the GBF Wiki registry. After that, you can mark owned characters, weapons, and summons.</p>
					</div>
				</div>
			{/if}

			<ol class="grid gap-3 md:grid-cols-2">
				{#each onboardingSteps as step, index (step.label)}
					<li class={`rounded-box border p-4 transition-colors ${step.complete ? 'border-success/20 bg-success/10' : 'border-base-200 bg-base-200/20'}`}>
						<div class="flex items-start justify-between gap-3">
							<div class="flex min-w-0 items-start gap-3">
								<span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-content">{index + 1}</span>
								<div class="min-w-0">
									<div class="flex flex-wrap items-center gap-2">
										<h3 class="font-semibold text-base-content">{step.label}</h3>
										<span class="badge badge-sm {step.complete ? 'badge-success' : 'badge-outline'}">{step.complete ? 'Done' : 'Pending'}</span>
									</div>
									<p class="mt-1 text-sm leading-5 text-base-content/70">{step.description}</p>
								</div>
							</div>
						</div>
						<div class="mt-4 flex flex-wrap gap-2">
							<a href={step.href} class="btn btn-primary btn-sm min-h-9">{step.action}</a>
							{#if step.secondaryHref}
								<a href={step.secondaryHref} class="btn btn-outline btn-sm min-h-9">{step.secondaryAction}</a>
							{/if}
						</div>
					</li>
				{/each}
			</ol>
		</div>
	</section>

	{#if counts && counts.characters === 0 && counts.weapons === 0 && counts.summons === 0}
		<section class="card bg-base-100 border border-base-200 shadow-sm">
			<div class="card-body p-8 gap-6 items-center text-center max-w-2xl mx-auto">
				<div class="bg-primary/10 p-4 rounded-full">
					<svg class="h-12 w-12 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-7.714 2.143L11 21l-2.286-6.857L1 12l7.714-2.143L11 3z"></path>
					</svg>
				</div>

				<div class="space-y-2">
					<h2 class="card-title text-3xl font-bold justify-center">Welcome to GBF Roster Manager</h2>
					<p class="text-base-content/70 text-lg">
						Your account is currently empty. Start by syncing GBF Wiki registry data, restore a previous backup, or intentionally create the Rank 120 Wind Omega starter account from Setup.
					</p>
				</div>

				<div class="flex flex-col sm:flex-row gap-3 w-full justify-center pt-4">
					<a href="/sync-tool" class="btn btn-primary btn-lg px-8">Sync Catalog from Wiki</a>
					<a href="/backup" class="btn btn-outline btn-lg px-8">Upload Backup JSON</a>
					<a href="/setup" class="btn btn-outline btn-lg px-8">Use Starter Setup</a>
				</div>

				<div class="divider">OR</div>

				<div class="flex flex-col items-center gap-2">
					<p class="text-sm text-base-content/50">Setup utilities are destructive and account-scoped. Export a backup first if you have data to keep.</p>
					<a href="/backup" class="btn btn-ghost btn-sm">Download a backup first</a>
				</div>
			</div>
		</section>
	{:else}
	{#if error}
		<div class="alert alert-error items-start shadow-sm" role="alert">
			<div>
				<p class="font-bold">Dashboard could not refresh.</p>
				<p class="text-sm">{error}</p>
			</div>
			<button class="btn btn-outline btn-sm" onclick={loadDashboard}>Retry</button>
		</div>
	{/if}

	{#if loading && !counts}
		<section class="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-label="Loading dashboard summary">
			{#each Array(4) as _, index (index)}
				<div class="card bg-base-100 border border-base-200 shadow-sm">
					<div class="card-body gap-3 p-5">
						<div class="skeleton h-4 w-28"></div>
						<div class="skeleton h-9 w-20"></div>
						<div class="skeleton h-3 w-36"></div>
					</div>
				</div>
			{/each}
		</section>
	{/if}

	<section class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
		<div class="stats stats-vertical bg-base-100 border border-base-200 shadow-sm">
			<div class="stat">
				<div class="stat-title">Owned characters</div>
				<div class="stat-value text-primary">{counts?.characters ?? '—'}</div>
				<div class="stat-desc">Roster coverage for exports</div>
			</div>
		</div>
		<div class="stats stats-vertical bg-base-100 border border-base-200 shadow-sm">
			<div class="stat">
				<div class="stat-title">Owned weapons</div>
				<div class="stat-value text-secondary">{counts?.weapons ?? '—'}</div>
				<div class="stat-desc">Including copy states</div>
			</div>
		</div>
		<div class="stats stats-vertical bg-base-100 border border-base-200 shadow-sm">
			<div class="stat">
				<div class="stat-title">Owned summons</div>
				<div class="stat-value text-accent">{counts?.summons ?? '—'}</div>
				<div class="stat-desc">Summon registry rows</div>
			</div>
		</div>
		<div class="stats stats-vertical bg-base-100 border border-base-200 shadow-sm">
			<div class="stat">
				<div class="stat-title">Complete teams</div>
				<div class="stat-value text-success">{counts?.completeTeams ?? '—'}</div>
				<div class="stat-desc">{counts?.teams ?? 0} total teams tracked</div>
			</div>
		</div>
	</section>

	<section class="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
		<div class="card bg-base-100 border border-base-200 shadow-sm">
			<div class="card-body gap-4 p-5">
				<div class="flex items-center justify-between gap-3">
					<div>
						<h2 class="card-title text-lg">Grid health</h2>
						<p class="text-sm text-base-content/60">Complete versus incomplete grids from the current registry.</p>
					</div>
					<span class="badge badge-outline shrink-0">{counts?.grids ?? 0} total</span>
				</div>
				<div class="grid gap-3 sm:grid-cols-2">
					<div class="rounded-box border border-success/20 bg-success/10 p-4">
						<p class="text-xs font-semibold uppercase tracking-wide text-success">Complete</p>
						<p class="mt-1 text-2xl font-bold text-base-content">{counts?.completeGrids ?? '—'}</p>
					</div>
					<div class="rounded-box border border-warning/20 bg-warning/10 p-4">
						<p class="text-xs font-semibold uppercase tracking-wide text-warning">Incomplete</p>
						<p class="mt-1 text-2xl font-bold text-base-content">{counts?.incompleteGrids ?? '—'}</p>
					</div>
				</div>
				<div class="space-y-2">
					<h3 class="text-sm font-semibold uppercase tracking-wide text-base-content/50">Recent / important</h3>
					<div class="space-y-2">
						{#each nextFixes.slice(0, 4) as fix (fix.element + fix.message)}
							<div class="flex items-start gap-3 rounded-lg border border-base-200 bg-base-200/20 px-3 py-2 text-sm">
								<span class="badge badge-sm {fix.severity === 'Warning' ? 'badge-warning' : 'badge-error'}">{fix.element}</span>
								<span class="min-w-0 flex-1 text-base-content/80">{fix.message}</span>
							</div>
						{:else}
							<div class="rounded-lg border border-dashed border-base-300 bg-base-200/20 px-4 py-5 text-sm text-base-content/70">
								<p class="font-semibold text-base-content">No setup blockers found.</p>
								<p class="mt-1">Generate a structured export when you want to review the account in an external AI tool.</p>
								<a href="/export" class="btn btn-primary btn-sm mt-3 min-h-10">Open Export</a>
							</div>
						{/each}
					</div>
				</div>
			</div>
		</div>

		<div class="space-y-4">
			<div class="card bg-base-100 border border-base-200 shadow-sm">
				<div class="card-body p-5">
					<h2 class="card-title text-lg">Task progress</h2>
					<div class="grid gap-3 sm:grid-cols-3">
						<div class="rounded-lg border border-base-200 bg-base-200/20 p-4">
							<p class="text-xs font-semibold uppercase tracking-wide text-base-content/50">Daily</p>
							<p class="mt-1 text-xl font-bold">{counts?.daily.complete ?? '—'}/{counts?.daily.total ?? '—'}</p>
						</div>
						<div class="rounded-lg border border-base-200 bg-base-200/20 p-4">
							<p class="text-xs font-semibold uppercase tracking-wide text-base-content/50">Weekly</p>
							<p class="mt-1 text-xl font-bold">{counts?.weekly.complete ?? '—'}/{counts?.weekly.total ?? '—'}</p>
						</div>
						<div class="rounded-lg border border-base-200 bg-base-200/20 p-4">
							<p class="text-xs font-semibold uppercase tracking-wide text-base-content/50">Monthly</p>
							<p class="mt-1 text-xl font-bold">{counts?.monthly.complete ?? '—'}/{counts?.monthly.total ?? '—'}</p>
						</div>
					</div>
				</div>
			</div>

			<div class="card bg-base-100 border border-base-200 shadow-sm">
				<div class="card-body p-5">
					<h2 class="card-title text-lg">Quick actions</h2>
					<div class="grid gap-3 sm:grid-cols-2">
						{#each quickActions as action (action.href)}
							<a href={action.href} class="rounded-box border border-base-200 bg-base-200/20 p-4 transition-colors hover:border-primary hover:bg-base-200/50">
								<p class="font-semibold text-base-content">{action.label}</p>
								<p class="mt-1 text-sm leading-5 text-base-content/65">{action.description}</p>
							</a>
						{/each}
					</div>
				</div>
			</div>
		</div>
	</section>
{/if}
</div>
