<script lang="ts">
	import { onMount } from 'svelte';
	import { apiFetch } from '$lib/api';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import MutationStatus from '$lib/components/MutationStatus.svelte';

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

	let loading = true;
	let error: string | null = null;
	let counts: SummaryCounts | null = null;
	let readinessReady = false;
	let nextFixes: ReadinessResponse['data']['nextFixes'] = [];
	let status: 'idle' | 'saving' | 'success' | 'error' = 'idle';
	let statusMessage = '';
	let statusTimer: ReturnType<typeof setTimeout> | null = null;

	const quickActions = [
		{ href: '/sync-tool', label: 'Sync', description: 'Refresh the catalog and local registry.' },
		{ href: '/export', label: 'Export', description: 'Build an AI-ready roster payload.' },
		{ href: '/grids', label: 'New Grid', description: 'Open or create a grid by element.' },
		{ href: '/roster/characters', label: 'Manage Roster', description: 'Update owned units and notes.' },
		{ href: '/recurring-tasks', label: 'Recurring Tasks', description: 'Track daily, weekly, and monthly chores.' }
	];

	onMount(loadDashboard);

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

	async function loadDashboard() {
		loading = true;
		error = null;
		setStatus('saving', 'Refreshing dashboard metrics.');

		try {
			const [characters, weapons, summons, teams, grids, tasks, readiness] = await Promise.all([
				apiFetch<{ total: number }>('/api/characters?owned=true&limit=1'),
				apiFetch<{ total: number }>('/api/weapons?owned=true&limit=1'),
				apiFetch<{ total: number }>('/api/summons?owned=true&limit=1'),
				apiFetch<{ data: Array<{ gridId: number | null; mcClass: string; mcSkills: string[]; characters: Array<unknown> }> }>('/api/teams'),
				apiFetch<{ data: Array<{ weaponCount: number; summonCount: number; highlanderReady: boolean }> }>('/api/grids'),
				apiFetch<{ data: Task[] }>('/api/recurring-tasks'),
				apiFetch<ReadinessResponse>('/api/readiness')
			]);

			const teamData = teams.data ?? [];
			const gridData = grids.data ?? [];
			const taskData = tasks.data ?? [];

			counts = {
				characters: characters.total ?? 0,
				weapons: weapons.total ?? 0,
				summons: summons.total ?? 0,
				teams: teamData.length,
				grids: gridData.length,
				completeTeams: teamData.filter((team) => team.gridId && team.mcClass.trim() && (team.mcSkills ?? []).filter(Boolean).length > 0 && (team.characters ?? []).length > 0).length,
				completeGrids: gridData.filter((grid) => grid.weaponCount > 0 && grid.summonCount > 0 && grid.highlanderReady).length,
				incompleteGrids: gridData.filter((grid) => !(grid.weaponCount > 0 && grid.summonCount > 0 && grid.highlanderReady)).length,
				daily: { complete: taskData.filter((task) => task.frequency === 'daily' && task.status.is_completed).length, total: taskData.filter((task) => task.frequency === 'daily').length },
				weekly: { complete: taskData.filter((task) => task.frequency === 'weekly' && task.status.is_completed).length, total: taskData.filter((task) => task.frequency === 'weekly').length },
				monthly: { complete: taskData.filter((task) => task.frequency === 'monthly' && task.status.is_completed).length, total: taskData.filter((task) => task.frequency === 'monthly').length }
			};

			readinessReady = Boolean(readiness.data.aiExportReady);
			nextFixes = readiness.data.nextFixes ?? [];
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
								<a href="/export" class="btn btn-primary btn-sm mt-3 min-h-10">Go to Export</a>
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
</div>
