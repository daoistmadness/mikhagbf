<script lang="ts">
	import { onMount } from 'svelte';
	import { apiFetch } from '$lib/api';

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
	let loading = true;
	let actionError: string | null = null;
	let creating = false;
	let createForm = { element: 'Earth', name: 'Earth Grid', category: '' };

	$: gridsByElement = Object.fromEntries(elements.map((element) => [element, grids.filter((grid) => grid.element === element)]));

	onMount(loadGrids);

	async function loadGrids() {
		loading = true;
		actionError = null;
		try {
			const res = await apiFetch<{ data: GridSummary[] }>('/api/grids');
			grids = res.data ?? [];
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
		Fire: 'border-red-500/30 bg-red-500/10 text-red-700',
		Water: 'border-blue-500/30 bg-blue-500/10 text-blue-700',
		Earth: 'border-amber-500/30 bg-amber-500/10 text-amber-700',
		Wind: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700',
		Light: 'border-yellow-500/30 bg-yellow-500/10 text-yellow-700',
		Dark: 'border-purple-500/30 bg-purple-500/10 text-purple-700'
	};
</script>

<div class="space-y-6">
	<div class="flex justify-between items-end gap-4 flex-wrap">
		<div>
			<h1 class="text-2xl font-bold text-base-content">Grids</h1>
			<p class="text-sm text-base-content/70 mt-1">Multiple named grids per element for teams, raids, and farming setups.</p>
		</div>
	</div>

	<div class="card bg-base-100 border border-base-200 shadow-sm">
		<div class="card-body p-5">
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
				<button on:click={createGrid} disabled={creating} class="btn btn-neutral btn-sm w-full">
					{creating ? 'Creating...' : 'Create Grid'}
				</button>
			</div>
		</div>
	</div>

	{#if actionError}
		<div class="alert alert-error text-sm p-3 rounded shadow-sm">{actionError}</div>
	{/if}

	{#if loading}
		<p class="text-base-content/70">Loading grids...</p>
	{:else}
		<div class="space-y-6">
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
							<div class="border border-dashed border-base-300 rounded-lg p-4 text-sm text-base-content/50 bg-base-100">
								No {element} grids yet.
							</div>
						{/each}
					</div>
				</section>
			{/each}
		</div>
	{/if}
</div>
