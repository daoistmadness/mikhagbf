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
	let expandedIds: number[] = [];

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
	const starLevels = [0, 1, 2, 3, 4, 5];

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
		expandedIds = expandedIds.includes(id) ? expandedIds.filter((item) => item !== id) : [...expandedIds, id];
	}

	function getOwnershipSummary(copies: WeaponCopy[]) {
		const total = totalCopies(copies);
		if (total === 0) return 'Not owned';
		return sortedCopies(copies)
			.map((copy) => `${copy.quantity} ${copy.stars}★ ${copy.quantity === 1 ? 'copy' : 'copies'}`)
			.join(' · ');
	}

	function totalCopies(copies: WeaponCopy[]) {
		return copies.reduce((sum, copy) => sum + copy.quantity, 0);
	}

	function sortedCopies(copies: WeaponCopy[]) {
		return [...copies].sort((a, b) => b.stars - a.stars);
	}

	function findCopy(copies: WeaponCopy[], stars: number) {
		return copies.find((copy) => copy.stars === stars);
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
		if (!weapon || copyData.stars === undefined) return;

		const originalCopies = weapon.copies.map((copy) => ({ ...copy }));
		
		try {
			// Optimistic Update
			if (copyData.quantity !== undefined && copyData.quantity <= 0) {
				weapon.copies = weapon.copies.filter(c => c.stars !== copyData.stars);
			} else {
				const existing = weapon.copies.find(c => c.stars === copyData.stars);
				if (existing) {
					Object.assign(existing, {
						...copyData,
						awakeningLevel: copyData.awakeningType === 'None' ? 0 : copyData.awakeningLevel ?? existing.awakeningLevel
					});
				} else {
					weapon.copies.push({
						id: 0,
						weaponId: wepId,
						stars: copyData.stars,
						quantity: copyData.quantity ?? 1,
						awakeningType: copyData.awakeningType ?? 'None',
						awakeningLevel: copyData.awakeningType === 'None' ? 0 : copyData.awakeningLevel ?? 0,
						notes: copyData.notes ?? ''
					});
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
		const weapon = weapons.find(w => w.id === wepId);
		if (!weapon) return;
		await incrementCopy(wepId, 0);
	}

	async function incrementCopy(wepId: number, stars: number) {
		const weapon = weapons.find(w => w.id === wepId);
		if (!weapon) return;
		const existing = findCopy(weapon.copies, stars);
		await updateCopy(wepId, {
			stars,
			quantity: (existing?.quantity ?? 0) + 1,
			awakeningType: existing?.awakeningType ?? 'None',
			awakeningLevel: existing?.awakeningLevel ?? 0,
			notes: existing?.notes ?? ''
		});
	}

	function handleQuantityInput(wepId: number, stars: number, event: Event) {
		const value = Number((event.currentTarget as HTMLInputElement).value);
		if (Number.isInteger(value)) updateCopy(wepId, { stars, quantity: value });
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
				{#each elements as el (el)}<option value={el}>{el}</option>{/each}
			</select>
		</div>
		<div class="flex flex-col">
			<label for="type" class="text-xs text-slate-500 mb-1">Type</label>
			<select id="type" bind:value={filterType} class="border border-slate-300 rounded px-3 py-1.5 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">
				{#each types as t (t)}<option value={t}>{t}</option>{/each}
			</select>
		</div>
		<div class="flex flex-col">
			<label for="series" class="text-xs text-slate-500 mb-1">Series</label>
			<select id="series" bind:value={filterSeries} class="border border-slate-300 rounded px-3 py-1.5 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">
				{#each seriesList as s (s)}<option value={s}>{s}</option>{/each}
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
								{#each elements.filter(e => e !== 'All') as el (el)}<option value={el}>{el}</option>{/each}
							</select>
						</td>
						<td class="px-4 py-3">
							<select bind:value={newWepType} class="border border-slate-300 rounded px-2 py-1.5 text-sm w-full bg-white outline-none focus:ring-2 focus:ring-blue-500">
								{#each types.filter(t => t !== 'All') as t (t)}<option value={t}>{t}</option>{/each}
							</select>
						</td>
						<td class="px-4 py-3">
							<select bind:value={newWepSeries} class="border border-slate-300 rounded px-2 py-1.5 text-sm w-full bg-white outline-none focus:ring-2 focus:ring-blue-500">
								{#each seriesList.filter(s => s !== 'All') as s (s)}<option value={s}>{s}</option>{/each}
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
								<span class="transform transition-transform {expandedIds.includes(wep.id) ? 'rotate-90' : ''}">▶</span>
								{wep.name}
							</div>
						</td>
						<td class="px-4 py-3 text-slate-700">{wep.element}</td>
						<td class="px-4 py-3 text-slate-700">{wep.type}</td>
						<td class="px-4 py-3 text-slate-700">{wep.series}</td>
						<td class="px-4 py-3 text-slate-600 text-xs">
							<span class="{totalCopies(wep.copies) > 0 ? 'font-medium text-slate-700' : 'italic text-slate-500'}">{getOwnershipSummary(wep.copies)}</span>
						</td>
					</tr>

					{#if expandedIds.includes(wep.id)}
						<tr class="bg-slate-50/50">
							<td colspan="5" class="px-4 py-4">
								<div class="max-w-5xl bg-white border border-slate-200 rounded-lg shadow-inner overflow-hidden">
									<div class="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
										<div>
											<p class="text-sm font-bold text-slate-900">{totalCopies(wep.copies)} total owned {totalCopies(wep.copies) === 1 ? 'copy' : 'copies'}</p>
										</div>
										<div class="flex flex-wrap gap-1">
											{#each starLevels as stars (stars)}
												<button on:click|stopPropagation={() => incrementCopy(wep.id, stars)} class="px-2 py-1 border border-slate-300 rounded bg-white text-xs font-semibold hover:bg-blue-50 hover:border-blue-200">
													+{stars}★
												</button>
											{/each}
										</div>
									</div>
									<table class="w-full text-xs">
										<thead class="bg-slate-100 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
											<tr>
												<th class="px-4 py-2 w-32">Uncap State</th>
												<th class="px-4 py-2 w-40">Copies Owned</th>
												<th class="px-4 py-2 w-56">Awakening</th>
												<th class="px-4 py-2">Notes</th>
												<th class="px-4 py-2 w-20">Actions</th>
											</tr>
										</thead>
										<tbody class="divide-y divide-slate-100">
											{#each sortedCopies(wep.copies) as copy (copy.stars)}
												<tr>
													<td class="px-4 py-3">
														<span class="inline-flex items-center justify-center min-w-12 px-2 py-1 rounded bg-blue-50 text-blue-700 font-bold border border-blue-100">{copy.stars}★</span>
													</td>
													<td class="px-4 py-3">
														<div class="flex items-center gap-2">
															<button aria-label="Decrease {copy.stars} star weapon copies" on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity - 1 })} class="w-7 h-7 border rounded bg-white hover:bg-slate-50">-</button>
															<input aria-label="{copy.stars} star weapon copy quantity" type="number" min="0" max="99" value={copy.quantity} on:change|stopPropagation={(e) => handleQuantityInput(wep.id, copy.stars, e)} class="w-16 border border-slate-300 rounded px-2 py-1 text-center font-semibold" />
															<button aria-label="Increase {copy.stars} star weapon copies" on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity + 1 })} class="w-7 h-7 border rounded bg-white hover:bg-slate-50">+</button>
														</div>
													</td>
													<td class="px-4 py-3">
														<div class="flex items-center gap-1">
															<select 
																value={copy.awakeningType}
																on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningType: e.currentTarget.value })}
																class="border border-slate-300 rounded px-1 py-1 w-28 bg-white"
															>
																{#each awakeningTypes as type (type)}<option value={type}>{type}</option>{/each}
															</select>
															<input 
																type="number" min="0" max="9" value={copy.awakeningLevel}
																disabled={copy.awakeningType === 'None'}
																on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningLevel: Number(e.currentTarget.value) })}
																class="border border-slate-300 rounded px-1 py-1 w-12 text-center disabled:bg-slate-50"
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
											{#if wep.copies.length === 0}
												<tr class="bg-slate-50/30">
													<td colspan="5" class="px-4 py-4 text-center text-slate-500">
														No owned copies recorded.
													</td>
												</tr>
											{/if}
											<tr class="bg-slate-50/30">
												<td colspan="5" class="px-4 py-2">
													<button 
														on:click|stopPropagation={() => addEmptyCopy(wep.id)}
														class="text-blue-600 hover:text-blue-800 text-xs font-semibold flex items-center gap-1"
													>
														<span>+ Add dropped 0★ copy</span>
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
