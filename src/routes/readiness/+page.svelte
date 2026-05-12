<script lang="ts">
	import { onMount } from 'svelte';
	import { apiFetch } from '$lib/api';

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

	let loading = true;
	let error: string | null = null;
	let readiness: ReadinessResponse['data'] | null = null;

	onMount(loadReadiness);

	async function loadReadiness() {
		loading = true;
		error = null;

		try {
			const res = await apiFetch<ReadinessResponse>('/api/readiness');
			readiness = res.data;
		} catch (err: any) {
			error = err.message || 'Failed to load readiness dashboard';
		} finally {
			loading = false;
		}
	}

	function stateClass(state: ReadinessState) {
		if (state === 'Ready') return 'bg-green-50 text-green-700 border-green-200';
		if (state === 'Warning') return 'bg-amber-50 text-amber-800 border-amber-200';
		if (state === 'Incomplete') return 'bg-red-50 text-red-700 border-red-200';
		return 'bg-blue-50 text-blue-700 border-blue-200';
	}

	function severityClass(severity: string) {
		if (severity === 'Warning') return 'bg-amber-50 text-amber-800 border-amber-200';
		if (severity === 'Incomplete') return 'bg-red-50 text-red-700 border-red-200';
		return 'bg-blue-50 text-blue-700 border-blue-200';
	}

	function elementHref(element: string) {
		return `/grids/${element}`;
	}
</script>

<div class="space-y-6 max-w-7xl">
	<div class="flex flex-wrap items-end justify-between gap-4">
		<div>
			<h1 class="text-2xl font-bold text-slate-900">Readiness Dashboard</h1>
			<p class="text-sm text-slate-500 mt-1">Account setup checks for team planning and AI export.</p>
		</div>
		<button on:click={loadReadiness} class="px-4 py-2 border border-slate-300 rounded text-sm font-medium bg-white hover:bg-slate-50">
			Refresh
		</button>
	</div>

	{#if loading}
		<p class="text-slate-600">Loading readiness...</p>
	{:else if error}
		<div class="border border-red-200 bg-red-50 text-red-700 rounded p-4 text-sm">{error}</div>
	{:else if readiness}
		<section class="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
			<div class="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="text-lg font-bold text-slate-900">Fix Next</h2>
					<p class="text-sm text-slate-500">Highest-impact setup gaps first.</p>
				</div>
				<span class="px-3 py-1 rounded border text-sm font-bold {readiness.aiExportReady ? 'bg-green-50 text-green-700 border-green-200' : 'bg-amber-50 text-amber-800 border-amber-200'}">
					AI Export {readiness.aiExportReady ? 'Ready' : 'Needs Setup'}
				</span>
			</div>
			<div class="divide-y divide-slate-100">
				{#each readiness.nextFixes as fix, index (`${fix.element}-${fix.message}`)}
					<div class="px-5 py-3 flex flex-wrap items-center gap-3">
						<span class="text-xs font-bold text-slate-400 w-6">{index + 1}</span>
						<span class="px-2 py-1 rounded border text-xs font-bold {severityClass(fix.severity)}">{fix.severity}</span>
						<span class="font-semibold text-slate-700 w-16">{fix.element}</span>
						<span class="text-sm text-slate-700 flex-1 min-w-64">{fix.message}</span>
					</div>
				{:else}
					<div class="px-5 py-5 text-sm text-green-700 font-medium">No blocking setup gaps found.</div>
				{/each}
			</div>
		</section>

		<section class="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
			<div class="px-5 py-4 border-b border-slate-100">
				<h2 class="text-lg font-bold text-slate-900">AI Export Readiness</h2>
			</div>
			<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-100">
				{#each readiness.aiExportChecks as check (check.key)}
					<a href={check.fixHref} class="px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50">
						<span class="text-sm font-medium text-slate-700">{check.label}</span>
						<span class="px-2 py-1 rounded border text-xs font-bold {check.ready ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200'}">
							{check.ready ? 'Ready' : 'Missing'}
						</span>
					</a>
				{/each}
			</div>
		</section>

		<section class="space-y-4">
			{#each readiness.elements as element (element.element)}
				<div class="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
					<div class="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
						<div>
							<div class="flex items-center gap-3">
								<h2 class="text-xl font-bold text-slate-900">{element.element}</h2>
								<span class="px-2 py-1 rounded border text-xs font-bold {stateClass(element.state)}">{element.state}</span>
							</div>
							<p class="text-sm text-slate-500 mt-1">
								{element.element} has {element.gridCount} {element.gridCount === 1 ? 'grid' : 'grids'} and {element.teamCount} {element.teamCount === 1 ? 'team' : 'teams'}.
							</p>
						</div>
						<div class="flex flex-wrap gap-2">
							<a href={elementHref(element.element)} class="px-3 py-2 border border-slate-300 rounded text-sm font-medium hover:bg-slate-50">Grids</a>
							<a href="/teams?element={element.element}" class="px-3 py-2 border border-slate-300 rounded text-sm font-medium hover:bg-slate-50">Teams</a>
						</div>
					</div>

					<div class="grid grid-cols-1 xl:grid-cols-3 divide-y xl:divide-y-0 xl:divide-x divide-slate-100">
						<div class="p-5 space-y-4">
							<div>
								<p class="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">Inventory State</p>
								<div class="space-y-2 text-sm">
									<p class="{element.hasWeaponCopyStates ? 'text-green-700' : 'text-red-700'}">
										Weapon copies: {element.hasWeaponCopyStates ? `${element.weaponCopyQuantity} recorded` : 'none recorded'}
									</p>
									<p class="{element.hasSummonCopyStates ? 'text-green-700' : 'text-red-700'}">
										Summon copies: {element.hasSummonCopyStates ? `${element.summonCopyQuantity} recorded` : 'none recorded'}
									</p>
								</div>
							</div>
							<div>
								<p class="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">Warnings</p>
								<ul class="space-y-2">
									{#each [...element.warnings, ...element.setupWarnings] as warning (warning)}
										<li class="text-sm text-slate-700">- {warning}</li>
									{:else}
										<li class="text-sm text-green-700">No setup warnings.</li>
									{/each}
								</ul>
							</div>
						</div>

						<div class="p-5">
							<p class="text-xs font-bold uppercase tracking-wide text-slate-500 mb-3">Grids</p>
							<div class="space-y-3">
								{#each element.grids as grid (grid.id)}
									<div class="border border-slate-200 rounded p-3">
										<div class="flex items-start justify-between gap-3">
											<div>
												<a href={grid.editHref} class="font-semibold text-blue-700 hover:text-blue-900">{grid.name}</a>
												<p class="text-xs text-slate-500">{grid.category || 'No category'} · {grid.weaponCount} weapons · {grid.summonCount} summons · {grid.teamCount} teams</p>
											</div>
											{#if grid.highlanderRelevant}
												<span class="px-2 py-1 rounded border text-xs font-bold {grid.highlanderValid ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200'}">
													{grid.highlanderValid ? 'Highlander valid' : 'Highlander issue'}
												</span>
											{/if}
										</div>
										{#if grid.warnings.length > 0}
											<ul class="mt-2 space-y-1">
												{#each grid.warnings as warning (warning)}
													<li class="text-xs text-amber-800">- {warning}</li>
												{/each}
											</ul>
										{:else if grid.highlanderRelevant}
											<p class="mt-2 text-xs text-green-700">{grid.name}: Highlander valid.</p>
										{/if}
									</div>
								{:else}
									<p class="text-sm text-slate-500">No {element.element} grids yet.</p>
								{/each}
							</div>
						</div>

						<div class="p-5">
							<p class="text-xs font-bold uppercase tracking-wide text-slate-500 mb-3">Teams</p>
							<div class="space-y-3">
								{#each element.teams as team (team.id)}
									<div class="border border-slate-200 rounded p-3">
										<div class="flex items-start justify-between gap-3">
											<div>
												<a href={team.editHref} class="font-semibold text-blue-700 hover:text-blue-900">{team.name}</a>
												<p class="text-xs text-slate-500">
													{team.type} · {team.linkedGridName ? `Grid: ${team.linkedGridName}` : 'No linked grid'} · {team.characterCount} characters
												</p>
											</div>
											<span class="px-2 py-1 rounded border text-xs font-bold {team.gridLinked && team.gridElementMatches ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200'}">
												{team.gridLinked && team.gridElementMatches ? 'Grid linked' : 'Grid issue'}
											</span>
										</div>
										<div class="mt-2 flex flex-wrap gap-2">
											<span class="px-2 py-1 rounded border text-xs {team.mcClassFilled ? 'bg-green-50 text-green-700 border-green-200' : 'bg-blue-50 text-blue-700 border-blue-200'}">MC class</span>
											<span class="px-2 py-1 rounded border text-xs {team.mcSkillsFilled ? 'bg-green-50 text-green-700 border-green-200' : 'bg-blue-50 text-blue-700 border-blue-200'}">MC skills</span>
											{#if team.linkedGridHref}
												<a href={team.linkedGridHref} class="px-2 py-1 rounded border border-slate-200 text-xs text-blue-700 hover:bg-slate-50">Edit grid</a>
											{/if}
										</div>
										{#if team.warnings.length > 0}
											<ul class="mt-2 space-y-1">
												{#each team.warnings as warning (warning)}
													<li class="text-xs text-amber-800">- {warning}</li>
												{/each}
											</ul>
										{/if}
									</div>
								{:else}
									<p class="text-sm text-slate-500">{element.element} has no teams yet.</p>
								{/each}
							</div>
						</div>
					</div>
				</div>
			{/each}
		</section>
	{/if}
</div>
