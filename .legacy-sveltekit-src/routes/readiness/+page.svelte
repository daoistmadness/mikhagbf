<script lang="ts">
	import { invalidate } from '$app/navigation';
	import type { PageData } from './$types';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';

	export let data: PageData;

	type ReadinessState = 'Ready' | 'Needs Setup' | 'Incomplete' | 'Warning';

	type AiExportCheck = {
		key: string;
		label: string;
		ready: boolean;
		fixHref: string;
	};

	type GridSummary = {
		id: number;
		name: string;
		category: string;
		editHref: string;
		weaponCount: number;
		summonCount: number;
		teamCount: number;
		highlanderRelevant: boolean;
		highlanderValid: boolean;
		duplicateHighlanderWeapons: string[];
		missingWeaponCopyStates: string[];
		missingSummonCopyStates: string[];
		warnings: string[];
		checklist?: {
			check: string;
			status: 'ok' | 'info' | 'warning' | 'critical';
			message: string;
		}[];
	};

	type TeamSummary = {
		id: number;
		name: string;
		type: string;
		editHref: string;
		gridId: number | null;
		linkedGridName: string | null;
		linkedGridHref: string | null;
		gridLinked: boolean;
		gridElementMatches: boolean;
		mcClassFilled: boolean;
		mcSkillsFilled: boolean;
		characterCount: number;
		warnings: string[];
	};

	type ElementReadiness = {
		element: string;
		state: ReadinessState;
		gridCount: number;
		teamCount: number;
		gridNames: string[];
		teamNames: string[];
		hasWeaponCopyStates: boolean;
		hasSummonCopyStates: boolean;
		weaponCopyQuantity: number;
		summonCopyQuantity: number;
		grids: GridSummary[];
		teams: TeamSummary[];
		warnings: string[];
		setupWarnings: string[];
	};

	type NextFix = {
		element: string;
		severity: string;
		message: string;
	};

	type ReadinessResponse = {
		data: {
			generatedAt: string;
			aiExportReady: boolean;
			aiExportChecks: AiExportCheck[];
			elements: ElementReadiness[];
			nextFixes: NextFix[];
		};
	};

	let loading = false;
	let error: string | null = null;
	let readiness: ReadinessResponse['data'] | null = null;

	$: if (data) {
		readiness = data.readiness;
		error = data.error || null;
	}

	async function loadReadiness() {
		loading = true;
		error = null;

		try {
			await invalidate('app:readiness');
			if (data.error) {
				throw new Error(data.error);
			}
		} catch (err: any) {
			error = err.message || 'Failed to load readiness checks';
		} finally {
			loading = false;
		}
	}

	function stateClass(state: ReadinessState) {
		if (state === 'Ready') return 'badge-success';
		if (state === 'Warning') return 'badge-warning';
		if (state === 'Incomplete') return 'badge-error';
		return 'badge-info';
	}

	function severityClass(severity: string) {
		if (severity === 'Warning') return 'badge-warning';
		if (severity === 'Incomplete') return 'badge-error';
		return 'badge-info';
	}

	function elementHref(element: string) {
		return `/grids/${element}`;
	}
</script>

<svelte:head>
	<title>Readiness | Mikhagbf</title>
	<meta
		name="description"
		content="Assess overall build completeness, MC parameters, grid slots, and discover setup gaps before team deployment."
	/>
</svelte:head>

<div class="space-y-6 max-w-7xl">

	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Readiness' }]} />
	<div class="flex flex-wrap items-end justify-between gap-4">
		<div>
			<h1 class="text-2xl font-bold text-base-content">Readiness Dashboard</h1>
			<p class="text-sm text-base-content/70 mt-1">Account setup checks for team planning and AI export.</p>
		</div>
		<button on:click={loadReadiness} class="btn btn-outline min-h-11 sm:w-auto">
			Refresh
		</button>
	</div>

	<!-- Onboarding Helper Card -->
	<section class="card bg-base-100 border border-base-200 shadow-sm overflow-hidden">
		<div class="card-body p-5 gap-4">
			<h2 class="card-title text-base sm:text-lg flex items-center gap-2">
				<svg class="h-5 w-5 text-info shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
				</svg>
				Optimizing Your Account for AI Advice
			</h2>
			<p class="text-sm text-base-content/75 leading-relaxed">
				To ensure the AI Roster Analyst gives accurate, viable team builds, your catalog and setup should satisfy the critical requirements audited below:
			</p>
			<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mt-1">
				<div class="rounded-lg border border-base-200 bg-base-200/20 p-3 flex flex-col justify-between hover:border-primary/40 transition-colors">
					<div>
						<p class="font-bold text-xs uppercase tracking-wider text-base-content/40 mb-1">1. Roster ownership</p>
						<p class="text-xs text-base-content/70 leading-relaxed">
							Mark characters, weapons, and summons you possess in the registry.
						</p>
					</div>
					<a href="/roster/characters" class="text-xs text-primary font-bold hover:underline block mt-2">Manage roster &rarr;</a>
				</div>
				<div class="rounded-lg border border-base-200 bg-base-200/20 p-3 flex flex-col justify-between hover:border-primary/40 transition-colors">
					<div>
						<p class="font-bold text-xs uppercase tracking-wider text-base-content/40 mb-1">2. Record copy stages</p>
						<p class="text-xs text-base-content/70 leading-relaxed">
							Register copies with exact stars, ensuring weapon/summon values match game state.
						</p>
					</div>
					<a href="/roster/weapons" class="text-xs text-primary font-bold hover:underline block mt-2">Manage copies &rarr;</a>
				</div>
				<div class="rounded-lg border border-base-200 bg-base-200/20 p-3 flex flex-col justify-between hover:border-primary/40 transition-colors">
					<div>
						<p class="font-bold text-xs uppercase tracking-wider text-base-content/40 mb-1">3. Grid & Team Parity</p>
						<p class="text-xs text-base-content/70 leading-relaxed">
							Link frontline teams to valid element grids so the AI can verify class skill constraints.
						</p>
					</div>
					<a href="/grids" class="text-xs text-primary font-bold hover:underline block mt-2">Check grids &rarr;</a>
				</div>
				<div class="rounded-lg border border-base-200 bg-base-200/20 p-3 flex flex-col justify-between hover:border-primary/40 transition-colors">
					<div>
						<p class="font-bold text-xs uppercase tracking-wider text-base-content/40 mb-1">4. External AI Export</p>
						<p class="text-xs text-base-content/70 leading-relaxed">
							Choose scoped exports (like element packages) to stay within LLM context limits.
						</p>
					</div>
					<a href="/export" class="text-xs text-primary font-bold hover:underline block mt-2">External AI Export &rarr;</a>
				</div>
			</div>
		</div>
	</section>

	{#if loading}
		<div class="space-y-4" aria-label="Loading readiness">
			<div class="card bg-base-100 border border-base-200 shadow-sm">
				<div class="card-body gap-3 p-5">
					<div class="skeleton h-6 w-32"></div>
					<div class="skeleton h-12 w-full"></div>
					<div class="skeleton h-12 w-full"></div>
				</div>
			</div>
			<div class="grid gap-4 md:grid-cols-2">
				<div class="skeleton h-28"></div>
				<div class="skeleton h-28"></div>
			</div>
		</div>
	{:else if error}
		<div class="alert alert-error items-start text-sm shadow-sm" role="alert">
			<div>
				<p class="font-bold">Readiness checks could not load.</p>
				<p>{error}</p>
			</div>
			<button class="btn btn-outline btn-sm" on:click={loadReadiness}>Retry</button>
		</div>
	{:else if readiness}
		<section class="card bg-base-100 border border-base-200 shadow-sm overflow-hidden">
			<div class="px-5 py-4 border-b border-base-200 flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="text-lg font-bold text-base-content">Fix Next</h2>
					<p class="text-sm text-base-content/70">Highest-impact setup gaps first.</p>
				</div>
				<span class="badge badge-lg font-bold {readiness.aiExportReady ? 'badge-success' : 'badge-warning'}">
					AI Export {readiness.aiExportReady ? 'Ready' : 'Needs Setup'}
				</span>
			</div>
			<div class="divide-y divide-base-200">
				{#each readiness.nextFixes as fix, index (`${fix.element}-${fix.message}`)}
					<div class="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 sm:px-5">
						<span class="text-xs font-bold text-base-content/40 w-6">{index + 1}</span>
						<span class="badge font-bold {severityClass(fix.severity)}">{fix.severity}</span>
						<span class="font-semibold text-base-content/80 sm:w-16">{fix.element}</span>
						<span class="text-sm text-base-content/80 flex-1 min-w-0">{fix.message}</span>
					</div>
				{:else}
					<div class="px-5 py-5 text-sm">
						<p class="font-semibold text-success">No blocking setup gaps found.</p>
						<p class="mt-1 text-base-content/60">Export is ready for AI review.</p>
						<a href="/export" class="btn btn-primary btn-sm mt-3 min-h-10">Go to Export</a>
					</div>
				{/each}
			</div>
		</section>

		<section class="card bg-base-100 border border-base-200 shadow-sm overflow-hidden">
			<div class="px-5 py-4 border-b border-base-200">
				<h2 class="text-lg font-bold text-base-content">AI Export Readiness</h2>
			</div>
			<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-base-200">
				{#each readiness.aiExportChecks as check (check.key)}
					<a href={check.fixHref} class="flex min-h-14 items-center justify-between gap-3 px-4 py-4 transition-colors hover:bg-base-200/50 sm:px-5">
						<span class="text-sm font-medium text-base-content/80">{check.label}</span>
						<span class="badge font-bold {check.ready ? 'badge-success' : 'badge-error'}">
							{check.ready ? 'Ready' : 'Missing'}
						</span>
					</a>
				{/each}
			</div>
		</section>

		<section class="space-y-4">
			{#each readiness.elements as element (element.element)}
				<div class="card bg-base-100 border border-base-200 shadow-sm overflow-hidden">
					<div class="px-5 py-4 border-b border-base-200 flex flex-wrap items-center justify-between gap-4">
						<div>
							<div class="flex items-center gap-3">
								<h2 class="text-xl font-bold text-base-content">{element.element}</h2>
								<span class="badge font-bold {stateClass(element.state)}">{element.state}</span>
							</div>
							<p class="text-sm text-base-content/70 mt-1">
								{element.element} has {element.gridCount} {element.gridCount === 1 ? 'grid' : 'grids'} and {element.teamCount} {element.teamCount === 1 ? 'team' : 'teams'}.
							</p>
						</div>
						<div class="flex flex-wrap gap-2">
							<a href={elementHref(element.element)} class="btn btn-outline btn-sm min-h-10">Grids</a>
							<a href="/teams?element={element.element}" class="btn btn-outline btn-sm min-h-10">Teams</a>
						</div>
					</div>

					<div class="grid grid-cols-1 xl:grid-cols-3 divide-y xl:divide-y-0 xl:divide-x divide-base-200">
						<div class="p-5 space-y-4">
							<div>
								<p class="text-xs font-bold uppercase tracking-wide text-base-content/50 mb-2">Inventory State</p>
								<div class="space-y-2 text-sm">
									<p class="{element.hasWeaponCopyStates ? 'text-success' : 'text-error'}">
										Weapon copies: {element.hasWeaponCopyStates ? `${element.weaponCopyQuantity} recorded` : 'none recorded'}
									</p>
									<p class="{element.hasSummonCopyStates ? 'text-success' : 'text-error'}">
										Summon copies: {element.hasSummonCopyStates ? `${element.summonCopyQuantity} recorded` : 'none recorded'}
									</p>
								</div>
							</div>
							<div>
								<p class="text-xs font-bold uppercase tracking-wide text-base-content/50 mb-2">Warnings</p>
								<ul class="space-y-2">
									{#each [...element.warnings, ...element.setupWarnings] as warning (warning)}
										<li class="text-sm text-base-content/80">- {warning}</li>
									{:else}
										<li class="text-sm text-success">No setup warnings.</li>
									{/each}
								</ul>
							</div>
						</div>

						<div class="p-5">
							<p class="text-xs font-bold uppercase tracking-wide text-base-content/50 mb-3">Grids</p>
							<div class="space-y-3">
								{#each element.grids as grid (grid.id)}
									<div class="rounded border border-base-200 p-3">
										<div class="flex items-start justify-between gap-3">
											<div class="min-w-0">
												<a href={grid.editHref} class="font-semibold text-primary hover:opacity-80">{grid.name}</a>
												<p class="text-xs text-base-content/70">{grid.category || 'No category'} · {grid.weaponCount} weapons · {grid.summonCount} summons · {grid.teamCount} teams</p>
											</div>
											{#if grid.highlanderRelevant}
												<span class="badge font-bold {grid.highlanderValid ? 'badge-success' : 'badge-error'}">
													{grid.highlanderValid ? 'Highlander valid' : 'Highlander issue'}
												</span>
											{/if}
										</div>
										{#if grid.checklist && grid.checklist.length > 0}
											<div class="mt-3 space-y-1.5 border-t border-base-200/50 pt-2.5">
												{#each grid.checklist as item (item.check)}
													<div class="flex items-center justify-between text-xs">
														<span class="text-base-content/85">{item.check}</span>
														<span class="badge badge-xs font-bold shrink-0 {
															item.status === 'ok' ? 'badge-success text-[9px]' :
															item.status === 'info' ? 'badge-info text-[9px]' :
															item.status === 'warning' ? 'badge-warning text-[9px]' :
															'badge-error text-[9px]'
														}">
															{item.status.toUpperCase()}
														</span>
													</div>
													{#if item.status !== 'ok'}
														<p class="text-[10px] text-base-content/55 leading-normal pl-1">{item.message}</p>
													{/if}
												{/each}
											</div>
										{:else if grid.warnings.length > 0}
											<ul class="mt-2 space-y-1">
												{#each grid.warnings as warning (warning)}
													<li class="text-xs text-warning">- {warning}</li>
												{/each}
											</ul>
										{:else if grid.highlanderRelevant}
											<p class="mt-2 text-xs text-success">{grid.name}: Highlander valid.</p>
										{/if}
									</div>
								{:else}
									<div class="rounded border border-dashed border-base-300 bg-base-200/20 p-4 text-sm text-base-content/70">
										<p class="font-semibold text-base-content">No {element.element} grids yet.</p>
										<a href={elementHref(element.element)} class="btn btn-outline btn-xs mt-3 min-h-9">Create grid</a>
									</div>
								{/each}
							</div>
						</div>

						<div class="p-5">
							<p class="text-xs font-bold uppercase tracking-wide text-base-content/50 mb-3">Teams</p>
							<div class="space-y-3">
								{#each element.teams as team (team.id)}
									<div class="rounded border border-base-200 p-3">
										<div class="flex items-start justify-between gap-3">
											<div class="min-w-0">
												<a href={team.editHref} class="font-semibold text-primary hover:opacity-80">{team.name}</a>
												<p class="text-xs text-base-content/70">
													{team.type} · {team.linkedGridName ? `Grid: ${team.linkedGridName}` : 'No linked grid'} · {team.characterCount} characters
												</p>
											</div>
											<span class="badge font-bold {team.gridLinked && team.gridElementMatches ? 'badge-success' : 'badge-error'}">
												{team.gridLinked && team.gridElementMatches ? 'Grid linked' : 'Grid issue'}
											</span>
										</div>
										<div class="mt-2 flex flex-wrap gap-2">
											<span class="badge badge-outline text-xs {team.mcClassFilled ? 'badge-success' : 'badge-info'}">MC class</span>
											<span class="badge badge-outline text-xs {team.mcSkillsFilled ? 'badge-success' : 'badge-info'}">MC skills</span>
											{#if team.linkedGridHref}
												<a href={team.linkedGridHref} class="badge badge-outline text-xs hover:bg-base-200 cursor-pointer">Edit grid</a>
											{/if}
										</div>
										{#if team.warnings.length > 0}
											<ul class="mt-2 space-y-1">
												{#each team.warnings as warning (warning)}
													<li class="text-xs text-warning">- {warning}</li>
												{/each}
											</ul>
										{/if}
									</div>
								{:else}
									<div class="rounded border border-dashed border-base-300 bg-base-200/20 p-4 text-sm text-base-content/70">
										<p class="font-semibold text-base-content">No {element.element} teams yet.</p>
										<a href="/teams?element={element.element}" class="btn btn-outline btn-xs mt-3 min-h-9">Create team</a>
									</div>
								{/each}
							</div>
						</div>
					</div>
				</div>
			{/each}
		</section>
	{/if}
</div>
