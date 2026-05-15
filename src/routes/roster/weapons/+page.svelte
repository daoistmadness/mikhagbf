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

<div class="space-y-6 text-base-content">
	<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div class="space-y-1">
			<h1 class="text-2xl font-bold">Weapons</h1>
			<p class="text-sm text-base-content/60">Track copies, awakenings, and owned registry rows.</p>
		</div>
		<div class="flex flex-wrap items-center gap-3">
			<span class="text-sm text-base-content/60">Total: {total}</span>
			<button on:click={() => { showAddRegistry = !showAddRegistry; }} class="btn btn-primary btn-sm h-10">
				{showAddRegistry ? 'Cancel' : 'Add to Registry'}
			</button>
		</div>
	</div>

	<div class="sticky top-3 z-20 card bg-base-100 border border-base-200 p-4 shadow-sm rounded-lg">
		<div class="grid gap-4 md:grid-cols-4">
			<div class="flex flex-col gap-1">
				<label for="search" class="text-xs text-base-content/60">Search Name</label>
				<input id="search" type="text" bind:value={searchQuery} placeholder="Filter by name..." class="input input-bordered input-sm w-full" />
			</div>
			<div class="flex flex-col gap-1">
				<label for="element" class="text-xs text-base-content/60">Element</label>
				<select id="element" bind:value={filterElement} class="select select-bordered select-sm w-full">
					{#each elements as el (el)}<option value={el}>{el}</option>{/each}
				</select>
			</div>
			<div class="flex flex-col gap-1">
				<label for="type" class="text-xs text-base-content/60">Type</label>
				<select id="type" bind:value={filterType} class="select select-bordered select-sm w-full">
					{#each types as t (t)}<option value={t}>{t}</option>{/each}
				</select>
			</div>
			<div class="flex flex-col gap-1">
				<label for="series" class="text-xs text-base-content/60">Series</label>
				<select id="series" bind:value={filterSeries} class="select select-bordered select-sm w-full">
					{#each seriesList as s (s)}<option value={s}>{s}</option>{/each}
				</select>
			</div>
			<div class="flex items-center md:col-span-4">
				<label class="flex min-h-11 items-center gap-2 rounded-md border border-base-200 px-3 text-sm cursor-pointer">
					<input type="checkbox" bind:checked={showOwnedOnly} class="checkbox checkbox-primary checkbox-sm" />
					Show owned only
				</label>
			</div>
		</div>
	</div>

	{#if actionError}
		<div class="alert alert-error text-sm p-3 shadow-sm flex justify-between items-center animate-in fade-in slide-in-from-top-2">
			<span>{actionError}</span>
			<button class="font-bold hover:underline" on:click={() => actionError = null}>Dismiss</button>
		</div>
	{/if}

	<div class="hidden md:block overflow-hidden rounded-lg border border-base-200 bg-base-100 shadow-sm">
		<table class="table table-sm w-full table-fixed text-left whitespace-nowrap">
			<thead class="bg-base-200 border-b border-base-200 text-base-content/70">
				<tr>
					<th class="w-1/3 px-4 py-3 font-medium">Name</th>
					<th class="w-32 px-4 py-3 font-medium">Element</th>
					<th class="w-32 px-4 py-3 font-medium">Type</th>
					<th class="w-32 px-4 py-3 font-medium">Series</th>
					<th class="px-4 py-3 font-medium">Owned Inventory</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-base-200">
				{#if showAddRegistry}
					<tr class="bg-primary/5">
						<td class="px-4 py-3"><input type="text" bind:value={newWepName} placeholder="Weapon name" class="input input-bordered input-sm w-full" /></td>
						<td class="px-4 py-3"><select bind:value={newWepElement} class="select select-bordered select-sm w-full bg-base-100">{#each elements.filter((e) => e !== 'All') as el (el)}<option value={el}>{el}</option>{/each}</select></td>
						<td class="px-4 py-3"><select bind:value={newWepType} class="select select-bordered select-sm w-full bg-base-100">{#each types.filter((t) => t !== 'All') as t (t)}<option value={t}>{t}</option>{/each}</select></td>
						<td class="px-4 py-3"><select bind:value={newWepSeries} class="select select-bordered select-sm w-full bg-base-100">{#each seriesList.filter((s) => s !== 'All') as s (s)}<option value={s}>{s}</option>{/each}</select></td>
						<td class="px-4 py-3"><button on:click={saveRegistryWeapon} disabled={addingRegistry} class="btn btn-primary btn-sm w-full min-h-11 h-auto">{addingRegistry ? 'Saving...' : 'Add to Registry'}</button></td>
					</tr>
				{/if}
				{#each weapons as wep (wep.id)}
					<tr class="cursor-pointer transition-colors hover:bg-base-200" on:click={() => toggleRow(wep.id)}>
						<td class="px-4 py-3 font-medium text-base-content">
							<div class="flex items-center gap-2">
								<span class="transform transition-transform {expandedIds.includes(wep.id) ? 'rotate-90' : ''}">▶</span>
								{wep.name}
							</div>
						</td>
						<td class="px-4 py-3 text-base-content/80">{wep.element}</td>
						<td class="px-4 py-3 text-base-content/80">{wep.type}</td>
						<td class="px-4 py-3 text-base-content/80">{wep.series}</td>
						<td class="px-4 py-3 text-xs text-base-content/60"><span class="{totalCopies(wep.copies) > 0 ? 'font-medium text-base-content/80' : 'italic text-base-content/50'}">{getOwnershipSummary(wep.copies)}</span></td>
					</tr>
					{#if expandedIds.includes(wep.id)}
						<tr class="bg-base-200/30">
							<td colspan="5" class="px-4 py-4">
								<div class="max-w-5xl overflow-hidden rounded-lg border border-base-300 bg-base-100 shadow-inner">
									<div class="flex flex-wrap items-center justify-between gap-3 border-b border-base-200 px-4 py-3 bg-base-200/50">
										<p class="text-sm font-bold text-base-content">{totalCopies(wep.copies)} total owned {totalCopies(wep.copies) === 1 ? 'copy' : 'copies'}</p>
										<div class="flex flex-wrap gap-1">
											{#each starLevels as stars (stars)}
												<button 
													on:click|stopPropagation={() => incrementCopy(wep.id, stars)} 
													class="btn btn-ghost btn-xs border border-base-300 bg-base-100 hover:bg-primary/10 hover:border-primary/20"
												>+{stars}★</button>
											{/each}
										</div>
									</div>
									<table class="table table-xs w-full text-xs">
										<thead class="bg-base-300 border-b border-base-200 text-base-content/60 uppercase tracking-wider">
											<tr>
												<th class="w-32 px-4 py-2">Uncap State</th>
												<th class="w-40 px-4 py-2">Copies Owned</th>
												<th class="w-56 px-4 py-2">Awakening</th>
												<th class="px-4 py-2">Notes</th>
												<th class="w-20 px-4 py-2">Actions</th>
											</tr>
										</thead>
										<tbody class="divide-y divide-base-200">
											{#each sortedCopies(wep.copies) as copy (copy.stars)}
												<tr>
													<td class="px-4 py-3"><span class="badge badge-primary badge-outline badge-sm font-bold min-w-12">{copy.stars}★</span></td>
													<td class="px-4 py-3">
														<div class="flex items-center gap-2">
															<button aria-label="Decrease {copy.stars} star weapon copies" on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity - 1 })} class="btn btn-square btn-ghost btn-xs border border-base-300 bg-base-100 hover:bg-base-200">-</button>
															<input aria-label="{copy.stars} star weapon copy quantity" type="number" min="0" max="99" value={copy.quantity} on:change|stopPropagation={(e) => handleQuantityInput(wep.id, copy.stars, e)} class="input input-bordered input-xs w-16 text-center font-semibold" />
															<button aria-label="Increase {copy.stars} star weapon copies" on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity + 1 })} class="btn btn-square btn-ghost btn-xs border border-base-300 bg-base-100 hover:bg-base-200">+</button>
														</div>
													</td>
													<td class="px-4 py-3"><div class="flex items-center gap-1"><select value={copy.awakeningType} on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningType: e.currentTarget.value })} class="select select-bordered select-xs w-28 bg-base-100">{#each awakeningTypes as type (type)}<option value={type}>{type}</option>{/each}</select><input type="number" min="0" max="9" value={copy.awakeningLevel} disabled={copy.awakeningType === 'None'} on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningLevel: Number(e.currentTarget.value) })} class="input input-bordered input-xs w-12 text-center" /></div></td>
													<td class="px-4 py-3"><input type="text" value={copy.notes} on:blur|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, notes: e.currentTarget.value })} placeholder="Notes..." class="input input-bordered input-xs w-full bg-base-100/50 focus:bg-base-100" /></td>
													<td class="px-4 py-3 text-right"><button on:click|stopPropagation={() => deleteCopy(wep.id, copy.stars)} class="btn btn-ghost btn-xs text-error hover:bg-error/10">Delete</button></td>
												</tr>
											{/each}
											{#if wep.copies.length === 0}
												<tr class="bg-base-200/30"><td colspan="5" class="px-4 py-4 text-center text-base-content/50 italic">No owned copies recorded.</td></tr>
											{/if}
											<tr class="bg-base-200/30"><td colspan="5" class="px-4 py-2"><button on:click|stopPropagation={() => addEmptyCopy(wep.id)} class="btn btn-ghost btn-xs text-primary hover:bg-primary/10 font-bold">+ Add dropped 0★ copy</button></td></tr>
										</tbody>
									</table>
								</div>
							</td>
						</tr>
					{/if}
				{/each}
				<tr bind:this={sentinel}>
					<td colspan="5" class="px-4 py-8 text-center text-base-content/50">
						{#if loading}
							<div class="flex items-center justify-center gap-2">
								<span class="loading loading-spinner loading-sm text-primary"></span>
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

	<div class="space-y-3 md:hidden">
		{#if showAddRegistry}
			<div class="space-y-3 rounded-lg border border-primary/10 bg-primary/5 p-4">
				<input type="text" bind:value={newWepName} placeholder="Weapon name" class="input input-bordered input-sm w-full" />
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
					<select bind:value={newWepElement} class="select select-bordered select-sm w-full bg-base-100">{#each elements.filter((e) => e !== 'All') as el (el)}<option value={el}>{el}</option>{/each}</select>
					<select bind:value={newWepType} class="select select-bordered select-sm w-full bg-base-100">{#each types.filter((t) => t !== 'All') as t (t)}<option value={t}>{t}</option>{/each}</select>
					<select bind:value={newWepSeries} class="select select-bordered select-sm w-full bg-base-100">{#each seriesList.filter((s) => s !== 'All') as s (s)}<option value={s}>{s}</option>{/each}</select>
				</div>
				<button on:click={saveRegistryWeapon} disabled={addingRegistry} class="btn btn-primary btn-sm w-full">
					{addingRegistry ? 'Saving...' : 'Add to Registry'}
				</button>
			</div>
		{/if}

		{#each weapons as wep (wep.id)}
			<article class="card bg-base-100 border border-base-200 p-4 shadow-sm">
				<button type="button" class="w-full text-left" on:click={() => toggleRow(wep.id)}>
					<div class="flex items-start justify-between gap-3">
						<div class="min-w-0 flex-1 space-y-2">
							<div class="flex items-center gap-2">
								<span class="transition-transform {expandedIds.includes(wep.id) ? 'rotate-90' : ''}">▶</span>
								<h2 class="truncate text-base font-semibold text-base-content">{wep.name}</h2>
							</div>
							<div class="flex flex-wrap gap-2 text-xs text-base-content/70">
								<span class="badge badge-ghost badge-sm">{wep.element}</span>
								<span class="badge badge-ghost badge-sm">{wep.type}</span>
								<span class="badge badge-ghost badge-sm">{wep.series}</span>
								<span class="badge badge-sm font-medium {totalCopies(wep.copies) > 0 ? 'badge-success badge-outline' : 'badge-ghost'}">{getOwnershipSummary(wep.copies)}</span>
							</div>
						</div>
						<span class="badge badge-outline badge-sm text-base-content/60">{totalCopies(wep.copies)} owned</span>
					</div>
				</button>

				{#if expandedIds.includes(wep.id)}
					<div class="mt-4 space-y-3 border-t border-base-200 pt-4">
						<div class="flex flex-wrap items-center justify-between gap-3">
							<p class="text-sm font-bold text-base-content">{totalCopies(wep.copies)} total owned {totalCopies(wep.copies) === 1 ? 'copy' : 'copies'}</p>
							<div class="flex flex-wrap gap-1">
								{#each starLevels as stars (stars)}
									<button 
										on:click|stopPropagation={() => incrementCopy(wep.id, stars)} 
										class="btn btn-ghost btn-xs border border-base-300 bg-base-100 hover:bg-primary/10 hover:border-primary/20"
									>+{stars}★</button>
								{/each}
							</div>
						</div>
						<div class="space-y-3">
							{#each sortedCopies(wep.copies) as copy (copy.stars)}
								<div class="card bg-base-200/50 border border-base-300 p-3">
									<div class="flex flex-wrap items-start justify-between gap-3">
										<span class="badge badge-primary badge-outline badge-sm font-bold">{copy.stars}★</span>
										<button 
											on:click|stopPropagation={() => deleteCopy(wep.id, copy.stars)} 
											class="btn btn-ghost btn-xs text-error hover:bg-error/10"
										>Delete</button>
									</div>
									<div class="mt-3 grid gap-3">
										<div class="flex items-center gap-2">
											<button 
												aria-label="Decrease {copy.stars} star weapon copies" 
												on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity - 1 })} 
												class="btn btn-square btn-ghost btn-xs border border-base-300 bg-base-100 hover:bg-base-200"
											>-</button>
											<input 
												aria-label="{copy.stars} star weapon copy quantity" 
												type="number" 
												min="0" 
												max="99" 
												value={copy.quantity} 
												on:change|stopPropagation={(e) => handleQuantityInput(wep.id, copy.stars, e)} 
												class="input input-bordered input-xs min-w-0 flex-1 text-center font-semibold" 
											/>
											<button 
												aria-label="Increase {copy.stars} star weapon copies" 
												on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity + 1 })} 
												class="btn btn-square btn-ghost btn-xs border border-base-300 bg-base-100 hover:bg-base-200"
											>+</button>
										</div>
										<div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_84px]">
											<select value={copy.awakeningType} on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningType: e.currentTarget.value })} class="select select-bordered select-sm w-full bg-base-100">{#each awakeningTypes as type (type)}<option value={type}>{type}</option>{/each}</select>
											<input type="number" min="0" max="9" value={copy.awakeningLevel} disabled={copy.awakeningType === 'None'} on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningLevel: Number(e.currentTarget.value) })} class="input input-bordered input-sm w-full text-center" />
										</div>
										<input 
											type="text" 
											value={copy.notes} 
											on:blur|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, notes: e.currentTarget.value })} 
											placeholder="Notes..." 
											class="input input-bordered input-sm w-full bg-base-100/50 focus:bg-base-100" 
										/>
									</div>
								</div>
							{/each}
							{#if wep.copies.length === 0}
								<div class="rounded border border-dashed border-base-300 bg-base-100/50 px-4 py-5 text-center text-sm text-base-content/50 italic">No owned copies recorded.</div>
							{/if}
						</div>
						<button 
							on:click|stopPropagation={() => addEmptyCopy(wep.id)} 
							class="btn btn-ghost btn-sm text-primary hover:bg-primary/10 font-bold"
						>+ Add dropped 0★ copy</button>
					</div>
				{/if}
			</article>
		{/each}

		<div bind:this={sentinel} class="py-4 text-center text-base-content/50">
			{#if loading}
				<div class="flex items-center justify-center gap-2">
					<span class="loading loading-spinner loading-sm text-primary"></span>
					<span>Loading catalog...</span>
				</div>
			{:else if weapons.length >= total && total > 0}
				<span>End of registry.</span>
			{:else if weapons.length === 0 && !loading}
				<span>No weapons found.</span>
			{/if}
		</div>
	</div>
</div>
