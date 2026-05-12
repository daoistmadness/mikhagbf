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
	<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div class="space-y-1">
			<h1 class="text-2xl font-bold">Weapons</h1>
			<p class="text-sm text-slate-500">Track copies, awakenings, and owned registry rows.</p>
		</div>
		<div class="flex flex-wrap items-center gap-3">
			<span class="text-sm text-slate-500">Total: {total}</span>
			<button on:click={() => { showAddRegistry = !showAddRegistry; }} class="inline-flex items-center justify-center rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700">
				{showAddRegistry ? 'Cancel' : 'Add to Registry'}
			</button>
		</div>
	</div>

	<div class="sticky top-3 z-20 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
		<div class="grid gap-4 md:grid-cols-4">
			<div class="flex flex-col gap-1">
				<label for="search" class="text-xs text-slate-500">Search Name</label>
				<input id="search" type="text" bind:value={searchQuery} placeholder="Filter by name..." class="w-full rounded border border-slate-300 px-3 py-2 text-sm outline-none transition-all focus:ring-2 focus:ring-blue-500" />
			</div>
			<div class="flex flex-col gap-1">
				<label for="element" class="text-xs text-slate-500">Element</label>
				<select id="element" bind:value={filterElement} class="w-full rounded border border-slate-300 px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">
					{#each elements as el (el)}<option value={el}>{el}</option>{/each}
				</select>
			</div>
			<div class="flex flex-col gap-1">
				<label for="type" class="text-xs text-slate-500">Type</label>
				<select id="type" bind:value={filterType} class="w-full rounded border border-slate-300 px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">
					{#each types as t (t)}<option value={t}>{t}</option>{/each}
				</select>
			</div>
			<div class="flex flex-col gap-1">
				<label for="series" class="text-xs text-slate-500">Series</label>
				<select id="series" bind:value={filterSeries} class="w-full rounded border border-slate-300 px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">
					{#each seriesList as s (s)}<option value={s}>{s}</option>{/each}
				</select>
			</div>
			<div class="flex items-center md:col-span-4">
				<label class="flex min-h-11 items-center gap-2 rounded-md border border-slate-200 px-3 text-sm cursor-pointer">
					<input type="checkbox" bind:checked={showOwnedOnly} class="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
					Show owned only
				</label>
			</div>
		</div>
	</div>

	{#if actionError}
		<div class="rounded border border-red-100 bg-red-50 p-3 text-sm text-red-600">
			{actionError}
			<button class="ml-2 font-medium underline" on:click={() => actionError = null}>Dismiss</button>
		</div>
	{/if}

	<div class="hidden md:block overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
		<table class="w-full table-fixed text-left text-sm whitespace-nowrap">
			<thead class="bg-slate-50 border-b border-slate-200 text-slate-600">
				<tr>
					<th class="w-1/3 px-4 py-3 font-medium">Name</th>
					<th class="w-32 px-4 py-3 font-medium">Element</th>
					<th class="w-32 px-4 py-3 font-medium">Type</th>
					<th class="w-32 px-4 py-3 font-medium">Series</th>
					<th class="px-4 py-3 font-medium">Owned Inventory</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-slate-100">
				{#if showAddRegistry}
					<tr class="bg-blue-50/30">
						<td class="px-4 py-3"><input type="text" bind:value={newWepName} placeholder="Weapon name" class="w-full rounded border border-slate-300 px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500" /></td>
						<td class="px-4 py-3"><select bind:value={newWepElement} class="w-full rounded border border-slate-300 px-2 py-1.5 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">{#each elements.filter((e) => e !== 'All') as el (el)}<option value={el}>{el}</option>{/each}</select></td>
						<td class="px-4 py-3"><select bind:value={newWepType} class="w-full rounded border border-slate-300 px-2 py-1.5 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">{#each types.filter((t) => t !== 'All') as t (t)}<option value={t}>{t}</option>{/each}</select></td>
						<td class="px-4 py-3"><select bind:value={newWepSeries} class="w-full rounded border border-slate-300 px-2 py-1.5 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">{#each seriesList.filter((s) => s !== 'All') as s (s)}<option value={s}>{s}</option>{/each}</select></td>
						<td class="px-4 py-3"><button on:click={saveRegistryWeapon} disabled={addingRegistry} class="inline-flex min-h-11 items-center justify-center rounded bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50">{addingRegistry ? 'Saving...' : 'Add to Registry'}</button></td>
					</tr>
				{/if}
				{#each weapons as wep (wep.id)}
					<tr class="cursor-pointer transition-colors hover:bg-slate-50" on:click={() => toggleRow(wep.id)}>
						<td class="px-4 py-3 font-medium text-slate-900">
							<div class="flex items-center gap-2">
								<span class="transform transition-transform {expandedIds.includes(wep.id) ? 'rotate-90' : ''}">▶</span>
								{wep.name}
							</div>
						</td>
						<td class="px-4 py-3 text-slate-700">{wep.element}</td>
						<td class="px-4 py-3 text-slate-700">{wep.type}</td>
						<td class="px-4 py-3 text-slate-700">{wep.series}</td>
						<td class="px-4 py-3 text-xs text-slate-600"><span class="{totalCopies(wep.copies) > 0 ? 'font-medium text-slate-700' : 'italic text-slate-500'}">{getOwnershipSummary(wep.copies)}</span></td>
					</tr>
					{#if expandedIds.includes(wep.id)}
						<tr class="bg-slate-50/50">
							<td colspan="5" class="px-4 py-4">
								<div class="max-w-5xl overflow-hidden rounded-lg border border-slate-200 bg-white shadow-inner">
									<div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
										<p class="text-sm font-bold text-slate-900">{totalCopies(wep.copies)} total owned {totalCopies(wep.copies) === 1 ? 'copy' : 'copies'}</p>
										<div class="flex flex-wrap gap-1">{#each starLevels as stars (stars)}<button on:click|stopPropagation={() => incrementCopy(wep.id, stars)} class="inline-flex min-h-9 items-center justify-center rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold hover:bg-blue-50 hover:border-blue-200">+{stars}★</button>{/each}</div>
									</div>
									<table class="w-full text-xs">
										<thead class="border-b border-slate-200 bg-slate-100 text-slate-500 uppercase tracking-wider">
											<tr>
												<th class="w-32 px-4 py-2">Uncap State</th>
												<th class="w-40 px-4 py-2">Copies Owned</th>
												<th class="w-56 px-4 py-2">Awakening</th>
												<th class="px-4 py-2">Notes</th>
												<th class="w-20 px-4 py-2">Actions</th>
											</tr>
										</thead>
										<tbody class="divide-y divide-slate-100">
											{#each sortedCopies(wep.copies) as copy (copy.stars)}
												<tr>
													<td class="px-4 py-3"><span class="inline-flex min-w-12 items-center justify-center rounded border border-blue-100 bg-blue-50 px-2 py-1 font-bold text-blue-700">{copy.stars}★</span></td>
													<td class="px-4 py-3">
														<div class="flex items-center gap-2">
															<button aria-label="Decrease {copy.stars} star weapon copies" on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity - 1 })} class="h-7 w-7 rounded border bg-white hover:bg-slate-50">-</button>
															<input aria-label="{copy.stars} star weapon copy quantity" type="number" min="0" max="99" value={copy.quantity} on:change|stopPropagation={(e) => handleQuantityInput(wep.id, copy.stars, e)} class="w-16 rounded border border-slate-300 px-2 py-1 text-center font-semibold" />
															<button aria-label="Increase {copy.stars} star weapon copies" on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity + 1 })} class="h-7 w-7 rounded border bg-white hover:bg-slate-50">+</button>
														</div>
													</td>
													<td class="px-4 py-3"><div class="flex items-center gap-1"><select value={copy.awakeningType} on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningType: e.currentTarget.value })} class="w-28 rounded border border-slate-300 bg-white px-1 py-1">{#each awakeningTypes as type (type)}<option value={type}>{type}</option>{/each}</select><input type="number" min="0" max="9" value={copy.awakeningLevel} disabled={copy.awakeningType === 'None'} on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningLevel: Number(e.currentTarget.value) })} class="w-12 rounded border border-slate-300 px-1 py-1 text-center disabled:bg-slate-50" /></div></td>
													<td class="px-4 py-3"><input type="text" value={copy.notes} on:blur|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, notes: e.currentTarget.value })} placeholder="Notes..." class="w-full rounded border border-slate-300 px-2 py-1 outline-none focus:ring-1 focus:ring-blue-400" /></td>
													<td class="px-4 py-3 text-right"><button on:click|stopPropagation={() => deleteCopy(wep.id, copy.stars)} class="font-medium text-red-500 hover:text-red-700">Delete</button></td>
												</tr>
											{/each}
											{#if wep.copies.length === 0}
												<tr class="bg-slate-50/30"><td colspan="5" class="px-4 py-4 text-center text-slate-500">No owned copies recorded.</td></tr>
											{/if}
											<tr class="bg-slate-50/30"><td colspan="5" class="px-4 py-2"><button on:click|stopPropagation={() => addEmptyCopy(wep.id)} class="text-xs font-semibold text-blue-600 hover:text-blue-800">+ Add dropped 0★ copy</button></td></tr>
										</tbody>
									</table>
								</div>
							</td>
						</tr>
					{/if}
				{/each}
				<tr bind:this={sentinel}>
					<td colspan="5" class="px-4 py-8 text-center text-slate-500">
						{#if loading}
							<div class="flex items-center justify-center gap-2"><div class="h-4 w-4 rounded-full border-2 border-blue-600 border-t-transparent animate-spin"></div><span>Loading catalog...</span></div>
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
			<div class="space-y-3 rounded-lg border border-blue-200 bg-blue-50/40 p-4">
				<input type="text" bind:value={newWepName} placeholder="Weapon name" class="w-full rounded border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500" />
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
					<select bind:value={newWepElement} class="w-full rounded border border-slate-300 px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">{#each elements.filter((e) => e !== 'All') as el (el)}<option value={el}>{el}</option>{/each}</select>
					<select bind:value={newWepType} class="w-full rounded border border-slate-300 px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">{#each types.filter((t) => t !== 'All') as t (t)}<option value={t}>{t}</option>{/each}</select>
					<select bind:value={newWepSeries} class="w-full rounded border border-slate-300 px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">{#each seriesList.filter((s) => s !== 'All') as s (s)}<option value={s}>{s}</option>{/each}</select>
				</div>
				<button on:click={saveRegistryWeapon} disabled={addingRegistry} class="inline-flex min-h-11 items-center justify-center rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50">
					{addingRegistry ? 'Saving...' : 'Add to Registry'}
				</button>
			</div>
		{/if}

		{#each weapons as wep (wep.id)}
			<article class="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
				<button type="button" class="w-full text-left" on:click={() => toggleRow(wep.id)}>
					<div class="flex items-start justify-between gap-3">
						<div class="min-w-0 flex-1 space-y-2">
							<div class="flex items-center gap-2">
								<span class="transition-transform {expandedIds.includes(wep.id) ? 'rotate-90' : ''}">▶</span>
								<h2 class="truncate text-base font-semibold text-slate-900">{wep.name}</h2>
							</div>
							<div class="flex flex-wrap gap-2 text-xs text-slate-500">
								<span class="rounded bg-slate-100 px-2 py-1">{wep.element}</span>
								<span class="rounded bg-slate-100 px-2 py-1">{wep.type}</span>
								<span class="rounded bg-slate-100 px-2 py-1">{wep.series}</span>
								<span class="rounded px-2 py-1 font-medium {totalCopies(wep.copies) > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}">{getOwnershipSummary(wep.copies)}</span>
							</div>
						</div>
						<span class="rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-500">{totalCopies(wep.copies)} owned</span>
					</div>
				</button>

				{#if expandedIds.includes(wep.id)}
					<div class="mt-4 space-y-3 border-t border-slate-100 pt-4">
						<div class="flex flex-wrap items-center justify-between gap-3">
							<p class="text-sm font-bold text-slate-900">{totalCopies(wep.copies)} total owned {totalCopies(wep.copies) === 1 ? 'copy' : 'copies'}</p>
							<div class="flex flex-wrap gap-1">{#each starLevels as stars (stars)}<button on:click|stopPropagation={() => incrementCopy(wep.id, stars)} class="inline-flex min-h-9 items-center justify-center rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold hover:bg-blue-50 hover:border-blue-200">+{stars}★</button>{/each}</div>
						</div>
						<div class="space-y-3">
							{#each sortedCopies(wep.copies) as copy (copy.stars)}
								<div class="rounded border border-slate-200 bg-slate-50 p-3">
									<div class="flex flex-wrap items-start justify-between gap-3">
										<span class="inline-flex items-center justify-center rounded border border-blue-100 bg-blue-50 px-2 py-1 text-xs font-bold text-blue-700">{copy.stars}★</span>
										<button on:click|stopPropagation={() => deleteCopy(wep.id, copy.stars)} class="text-sm font-medium text-red-600 hover:text-red-700">Delete</button>
									</div>
									<div class="mt-3 grid gap-3">
										<div class="flex items-center gap-2">
											<button aria-label="Decrease {copy.stars} star weapon copies" on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity - 1 })} class="inline-flex h-9 w-9 items-center justify-center rounded border border-slate-300 bg-white">-</button>
											<input aria-label="{copy.stars} star weapon copy quantity" type="number" min="0" max="99" value={copy.quantity} on:change|stopPropagation={(e) => handleQuantityInput(wep.id, copy.stars, e)} class="min-w-0 flex-1 rounded border border-slate-300 px-3 py-2 text-center text-sm font-semibold" />
											<button aria-label="Increase {copy.stars} star weapon copies" on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity + 1 })} class="inline-flex h-9 w-9 items-center justify-center rounded border border-slate-300 bg-white">+</button>
										</div>
										<div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_84px]">
											<select value={copy.awakeningType} on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningType: e.currentTarget.value })} class="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm">{#each awakeningTypes as type (type)}<option value={type}>{type}</option>{/each}</select>
											<input type="number" min="0" max="9" value={copy.awakeningLevel} disabled={copy.awakeningType === 'None'} on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningLevel: Number(e.currentTarget.value) })} class="w-full rounded border border-slate-300 px-3 py-2 text-center text-sm disabled:bg-slate-100" />
										</div>
										<input type="text" value={copy.notes} on:blur|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, notes: e.currentTarget.value })} placeholder="Notes..." class="w-full rounded border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-blue-400" />
									</div>
								</div>
							{/each}
							{#if wep.copies.length === 0}
								<div class="rounded border border-dashed border-slate-300 bg-white px-4 py-5 text-center text-sm text-slate-500">No owned copies recorded.</div>
							{/if}
						</div>
						<button on:click|stopPropagation={() => addEmptyCopy(wep.id)} class="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-800">+ Add dropped 0★ copy</button>
					</div>
				{/if}
			</article>
		{/each}

		<div bind:this={sentinel} class="py-4 text-center text-slate-500">
			{#if loading}
				<div class="flex items-center justify-center gap-2"><div class="h-4 w-4 rounded-full border-2 border-blue-600 border-t-transparent animate-spin"></div><span>Loading catalog...</span></div>
			{:else if weapons.length >= total && total > 0}
				<span>End of registry.</span>
			{:else if weapons.length === 0 && !loading}
				<span>No weapons found.</span>
			{/if}
		</div>
	</div>
</div>
