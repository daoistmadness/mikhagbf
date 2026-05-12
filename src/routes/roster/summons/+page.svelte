<script lang="ts">
	import { onMount } from 'svelte';
	import { apiFetch } from '$lib/api';

	type SummonCopy = {
		id: number;
		summonId: number;
		stars: number;
		quantity: number;
		notes: string;
	};

	type Summon = {
		id: number;
		name: string;
		element: string;
		series: string;
		copies: SummonCopy[];
	};

	type PaginatedResponse = {
		data: Summon[];
		total: number;
		limit: number;
		offset: number;
	};

	let summons: Summon[] = [];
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
	let filterSeries = 'All';
	let searchQuery = '';
	let showOwnedOnly = false;

	// Add Registry Summon state
	let showAddRegistry = false;
	let newSumName = '';
	let newSumElement = 'Fire';
	let newSumSeries = 'Omega';
	let addingRegistry = false;

	const elements = ['All', 'Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'];
	const seriesList = ['All', 'Omega', 'Primal', 'Providence', 'Genesis', 'Archangel', 'Six Dragons', 'Dynamis', 'Other'];
	const starLevels = [0, 1, 2, 3, 4, 5];

	async function loadSummons(reset = false) {
		if (loading) return;
		if (!reset && summons.length >= total && total > 0) return;

		loading = true;
		error = null;

		if (reset) {
			offset = 0;
			summons = [];
		}

		try {
			const params = new URLSearchParams({
				limit: limit.toString(),
				offset: offset.toString()
			});

			if (filterElement !== 'All') params.set('element', filterElement);
			if (filterSeries !== 'All') params.set('series', filterSeries);
			if (showOwnedOnly) params.set('owned', 'true');
			if (searchQuery.trim()) params.set('name', searchQuery.trim());

			const res = await apiFetch<PaginatedResponse>(`/api/summons?${params.toString()}`);
			
			if (reset) {
				summons = res.data;
			} else {
				summons = [...summons, ...res.data];
			}
			
			total = res.total;
			offset += limit;
		} catch (err: any) {
			error = err.message || 'Failed to load summons';
		} finally {
			loading = false;
		}
	}

	$: {
		filterElement; filterSeries; searchQuery; showOwnedOnly;
		loadSummons(true);
	}

	onMount(() => {
		const observer = new IntersectionObserver((entries) => {
			if (entries[0].isIntersecting && !loading) {
				loadSummons();
			}
		}, { threshold: 0.1 });

		if (sentinel) observer.observe(sentinel);
		return () => observer.disconnect();
	});

	function toggleRow(id: number) {
		expandedIds = expandedIds.includes(id) ? expandedIds.filter((item) => item !== id) : [...expandedIds, id];
	}

	function getSummonSummary(copies: SummonCopy[]) {
		const total = totalCopies(copies);
		if (total === 0) return 'Not owned';
		return sortedCopies(copies)
			.map((copy) => `${copy.quantity} ${copy.stars}★ ${copy.quantity === 1 ? 'copy' : 'copies'}`)
			.join(' · ');
	}

	function totalCopies(copies: SummonCopy[]) {
		return copies.reduce((sum, copy) => sum + copy.quantity, 0);
	}

	function sortedCopies(copies: SummonCopy[]) {
		return [...copies].sort((a, b) => b.stars - a.stars);
	}

	function findCopy(copies: SummonCopy[], stars: number) {
		return copies.find((copy) => copy.stars === stars);
	}

	// Registry Actions
	async function saveRegistrySummon() {
		if (!newSumName.trim()) return;
		addingRegistry = true;
		try {
			const res = await apiFetch<{ data: Summon }>('/api/summons', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: newSumName.trim(),
					element: newSumElement,
					series: newSumSeries
				})
			});
			if (res?.data) {
				summons = [res.data, ...summons];
				total += 1;
				showAddRegistry = false;
				newSumName = '';
			}
		} catch (err: any) {
			actionError = err.message;
		} finally {
			addingRegistry = false;
		}
	}

	// Copy Actions
	async function updateCopy(summonId: number, copyData: Partial<SummonCopy>) {
		const summon = summons.find(s => s.id === summonId);
		if (!summon || copyData.stars === undefined) return;

		const originalCopies = summon.copies.map((copy) => ({ ...copy }));
		
		try {
			// Optimistic Update
			if (copyData.quantity !== undefined && copyData.quantity <= 0) {
				summon.copies = summon.copies.filter(c => c.stars !== copyData.stars);
			} else {
				const existing = summon.copies.find(c => c.stars === copyData.stars);
				if (existing) {
					Object.assign(existing, copyData);
				} else {
					summon.copies.push({
						id: 0,
						summonId,
						stars: copyData.stars,
						quantity: copyData.quantity ?? 1,
						notes: copyData.notes ?? ''
					});
				}
			}
			summons = [...summons];

			const res = await apiFetch<{ data: SummonCopy }>(`/api/summons/${summonId}/copies`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(copyData)
			});

			if (res.data) {
				const index = summon.copies.findIndex(c => c.stars === res.data.stars);
				if (index !== -1) {
					summon.copies[index] = res.data;
					summons = [...summons];
				}
			}
		} catch (err: any) {
			summon.copies = originalCopies;
			summons = [...summons];
			actionError = `Failed to update copy: ${err.message}`;
		}
	}

	async function deleteCopy(summonId: number, stars: number) {
		const summon = summons.find(s => s.id === summonId);
		if (!summon) return;

		const originalCopies = [...summon.copies];
		try {
			// Optimistic Delete
			summon.copies = summon.copies.filter(c => c.stars !== stars);
			summons = [...summons];

			await apiFetch(`/api/summons/${summonId}/copies/${stars}`, { method: 'DELETE' });
		} catch (err: any) {
			summon.copies = originalCopies;
			summons = [...summons];
			actionError = `Failed to delete copy: ${err.message}`;
		}
	}

	async function addEmptyCopy(summonId: number) {
		const summon = summons.find(s => s.id === summonId);
		if (!summon) return;
		await incrementCopy(summonId, 0);
	}

	async function incrementCopy(summonId: number, stars: number) {
		const summon = summons.find(s => s.id === summonId);
		if (!summon) return;
		const existing = findCopy(summon.copies, stars);
		await updateCopy(summonId, {
			stars,
			quantity: (existing?.quantity ?? 0) + 1,
			notes: existing?.notes ?? ''
		});
	}

	function handleQuantityInput(summonId: number, stars: number, event: Event) {
		const value = Number((event.currentTarget as HTMLInputElement).value);
		if (Number.isInteger(value)) updateCopy(summonId, { stars, quantity: value });
	}
</script>

<div class="space-y-6">
	<div class="flex justify-between items-end">
		<h1 class="text-2xl font-bold">Summons</h1>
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
				class="border border-slate-300 rounded px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
			/>
		</div>
		<div class="flex flex-col">
			<label for="element" class="text-xs text-slate-500 mb-1">Element</label>
			<select id="element" bind:value={filterElement} class="border border-slate-300 rounded px-3 py-1.5 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">
				{#each elements as el (el)}<option value={el}>{el}</option>{/each}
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
					<th class="px-4 py-3 font-medium w-48">Series</th>
					<th class="px-4 py-3 font-medium">Owned Inventory</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-slate-100">
				{#if showAddRegistry}
					<tr class="bg-blue-50/30">
						<td class="px-4 py-3">
							<input type="text" bind:value={newSumName} placeholder="Summon name" class="border border-slate-300 rounded px-2 py-1.5 w-full text-sm outline-none focus:ring-2 focus:ring-blue-500" />
						</td>
						<td class="px-4 py-3">
							<select bind:value={newSumElement} class="border border-slate-300 rounded px-2 py-1.5 text-sm w-full bg-white outline-none focus:ring-2 focus:ring-blue-500">
								{#each elements.filter(e => e !== 'All') as el (el)}<option value={el}>{el}</option>{/each}
							</select>
						</td>
						<td class="px-4 py-3">
							<select bind:value={newSumSeries} class="border border-slate-300 rounded px-2 py-1.5 text-sm w-full bg-white outline-none focus:ring-2 focus:ring-blue-500">
								{#each seriesList.filter(s => s !== 'All') as s (s)}<option value={s}>{s}</option>{/each}
							</select>
						</td>
						<td class="px-4 py-3">
							<button on:click={saveRegistrySummon} disabled={addingRegistry} class="bg-blue-600 text-white px-4 py-1.5 rounded text-xs font-medium hover:bg-blue-700 disabled:opacity-50">
								{addingRegistry ? 'Saving...' : 'Add to Registry'}
							</button>
						</td>
					</tr>
				{/if}

				{#each summons as sum (sum.id)}
					<tr class="hover:bg-slate-50 transition-colors cursor-pointer" on:click={() => toggleRow(sum.id)}>
						<td class="px-4 py-3 font-medium text-slate-900">
							<div class="flex items-center gap-2">
								<span class="transform transition-transform {expandedIds.includes(sum.id) ? 'rotate-90' : ''}">▶</span>
								{sum.name}
							</div>
						</td>
						<td class="px-4 py-3 text-slate-700">{sum.element}</td>
						<td class="px-4 py-3 text-slate-700">{sum.series}</td>
						<td class="px-4 py-3 text-slate-600 text-xs">
							<span class="{totalCopies(sum.copies) > 0 ? 'font-medium text-slate-700' : 'italic text-slate-500'}">{getSummonSummary(sum.copies)}</span>
						</td>
					</tr>

					{#if expandedIds.includes(sum.id)}
						<tr class="bg-slate-50/50">
							<td colspan="4" class="px-4 py-4">
								<div class="max-w-3xl bg-white border border-slate-200 rounded-lg shadow-inner overflow-hidden">
									<div class="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
										<p class="text-sm font-bold text-slate-900">{totalCopies(sum.copies)} total owned {totalCopies(sum.copies) === 1 ? 'copy' : 'copies'}</p>
										<div class="flex flex-wrap gap-1">
											{#each starLevels as stars (stars)}
												<button on:click|stopPropagation={() => incrementCopy(sum.id, stars)} class="px-2 py-1 border border-slate-300 rounded bg-white text-xs font-semibold hover:bg-blue-50 hover:border-blue-200">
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
												<th class="px-4 py-2">Notes</th>
												<th class="px-4 py-2 w-20">Actions</th>
											</tr>
										</thead>
										<tbody class="divide-y divide-slate-100">
											{#each sortedCopies(sum.copies) as copy (copy.stars)}
												<tr>
													<td class="px-4 py-3">
														<span class="inline-flex items-center justify-center min-w-12 px-2 py-1 rounded bg-blue-50 text-blue-700 font-bold border border-blue-100">{copy.stars}★</span>
													</td>
													<td class="px-4 py-3">
														<div class="flex items-center gap-2">
															<button aria-label="Decrease {copy.stars} star summon copies" on:click|stopPropagation={() => updateCopy(sum.id, { stars: copy.stars, quantity: copy.quantity - 1 })} class="w-7 h-7 border rounded bg-white hover:bg-slate-50">-</button>
															<input aria-label="{copy.stars} star summon copy quantity" type="number" min="0" max="99" value={copy.quantity} on:change|stopPropagation={(e) => handleQuantityInput(sum.id, copy.stars, e)} class="w-16 border border-slate-300 rounded px-2 py-1 text-center font-semibold" />
															<button aria-label="Increase {copy.stars} star summon copies" on:click|stopPropagation={() => updateCopy(sum.id, { stars: copy.stars, quantity: copy.quantity + 1 })} class="w-7 h-7 border rounded bg-white hover:bg-slate-50">+</button>
														</div>
													</td>
													<td class="px-4 py-3">
														<input 
															type="text" value={copy.notes}
															on:blur|stopPropagation={(e) => updateCopy(sum.id, { stars: copy.stars, notes: e.currentTarget.value })}
															placeholder="Notes..."
															class="w-full border border-slate-300 rounded px-2 py-1 outline-none focus:ring-1 focus:ring-blue-400"
														/>
													</td>
													<td class="px-4 py-3 text-right">
														<button on:click|stopPropagation={() => deleteCopy(sum.id, copy.stars)} class="text-red-500 hover:text-red-700 font-medium">Delete</button>
													</td>
												</tr>
											{/each}
											{#if sum.copies.length === 0}
												<tr class="bg-slate-50/30">
													<td colspan="4" class="px-4 py-4 text-center text-slate-500">
														No owned copies recorded.
													</td>
												</tr>
											{/if}
											<tr class="bg-slate-50/30">
												<td colspan="4" class="px-4 py-2">
													<div class="flex gap-2 items-center">
														<button on:click|stopPropagation={() => addEmptyCopy(sum.id)} class="text-blue-600 hover:text-blue-800 text-xs font-semibold">
															+ Add dropped 0★ copy
														</button>
													</div>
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
					<td colspan="4" class="px-4 py-8 text-center text-slate-500">
						{#if loading}
							<div class="flex items-center justify-center gap-2">
								<div class="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
								<span>Loading catalog...</span>
							</div>
						{:else if summons.length >= total && total > 0}
							<span>End of registry.</span>
						{:else if summons.length === 0 && !loading}
							<span>No summons found.</span>
						{/if}
					</td>
				</tr>
			</tbody>
		</table>
	</div>
</div>
