<script lang="ts">
	import { onMount } from 'svelte';
	import { apiFetch } from '$lib/api';

	type WeaponCopy = {
		id: number;
		weaponId: number;
		stars: number;
		quantity: number;
		awakeningType: string;
		awakeningLevel: number;
		notes: string;
	};

	type Weapon = {
		id: number;
		name: string;
		element: string;
		type: string;
		series: string;
		isHighlanderEligible: boolean;
		copies: WeaponCopy[];
	};

	type PaginatedResponse = {
		data: Weapon[];
		total: number;
		limit: number;
		offset: number;
	};

	let weapons: Weapon[] = [];
	let loading = false;
	let error: string | null = null;
	let actionError: string | null = null;

	// Pagination & Infinite Scroll
	let offset = 0;
	let total = 0;
	const limit = 50;
	let sentinel: HTMLElement;

	// UI State
	let expandedIds = new Set<number>();

	// Filters
	let filterElement = 'All';
	let filterType = 'All';
	let filterSeries = 'All';
	let searchQuery = '';
	let showOwnedOnly = false;

	// Add Registry Weapon state
	let showAddRegistry = false;
	let newWepName = '';
	let newWepElement = 'Fire';
	let newWepType = 'Sword';
	let newWepSeries = 'Omega';
	let addingRegistry = false;

	// Options
	const elements = ['All', 'Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'];
	const types = ['All', 'Sword', 'Dagger', 'Spear', 'Axe', 'Staff', 'Gun', 'Melee', 'Bow', 'Harp', 'Katana'];
	const seriesList = ['All', 'Omega', 'Primal', 'Dark Opus', 'Ultima', 'Bahamut', 'Revans', 'Exo', 'CCW', 'Other'];
	const awakeningTypes = ['None', 'Attack', 'Defense', 'Special'];

	async function loadWeapons(reset = false) {
		if (loading) return;
		if (!reset && weapons.length >= total && total > 0) return;

		loading = true;
		error = null;

		if (reset) {
			offset = 0;
			weapons = [];
		}

		try {
			const params = new URLSearchParams({
				limit: limit.toString(),
				offset: offset.toString()
			});

			if (filterElement !== 'All') params.set('element', filterElement);
			if (filterType !== 'All') params.set('type', filterType);
			if (filterSeries !== 'All') params.set('series', filterSeries);
			if (showOwnedOnly) params.set('owned', 'true');
			if (searchQuery.trim()) params.set('name', searchQuery.trim());

			const res = await apiFetch<PaginatedResponse>(`/api/weapons?${params.toString()}`);
			
			if (reset) {
				weapons = res.data;
			} else {
				weapons = [...weapons, ...res.data];
			}
			
			total = res.total;
			offset += limit;
		} catch (err: any) {
			error = err.message || 'Failed to load weapons';
		} finally {
			loading = false;
		}
	}

	$: {
		filterElement; filterType; filterSeries; searchQuery; showOwnedOnly;
		loadWeapons(true);
	}

	onMount(() => {
		const observer = new IntersectionObserver((entries) => {
			if (entries[0].isIntersecting && !loading) {
				loadWeapons();
			}
		}, { threshold: 0.1 });

		if (sentinel) observer.observe(sentinel);
		return () => observer.disconnect();
	});

	function toggleRow(id: number) {
		if (expandedIds.has(id)) {
			expandedIds.delete(id);
		} else {
			expandedIds.add(id);
		}
		expandedIds = expandedIds;
	}

	function getOwnershipSummary(copies: WeaponCopy[]) {
		if (copies.length === 0) return 'Not Owned';
		return copies
			.sort((a, b) => b.stars - a.stars)
			.map(c => `${c.stars}★ x${c.quantity}`)
			.join(', ');
	}

	// Registry Actions
	async function saveRegistryWeapon() {
		if (!newWepName.trim()) return;
		addingRegistry = true;
		try {
			const res = await apiFetch<{ data: Weapon }>('/api/weapons', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: newWepName.trim(),
					element: newWepElement,
					type: newWepType,
					series: newWepSeries
				})
			});
			if (res?.data) {
				weapons = [res.data, ...weapons];
				total += 1;
				showAddRegistry = false;
				newWepName = '';
			}
		} catch (err: any) {
			actionError = err.message;
		} finally {
			addingRegistry = false;
		}
	}

	// Copy Actions
	async function updateCopy(wepId: number, copyData: Partial<WeaponCopy>) {
		const weapon = weapons.find(w => w.id === wepId);
		if (!weapon) return;

		const originalCopies = [...weapon.copies];
		
		try {
			// Optimistic Update
			if (copyData.quantity !== undefined && copyData.quantity <= 0) {
				weapon.copies = weapon.copies.filter(c => c.stars !== copyData.stars);
			} else {
				const existing = weapon.copies.find(c => c.stars === copyData.stars);
				if (existing) {
					Object.assign(existing, copyData);
				} else {
					// @ts-ignore
					weapon.copies.push({ ...copyData, weaponId: wepId });
				}
			}
			weapons = [...weapons];

			const res = await apiFetch<{ data: WeaponCopy }>(`/api/weapons/${wepId}/copies`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(copyData)
			});

			// Update with server data (important for IDs and timestamps)
			if (res.data) {
				const index = weapon.copies.findIndex(c => c.stars === res.data.stars);
				if (index !== -1) {
					weapon.copies[index] = res.data;
					weapons = [...weapons];
				}
			} else {
				// Deletion successful
			}
		} catch (err: any) {
			weapon.copies = originalCopies;
			weapons = [...weapons];
			actionError = `Failed to update copy: ${err.message}`;
		}
	}

	async function deleteCopy(wepId: number, stars: number) {
		const weapon = weapons.find(w => w.id === wepId);
		if (!weapon) return;

		const originalCopies = [...weapon.copies];
		try {
			// Optimistic Delete
			weapon.copies = weapon.copies.filter(c => c.stars !== stars);
			weapons = [...weapons];

			await apiFetch(`/api/weapons/${wepId}/copies/${stars}`, { method: 'DELETE' });
		} catch (err: any) {
			weapon.copies = originalCopies;
			weapons = [...weapons];
			actionError = `Failed to delete copy: ${err.message}`;
		}
	}

	async function addEmptyCopy(wepId: number) {
		const stars = 0;
		const weapon = weapons.find(w => w.id === wepId);
		if (!weapon) return;
		if (weapon.copies.some(c => c.stars === stars)) {
			actionError = "A 0★ copy entry already exists. Please update its quantity instead.";
			return;
		}
		await updateCopy(wepId, { stars, quantity: 1, awakeningType: 'None', awakeningLevel: 0, notes: '' });
	}
</script>

<div class="space-y-6">
	<div class="flex justify-between items-end">
		<h1 class="text-2xl font-bold">Weapons</h1>
		<div class="flex items-center gap-4">
			<span class="text-sm text-slate-500">Total: {total}</span>
			<button 
				on:click={() => { showAddRegistry = !showAddRegistry; }}
				class="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm font-medium transition-colors"
			>
				{showAddRegistry ? 'Cancel' : 'Add to Registry'}
			</button>
		</div>
	</div>

	<!-- Filters -->
	<div class="bg-white p-4 rounded-lg shadow-sm border border-slate-200 flex flex-wrap gap-4 items-end sticky top-0 z-20">
		<div class="flex flex-col">
			<label for="search" class="text-xs text-slate-500 mb-1">Search Name</label>
			<input 
				id="search" type="text" bind:value={searchQuery} placeholder="Filter by name..." 
				class="border border-slate-300 rounded px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500 transition-all"
			/>
		</div>
		<div class="flex flex-col">
			<label for="element" class="text-xs text-slate-500 mb-1">Element</label>
			<select id="element" bind:value={filterElement} class="border border-slate-300 rounded px-3 py-1.5 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">
				{#each elements as el}<option value={el}>{el}</option>{/each}
			</select>
		</div>
		<div class="flex flex-col">
			<label for="type" class="text-xs text-slate-500 mb-1">Type</label>
			<select id="type" bind:value={filterType} class="border border-slate-300 rounded px-3 py-1.5 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">
				{#each types as t}<option value={t}>{t}</option>{/each}
			</select>
		</div>
		<div class="flex flex-col">
			<label for="series" class="text-xs text-slate-500 mb-1">Series</label>
			<select id="series" bind:value={filterSeries} class="border border-slate-300 rounded px-3 py-1.5 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">
				{#each seriesList as s}<option value={s}>{s}</option>{/each}
			</select>
		</div>
		<div class="flex items-center h-[34px] ml-2">
			<label class="flex items-center gap-2 cursor-pointer text-sm">
				<input type="checkbox" bind:checked={showOwnedOnly} class="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4" />
				Show owned only
			</label>
		</div>
	</div>

	{#if actionError}
		<div class="bg-red-50 text-red-600 p-3 rounded text-sm flex justify-between items-center border border-red-100">
			<span>{actionError}</span>
			<button on:click={() => actionError = null}>&times;</button>
		</div>
	{/if}

	<div class="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
		<table class="w-full text-left text-sm whitespace-nowrap table-fixed">
			<thead class="bg-slate-50 border-b border-slate-200 text-slate-600">
				<tr>
					<th class="px-4 py-3 font-medium w-1/3">Name</th>
					<th class="px-4 py-3 font-medium w-32">Element</th>
					<th class="px-4 py-3 font-medium w-32">Type</th>
					<th class="px-4 py-3 font-medium w-32">Series</th>
					<th class="px-4 py-3 font-medium">Owned Inventory</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-slate-100">
				{#if showAddRegistry}
					<tr class="bg-blue-50/30">
						<td class="px-4 py-3">
							<input type="text" bind:value={newWepName} placeholder="Weapon name" class="border border-slate-300 rounded px-2 py-1.5 w-full text-sm outline-none focus:ring-2 focus:ring-blue-500" />
						</td>
						<td class="px-4 py-3">
							<select bind:value={newWepElement} class="border border-slate-300 rounded px-2 py-1.5 text-sm w-full bg-white outline-none focus:ring-2 focus:ring-blue-500">
								{#each elements.filter(e => e !== 'All') as el}<option value={el}>{el}</option>{/each}
							</select>
						</td>
						<td class="px-4 py-3">
							<select bind:value={newWepType} class="border border-slate-300 rounded px-2 py-1.5 text-sm w-full bg-white outline-none focus:ring-2 focus:ring-blue-500">
								{#each types.filter(t => t !== 'All') as t}<option value={t}>{t}</option>{/each}
							</select>
						</td>
						<td class="px-4 py-3">
							<select bind:value={newWepSeries} class="border border-slate-300 rounded px-2 py-1.5 text-sm w-full bg-white outline-none focus:ring-2 focus:ring-blue-500">
								{#each seriesList.filter(s => s !== 'All') as s}<option value={s}>{s}</option>{/each}
							</select>
						</td>
						<td class="px-4 py-3">
							<button on:click={saveRegistryWeapon} disabled={addingRegistry} class="bg-blue-600 text-white px-4 py-1.5 rounded text-xs font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors">
								{addingRegistry ? 'Saving...' : 'Add to Registry'}
							</button>
						</td>
					</tr>
				{/if}

				{#each weapons as wep (wep.id)}
					<tr class="hover:bg-slate-50 transition-colors cursor-pointer" on:click={() => toggleRow(wep.id)}>
						<td class="px-4 py-3 font-medium text-slate-900">
							<div class="flex items-center gap-2">
								<span class="transform transition-transform {expandedIds.has(wep.id) ? 'rotate-90' : ''}">▶</span>
								{wep.name}
							</div>
						</td>
						<td class="px-4 py-3 text-slate-700">{wep.element}</td>
						<td class="px-4 py-3 text-slate-700">{wep.type}</td>
						<td class="px-4 py-3 text-slate-700">{wep.series}</td>
						<td class="px-4 py-3 text-slate-500 text-xs italic">
							{getOwnershipSummary(wep.copies)}
						</td>
					</tr>

					{#if expandedIds.has(wep.id)}
						<tr class="bg-slate-50/50">
							<td colspan="5" class="px-4 py-4">
								<div class="max-w-4xl bg-white border border-slate-200 rounded-lg shadow-inner overflow-hidden">
									<table class="w-full text-xs">
										<thead class="bg-slate-100 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
											<tr>
												<th class="px-4 py-2 w-24">Stars</th>
												<th class="px-4 py-2 w-32">Quantity</th>
												<th class="px-4 py-2 w-48">Awakening</th>
												<th class="px-4 py-2">Notes</th>
												<th class="px-4 py-2 w-20">Actions</th>
											</tr>
										</thead>
										<tbody class="divide-y divide-slate-100">
											{#each wep.copies.sort((a, b) => b.stars - a.stars) as copy (copy.stars)}
												<tr>
													<td class="px-4 py-3 font-bold text-blue-600">{copy.stars}★</td>
													<td class="px-4 py-3">
														<div class="flex items-center gap-2">
															<button on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity - 1 })} class="w-6 h-6 border rounded bg-white hover:bg-slate-50">-</button>
															<span class="w-4 text-center">{copy.quantity}</span>
															<button on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity + 1 })} class="w-6 h-6 border rounded bg-white hover:bg-slate-50">+</button>
														</div>
													</td>
													<td class="px-4 py-3">
														<div class="flex items-center gap-1">
															<select 
																value={copy.awakeningType}
																on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningType: e.currentTarget.value })}
																class="border border-slate-300 rounded px-1 py-1 w-24 bg-white"
															>
																{#each awakeningTypes as type}<option value={type}>{type}</option>{/each}
															</select>
															<input 
																type="number" min="0" max="9" value={copy.awakeningLevel}
																disabled={copy.awakeningType === 'None'}
																on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningLevel: Number(e.currentTarget.value) })}
																class="border border-slate-300 rounded px-1 py-1 w-10 text-center disabled:bg-slate-50"
															/>
														</div>
													</td>
													<td class="px-4 py-3">
														<input 
															type="text" value={copy.notes}
															on:blur|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, notes: e.currentTarget.value })}
															placeholder="Notes..."
															class="w-full border border-slate-300 rounded px-2 py-1 outline-none focus:ring-1 focus:ring-blue-400"
														/>
													</td>
													<td class="px-4 py-3 text-right">
														<button on:click|stopPropagation={() => deleteCopy(wep.id, copy.stars)} class="text-red-500 hover:text-red-700 font-medium">Delete</button>
													</td>
												</tr>
											{/each}
											<tr class="bg-slate-50/30">
												<td colspan="5" class="px-4 py-2">
													<button 
														on:click|stopPropagation={() => addEmptyCopy(wep.id)}
														class="text-blue-600 hover:text-blue-800 text-xs font-semibold flex items-center gap-1"
													>
														<span>+ Add new uncap level</span>
													</button>
												</td>
											</tr>
										</tbody>
									</table>
								</div>
							</td>
						</tr>
					{/if}
				{/each}

				<!-- Sentinel -->
				<tr bind:this={sentinel}>
					<td colspan="5" class="px-4 py-8 text-center text-slate-500">
						{#if loading}
							<div class="flex items-center justify-center gap-2">
								<div class="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
								<span>Loading catalog...</span>
							</div>
						{:else if weapons.length >= total && total > 0}
							<span>End of registry.</span>
						{:else if weapons.length === 0 && !loading}
							<span>No weapons found.</span>
						{/if}
					</td>
				</tr>
			</tbody>
		</table>
	</div>
</div>
