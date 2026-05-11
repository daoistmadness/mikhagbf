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
		Fire: 'border-red-200 bg-red-50 text-red-900',
		Water: 'border-blue-200 bg-blue-50 text-blue-900',
		Earth: 'border-amber-200 bg-amber-50 text-amber-900',
		Wind: 'border-emerald-200 bg-emerald-50 text-emerald-900',
		Light: 'border-yellow-200 bg-yellow-50 text-yellow-900',
		Dark: 'border-purple-200 bg-purple-50 text-purple-900'
	};
</script>

<div class="space-y-6">
	<div class="flex justify-between items-end gap-4 flex-wrap">
		<div>
			<h1 class="text-2xl font-bold text-slate-900">Grids</h1>
			<p class="text-sm text-slate-500 mt-1">Multiple named grids per element for teams, raids, and farming setups.</p>
		</div>
	</div>

	<div class="bg-white border border-slate-200 rounded-lg p-5 shadow-sm">
		<div class="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
			<div>
				<label for="grid-create-element" class="block text-xs text-slate-500 mb-1">Element</label>
				<select id="grid-create-element" value={createForm.element} on:change={handleCreateElementChange} class="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white">
					{#each elements as element (element)}<option value={element}>{element}</option>{/each}
				</select>
			</div>
			<div>
				<label for="grid-create-name" class="block text-xs text-slate-500 mb-1">Name</label>
				<input id="grid-create-name" bind:value={createForm.name} placeholder="Earth Caim Highlander" class="w-full border border-slate-300 rounded px-3 py-2 text-sm" />
			</div>
			<div>
				<label for="grid-create-category" class="block text-xs text-slate-500 mb-1">Category</label>
				<input id="grid-create-category" bind:value={createForm.category} placeholder="FA, M3, Burst" class="w-full border border-slate-300 rounded px-3 py-2 text-sm" />
			</div>
			<button on:click={createGrid} disabled={creating} class="px-4 py-2 bg-slate-900 text-white rounded text-sm font-medium disabled:opacity-50">
				{creating ? 'Creating...' : 'Create Grid'}
			</button>
		</div>
	</div>

	{#if actionError}
		<div class="bg-red-50 text-red-600 p-3 rounded text-sm border border-red-100">{actionError}</div>
	{/if}

	{#if loading}
		<p class="text-slate-600">Loading grids...</p>
	{:else}
		<div class="space-y-6">
			{#each elements as element (element)}
				<section>
					<div class="flex items-center justify-between mb-3">
						<h2 class="text-lg font-bold text-slate-900">{element}</h2>
						<span class="text-xs text-slate-500">{gridsByElement[element].length} grids</span>
					</div>
					<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
						{#each gridsByElement[element] as grid (grid.id)}
							<a href="/grids/{grid.element}?grid_id={grid.id}" class="block border rounded-lg p-4 transition-colors hover:border-slate-400 {elementColors[element]}">
								<div class="flex justify-between items-start gap-3">
									<div>
										<h3 class="font-bold text-base">{grid.name}</h3>
										<p class="text-xs opacity-70">{grid.category || 'No category'} · {grid.teamCount} linked teams</p>
									</div>
									<span class="text-xs font-bold px-2 py-1 rounded bg-white/70 border border-black/10">
										{grid.highlanderReady ? 'Highlander' : 'Standard'}
									</span>
								</div>
								<div class="mt-4 grid grid-cols-2 gap-2 text-sm">
									<div class="bg-white/60 rounded px-3 py-2 flex justify-between"><span>Weapons</span><b>{grid.weaponCount} / 13</b></div>
									<div class="bg-white/60 rounded px-3 py-2 flex justify-between"><span>Summons</span><b>{grid.summonCount} / 8</b></div>
								</div>
							</a>
						{:else}
							<div class="border border-dashed border-slate-300 rounded-lg p-4 text-sm text-slate-500 bg-white">
								No {element} grids yet.
							</div>
						{/each}
					</div>
				</section>
			{/each}
		</div>
	{/if}
</div>
