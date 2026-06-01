<script lang="ts">
	import { invalidate } from '$app/navigation';
	import type { PageData } from './$types';
	import { apiFetch } from '$lib/api';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import ElementSwitcher from '$lib/components/ElementSwitcher.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';

	export let data: PageData;

	const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'];

	type GridSummary = {
		id: number;
		name: string;
		element: string;
		category: string;
		weaponCount: number;
		summonCount: number;
		highlanderReady: boolean;
		teamCount: number;
	};

	let grids: GridSummary[] = [];
	let loading = false;
	let actionError: string | null = null;
	let creating = false;
	let createForm = { element: 'Earth', name: 'Earth Grid', category: '' };

	$: gridsByElement = Object.fromEntries(elements.map((element) => [element, grids.filter((grid) => grid.element === element)]));

	$: if (data) {
		grids = (data.grids || []) as GridSummary[];
		actionError = data.error || null;
	}

	async function loadGrids() {
		loading = true;
		actionError = null;
		try {
			await invalidate('app:grids');
			if (data.error) {
				throw new Error(data.error);
			}
		} catch (err: any) {
			actionError = err.message || 'Failed to load grids';
		} finally {
			loading = false;
		}
	}

	function updateCreateElement(element: string) {
		createForm.element = element;
		createForm.name = `${element} Grid`;
	}

	function handleCreateElementChange(event: Event) {
		updateCreateElement((event.target as HTMLSelectElement).value);
	}

	async function createGrid() {
		if (!createForm.name.trim()) {
			actionError = 'Grid name is required.';
			return;
		}

		creating = true;
		actionError = null;
		try {
			const res = await apiFetch<{ data: GridSummary }>('/api/grids', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(createForm)
			});
			grids = [...grids, res.data].sort((a, b) => a.element.localeCompare(b.element) || a.name.localeCompare(b.name));
			window.location.href = `/grids/${res.data.element}?grid_id=${res.data.id}`;
		} catch (err: any) {
			actionError = err.message || 'Failed to create grid';
		} finally {
			creating = false;
		}
	}

	const elementColors: Record<string, string> = {
		Fire: 'border-base-300 bg-base-100',
		Water: 'border-base-300 bg-base-100',
		Earth: 'border-base-300 bg-base-100',
		Wind: 'border-base-300 bg-base-100',
		Light: 'border-base-300 bg-base-100',
		Dark: 'border-base-300 bg-base-100'
	};
</script>

<svelte:head>
	<title>Grids Overview | GBF Roster Manager</title>
	<meta name="description" content="View and configure elements, categories, Caim highlander rules, and weapon slots for Granblue Fantasy grids." />
</svelte:head>

<div class="space-y-6">

	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Grids' }]} />

	<PageHeader title="Grids" description="Multiple named grids per element for teams, raids, and farming setups." />

	<ElementSwitcher label="Choose grid element" active={createForm.element as 'Fire' | 'Water' | 'Earth' | 'Wind' | 'Light' | 'Dark'} onChange={updateCreateElement} />

	<div class="card bg-base-100 border border-base-200 shadow-sm">
		<div class="card-body p-4 sm:p-5">
			<div class="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
				<div>
					<label for="grid-create-element" class="block text-xs text-base-content/70 mb-1">Element</label>
					<select id="grid-create-element" value={createForm.element} on:change={handleCreateElementChange} class="select select-bordered select-sm w-full">
						{#each elements as element (element)}<option value={element}>{element}</option>{/each}
					</select>
				</div>
				<div>
					<label for="grid-create-name" class="block text-xs text-base-content/70 mb-1">Name</label>
					<input id="grid-create-name" bind:value={createForm.name} placeholder="Earth Caim Highlander" class="input input-bordered input-sm w-full" />
				</div>
				<div>
					<label for="grid-create-category" class="block text-xs text-base-content/70 mb-1">Category</label>
					<input id="grid-create-category" bind:value={createForm.category} placeholder="FA, M3, Burst" class="input input-bordered input-sm w-full" />
				</div>
				<button on:click={createGrid} disabled={creating} class="btn btn-primary btn-sm min-h-11 w-full md:min-h-8">
					{creating ? 'Creating...' : 'Create Grid'}
				</button>
			</div>
		</div>
	</div>

	{#if actionError}
		<div class="alert alert-error items-start text-sm rounded shadow-sm" role="alert">
			<div>
				<p class="font-bold">Grids could not update.</p>
				<p>{actionError}</p>
			</div>
			<button class="btn btn-outline btn-sm" on:click={loadGrids}>Retry</button>
		</div>
	{/if}

	{#if loading}
		<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading grids">
			{#each Array(3) as _, index (index)}
				<div class="card bg-base-100 border border-base-200 shadow-sm">
					<div class="card-body gap-3 p-5">
						<div class="skeleton h-5 w-32"></div>
						<div class="skeleton h-3 w-40"></div>
						<div class="grid grid-cols-2 gap-2">
							<div class="skeleton h-9"></div>
							<div class="skeleton h-9"></div>
						</div>
					</div>
				</div>
			{/each}
		</div>
	{:else if grids.length === 0}
		<EmptyState
			title="No grids built yet."
			description="Build your first grid after adding weapon and summon copies. Grids help teams and exports understand your setup."
			class="border-base-200 bg-base-100"
		>
			<div slot="action" class="flex flex-wrap justify-center gap-3 mt-2">
				<button class="btn btn-primary btn-sm min-h-10 font-bold" on:click={() => updateCreateElement(createForm.element)}>Create grid</button>
				<a href="/roster/weapons" class="btn btn-outline btn-sm min-h-10 font-bold">Add weapons</a>
			</div>
		</EmptyState>
	{:else}
		<div class="space-y-8">
			{#each elements as element (element)}
				<section>
					<div class="flex items-center justify-between mb-3">
						<h2 class="text-lg font-bold text-base-content">{element}</h2>
						<span class="text-xs text-base-content/70">{gridsByElement[element].length} grids</span>
					</div>
					<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
						{#each gridsByElement[element] as grid (grid.id)}
							<a href="/grids/{grid.element}?grid_id={grid.id}" class="card card-bordered card-compact shadow-sm transition-colors hover:border-primary {elementColors[element]}">
								<div class="card-body">
									<div class="flex justify-between items-start gap-3">
										<div>
											<h3 class="card-title text-base mb-0">{grid.name}</h3>
											<p class="text-xs opacity-70">{grid.category || 'No category'} · {grid.teamCount} linked teams</p>
										</div>
										<span class="badge badge-neutral badge-sm font-bold bg-base-100 border-base-200">
											{grid.highlanderReady ? 'Highlander' : 'Standard'}
										</span>
									</div>
									<div class="mt-2 grid grid-cols-2 gap-2 text-sm">
										<div class="bg-base-100/50 rounded px-3 py-2 flex justify-between"><span>Weapons</span><b>{grid.weaponCount} / 13</b></div>
										<div class="bg-base-100/50 rounded px-3 py-2 flex justify-between"><span>Summons</span><b>{grid.summonCount} / 8</b></div>
									</div>
								</div>
							</a>
						{:else}
							<EmptyState title={`No ${element} grids yet.`} description="Use the form above to start one.">
								<button slot="action" class="btn btn-outline btn-sm min-h-10 font-bold" on:click={() => updateCreateElement(element)}>Set up {element}</button>
							</EmptyState>
						{/each}
					</div>
				</section>
			{/each}
		</div>
	{/if}
</div>
