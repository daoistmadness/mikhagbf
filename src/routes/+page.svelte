<script lang="ts">
	import { invalidate } from '$app/navigation';
	import type { PageData } from './$types';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import MutationStatus from '$lib/components/MutationStatus.svelte';

	export let data: PageData;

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

	let loading = false;
	let error: string | null = null;
	let counts: SummaryCounts | null = null;
	let readinessReady = false;
	let nextFixes: ReadinessResponse['data']['nextFixes'] = [];
	let status: 'idle' | 'saving' | 'success' | 'error' = 'idle';
	let statusMessage = '';
	let statusTimer: ReturnType<typeof setTimeout> | null = null;

	const quickActions = [
		{ href: '/sync-tool', label: 'Sync', description: 'Refresh the catalog and local registry.' },
		{ href: '/advisor', label: 'AI Advisor', description: 'Get tailored roster advice from AI.' },
		{ href: '/grids', label: 'New Grid', description: 'Open or create a grid by element.' },
		{ href: '/roster/characters', label: 'Manage Roster', description: 'Update owned units and notes.' },
		{ href: '/recurring-tasks', label: 'Recurring Tasks', description: 'Track daily, weekly, and monthly chores.' },
		{ href: '/export', label: 'Raw Export', description: 'Build an AI-ready roster payload.' }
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

	$: if (data) {
		counts = calculateCounts(data);
		readinessReady = Boolean(data.readiness?.aiExportReady);
		nextFixes = data.readiness?.nextFixes ?? [];
		error = data.error || null;
	}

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
	<title>Dashboard | GBF Roster Manager</title>
	<meta name="description" content="Overview dashboard for Granblue Fantasy roster management, grid readiness assessments, and recurring chores." />
</svelte:head>

<div class="max-w-7xl space-y-8">
	<Breadcrumbs items={[{ label: 'Home' }]} />

	<section class="space-y-3">
		<div class="flex flex-wrap items-center gap-3">
			<p class="text-sm font-semibold uppercase tracking-wide text-primary">Dashboard</p>
			{#if readinessReady}
				<span class="badge badge-success badge-sm">AI export ready</span>
			{:else}
				<span class="badge badge-warning badge-sm">Review setup gaps</span>
			{/if}
		</div>
		<h1 class="text-3xl font-bold text-base-content sm:text-4xl">GBF roster manager</h1>
		<p class="max-w-3xl text-base-content/70">
			Track account state, build grids and teams, and generate scoped AI exports without leaving the app. The dashboard surfaces the current shape of your account instead of instructions.
		</p>
	</section>

	<MutationStatus state={status} message={statusMessage} />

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
						Your account is currently empty. Get started by syncing the latest character and weapon data from the wiki, or restore a previous backup.
					</p>
				</div>

				<div class="flex flex-col sm:flex-row gap-3 w-full justify-center pt-4">
					<a href="/sync-tool" class="btn btn-primary btn-lg px-8">Sync Catalog from Wiki</a>
					<a href="/backup" class="btn btn-outline btn-lg px-8">Upload Backup JSON</a>
				</div>

				<div class="divider">OR</div>

				<div class="flex flex-col items-center gap-2">
					<p class="text-sm text-base-content/50">Starting from scratch?</p>
					<a href="/setup" class="btn btn-ghost btn-sm">Reset Account Setup</a>
				</div>
			</div>
		</section>
	{:else}
		<!-- Onboarding Quick-Start Guide -->
		<section class="card bg-base-100 border border-base-200 shadow-sm overflow-hidden">
		<div class="card-body p-5 gap-4">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<h2 class="card-title text-base sm:text-lg flex items-center gap-2">
					<svg class="h-5 w-5 text-primary shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"></path>
					</svg>
					Quick-Start Onboarding Guide
				</h2>
				<span class="badge badge-primary badge-sm">Getting Started</span>
			</div>
			
			<p class="text-sm text-base-content/75 leading-relaxed">
				Follow the 4-step ideal workflow below to populate your inventory, check database completeness, and start generating tactical full-auto plans with AI:
			</p>

			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mt-1">
				<div class="rounded-box border border-base-200 bg-base-200/20 p-4 flex flex-col justify-between h-full hover:border-primary/50 transition-colors">
					<div>
						<div class="flex items-center gap-2">
							<span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-content">1</span>
							<p class="font-bold text-sm text-base-content">Sync Catalog</p>
						</div>
						<p class="mt-2 text-xs leading-relaxed text-base-content/65">
							Populate characters, weapons, and summons registries directly from the GBF Wiki Cargo databases via secure client-side fetch.
						</p>
					</div>
					<a href="/sync-tool" class="btn btn-xs btn-outline btn-primary mt-4 min-h-8 w-fit self-start font-bold">Go to Sync Tool →</a>
				</div>

				<div class="rounded-box border border-base-200 bg-base-200/20 p-4 flex flex-col justify-between h-full hover:border-primary/50 transition-colors">
					<div>
						<div class="flex items-center gap-2">
							<span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-content">2</span>
							<p class="font-bold text-sm text-base-content">Mark Roster</p>
						</div>
						<p class="mt-2 text-xs leading-relaxed text-base-content/65">
							Browse through characters, weapons, and summons to check the boxes for items you own, ensuring exact copy star stages.
						</p>
					</div>
					<a href="/roster/characters" class="btn btn-xs btn-outline btn-primary mt-4 min-h-8 w-fit self-start font-bold">Manage Roster →</a>
				</div>

				<div class="rounded-box border border-base-200 bg-base-200/20 p-4 flex flex-col justify-between h-full hover:border-primary/50 transition-colors">
					<div>
						<div class="flex items-center gap-2">
							<span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-content">3</span>
							<p class="font-bold text-sm text-base-content">Assemble Grids</p>
						</div>
						<p class="mt-2 text-xs leading-relaxed text-base-content/65">
							Build dedicated weapon grids and frontline teams. Leverage the Readiness engine to resolve mismatch errors or missing links.
						</p>
					</div>
					<a href="/grids" class="btn btn-xs btn-outline btn-primary mt-4 min-h-8 w-fit self-start font-bold">Manage Grids →</a>
				</div>

				<div class="rounded-box border border-base-200 bg-base-200/20 p-4 flex flex-col justify-between h-full hover:border-primary/50 transition-colors">
					<div>
						<div class="flex items-center gap-2">
							<span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-content">4</span>
							<p class="font-bold text-sm text-base-content">AI Advisor</p>
						</div>
						<p class="mt-2 text-xs leading-relaxed text-base-content/65">
							Select a tactical question, generate a context-aware prompt, and paste it into your preferred AI for instant roster advice.
						</p>
					</div>
					<a href="/advisor" class="btn btn-xs btn-outline btn-primary mt-4 min-h-8 w-fit self-start font-bold">Go to Advisor →</a>
				</div>
			</div>
		</div>
	</section>

	{#if error}
		<div class="alert alert-error items-start shadow-sm" role="alert">
			<div>
				<p class="font-bold">Dashboard could not refresh.</p>
				<p class="text-sm">{error}</p>
			</div>
			<button class="btn btn-outline btn-sm" on:click={loadDashboard}>Retry</button>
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
								<p class="mt-1">Generate an AI-ready export when you need advice.</p>
								<a href="/advisor" class="btn btn-primary btn-sm mt-3 min-h-10">AI Advisor</a>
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
