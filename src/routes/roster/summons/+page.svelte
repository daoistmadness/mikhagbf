<script lang="ts">
	import { invalidate } from '$app/navigation';
	import { onMount, tick } from 'svelte';
	import type { PageData } from './$types';
	import { apiFetch } from '$lib/api';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import ElementSwitcher from '$lib/components/ElementSwitcher.svelte';
	import MutationStatus from '$lib/components/MutationStatus.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import ElementBadge from '$lib/components/ElementBadge.svelte';
	import StarsBadge from '$lib/components/StarsBadge.svelte';

	export let data: PageData;

	type SummonCopy = {
		id: number;
		summonId: number;
		stars: number;
		quantity: number;
		notes: string;
		plusMarks: number;
		subAuraRelevance: boolean;
		isFavorite: boolean;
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

	let summons: Summon[] = (data.summons ?? []) as Summon[];
	let loading = false;
	let error: string | null = data.error ?? null;
	let actionError: string | null = null;
	let ownedCopyCount = 0;

	// Pagination & Infinite Scroll
	let offset = summons.length;
	let total = data.total ?? 0;
	const limit = 50;
	let desktopSentinel: HTMLElement | null = null;
	let mobileSentinel: HTMLElement | null = null;
	let observer: IntersectionObserver | null = null;
	let observedDesktopSentinel: HTMLElement | null = null;
	let observedMobileSentinel: HTMLElement | null = null;
	let scrollY = 0;
	let viewportHeight = 0;
	let mounted = false;

	// UI State
	let expandedIds: number[] = [];

	// Filters
	let filterElement = 'All';
	let filterSeries = 'All';
	let searchQuery = '';
	let showOwnedOnly = false;
	let firstFilterRun = true;

	// Add Registry Summon state
	let showAddRegistry = false;
	let showAddRegistryModal = false;
	let newSumName = '';
	let newSumElement = 'Fire';
	let newSumSeries = 'Omega';
	let addingRegistry = false;
	let mutationState: 'idle' | 'saving' | 'success' | 'error' = 'idle';
	let mutationMessage = '';
	let mutationTimer: ReturnType<typeof setTimeout> | null = null;
	let addRegistryButton: HTMLButtonElement;
	let addRegistryNameInput: HTMLInputElement;

	const elements = ['All', 'Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'];
	const seriesList = ['All', 'Omega', 'Primal', 'Providence', 'Genesis', 'Archangel', 'Six Dragons', 'Dynamis', 'Other'];
	const starLevels = [0, 1, 2, 3, 4, 5];

	$: ownedCopyCount = summons.reduce((sum, summon) => sum + totalCopies(summon.copies), 0);

	function setMutationState(state: typeof mutationState, message = '') {
		mutationState = state;
		mutationMessage = message;
		if (mutationTimer) clearTimeout(mutationTimer);
		if (state === 'success') {
			mutationTimer = setTimeout(() => {
				mutationState = 'idle';
				mutationMessage = '';
			}, 1800);
		}
	}

	async function openAddRegistryModal() {
		showAddRegistryModal = true;
		await tick();
		addRegistryNameInput?.focus();
	}

	async function closeAddRegistryModal() {
		showAddRegistryModal = false;
		await tick();
		addRegistryButton?.focus();
	}

	function clearSummonFilters() {
		filterElement = 'All';
		filterSeries = 'All';
		searchQuery = '';
		showOwnedOnly = false;
	}

	function loadMoreIfNeeded() {
		if (!mounted || loading || (summons.length >= total && total > 0)) return;

		const documentHeight = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
		const nearBottom = viewportHeight + scrollY >= documentHeight - 200;
		if (nearBottom) {
			void loadSummons();
		}
	}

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
			offset = summons.length;
		} catch (err: any) {
			error = err.message || 'Failed to load summons';
		} finally {
			loading = false;
		}
	}

	$: {
		filterElement; filterSeries; searchQuery; showOwnedOnly;

		if (firstFilterRun) {
			firstFilterRun = false;
		} else {
			loadSummons(true);
		}
	}

	$: if (observer) {
		if (desktopSentinel && observedDesktopSentinel !== desktopSentinel) {
			observer.observe(desktopSentinel);
			observedDesktopSentinel = desktopSentinel;
		}

		if (mobileSentinel && observedMobileSentinel !== mobileSentinel) {
			observer.observe(mobileSentinel);
			observedMobileSentinel = mobileSentinel;
		}
	}

	$: if (mounted) {
		scrollY;
		viewportHeight;
		loadMoreIfNeeded();
	}

	onMount(() => {
		mounted = true;

		observer = new IntersectionObserver((entries) => {
			if (entries[0].isIntersecting && !loading && (summons.length < total || total === 0)) {
				void loadSummons();
			}
		}, { threshold: 0.1 });

		void tick().then(() => loadMoreIfNeeded());

		return () => observer?.disconnect();
	});

	function toggleRow(id: number) {
		expandedIds = expandedIds.includes(id) ? expandedIds.filter((item) => item !== id) : [...expandedIds, id];
	}

	function handleRowKeydown(event: KeyboardEvent, id: number) {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			toggleRow(id);
		}
	}

	function getSummonSummary(copies: SummonCopy[]) {
		const total = totalCopies(copies);
		if (total === 0) return 'Not owned';
		return sortedCopies(copies)
			.map((copy) => {
				let text = `${copy.quantity} ${copy.stars}★`;
				const extras: string[] = [];
				if (copy.plusMarks > 0) extras.push(`+${copy.plusMarks}`);
				if (copy.subAuraRelevance) extras.push(`Sub-Aura`);
				if (copy.isFavorite) extras.push(`★`);
				if (extras.length > 0) {
					text += ` (${extras.join(', ')})`;
				}
				return text;
			})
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
		setMutationState('saving', 'Creating custom summon.');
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
				showAddRegistryModal = false;
				newSumName = '';
				await tick();
				addRegistryButton?.focus();
				setMutationState('success', 'Custom summon created.');
			}
		} catch (err: any) {
			actionError = err.message;
			setMutationState('error', actionError ?? 'Failed to add summon');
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
						notes: copyData.notes ?? '',
						plusMarks: copyData.plusMarks ?? 0,
						subAuraRelevance: copyData.subAuraRelevance ?? false,
						isFavorite: copyData.isFavorite ?? false
					});
				}
			}
			summons = [...summons];
			setMutationState('saving', `Saving ${summon.name}.`);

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
			setMutationState('success', `${summon.name} saved.`);
		} catch (err: any) {
			summon.copies = originalCopies;
			summons = [...summons];
			actionError = `Failed to update copy: ${err.message}`;
			setMutationState('error', `Failed to save ${summon.name}.`);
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
			notes: existing?.notes ?? '',
			plusMarks: existing?.plusMarks ?? 0,
			subAuraRelevance: existing?.subAuraRelevance ?? false,
			isFavorite: existing?.isFavorite ?? false
		});
	}

	function handleQuantityInput(summonId: number, stars: number, event: Event) {
		const value = Number((event.currentTarget as HTMLInputElement).value);
		if (Number.isInteger(value)) updateCopy(summonId, { stars, quantity: value });
	}
</script>

<svelte:head>
	<title>Summons | Mikhagbf</title>
	<meta
		name="description"
		content="Manage your owned summons and copy states."
	/>
</svelte:head>

<svelte:window bind:scrollY bind:innerHeight={viewportHeight} />

<div class="space-y-6 text-base-content">

	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Roster', href: '/roster/characters' }, { label: 'Summons' }]} />
	<PageHeader
		title="Summons"
		description="Track summon copies and registry rows."
	>
		<span slot="metadata" class="text-sm text-base-content/60">Total: {total}</span>
		<button slot="actions" bind:this={addRegistryButton} on:click={openAddRegistryModal} class="btn btn-primary btn-sm h-10">
			Add to Registry
		</button>
	</PageHeader>

	<ElementSwitcher active={filterElement === 'All' || filterElement === 'Any' ? 'Fire' : filterElement as 'Fire' | 'Water' | 'Earth' | 'Wind' | 'Light' | 'Dark'} onChange={(element) => { filterElement = element; }} />
	<MutationStatus state={mutationState} message={mutationMessage} />

	{#if total === 0 && !loading && !searchQuery && filterElement === 'All' && filterSeries === 'All'}
		<EmptyState
			title="No summon copies tracked yet"
			description="Add summon copies and uncaps so grids, teams, and exports can account for your summons."
		>
			<div slot="action" class="flex flex-wrap justify-center gap-3 mt-2">
				<a href="/sync-tool" class="btn btn-primary btn-sm min-h-10 font-bold">Open Sync Tool</a>
				<button class="btn btn-outline btn-sm min-h-10 font-bold" on:click={openAddRegistryModal}>Add Custom Summon</button>
			</div>
		</EmptyState>
	{:else}
		<div class="sticky top-2 z-20 card bg-base-100 border border-base-200 p-3 sm:p-4 shadow-md rounded-lg">
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 md:gap-4">
			<div class="flex flex-col gap-1 sm:col-span-2 md:col-span-1">
				<label for="search" class="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-base-content/50 sm:text-xs">Search Name</label>
				<input id="search" type="text" bind:value={searchQuery} placeholder="Filter by name..." class="input input-bordered input-sm h-10 w-full sm:h-8" />
			</div>
			<div class="flex flex-col gap-1">
				<label for="element" class="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-base-content/50 sm:text-xs">Element</label>
				<select id="element" bind:value={filterElement} class="select select-bordered select-sm h-10 w-full sm:h-8">
					{#each elements as el (el)}<option value={el}>{el}</option>{/each}
				</select>
			</div>
			<div class="flex flex-col gap-1">
				<label for="series" class="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-base-content/50 sm:text-xs">Series</label>
				<select id="series" bind:value={filterSeries} class="select select-bordered select-sm h-10 w-full sm:h-8">
					{#each seriesList as s (s)}<option value={s}>{s}</option>{/each}
				</select>
			</div>
			<div class="flex items-center sm:col-span-2 md:col-span-4">
				<label class="flex h-10 w-full cursor-pointer items-center gap-3 rounded-md border border-base-200 px-3 text-sm transition-colors hover:bg-base-200/50 sm:h-8">
					<input type="checkbox" bind:checked={showOwnedOnly} class="checkbox checkbox-primary checkbox-sm" />
					<span class="text-xs font-medium">Show owned only</span>
				</label>
			</div>
		</div>
	</div>

	{#if actionError}
		<div class="alert alert-error text-sm p-3 shadow-sm flex justify-between items-center animate-in fade-in slide-in-from-top-2" role="alert">
			<span>{actionError}</span>
			<button class="font-bold hover:underline" on:click={() => actionError = null} aria-label="Dismiss summon error">Dismiss</button>
		</div>
	{/if}

	{#if error}
		<div class="alert alert-error items-start text-sm shadow-sm" role="alert">
			<div>
				<p class="font-bold">Summons could not load.</p>
				<p>{error}</p>
			</div>
			<button class="btn btn-outline btn-sm" on:click={() => loadSummons(true)}>Retry</button>
		</div>
	{/if}

	{#if total > 0 && ownedCopyCount === 0 && !loading && !searchQuery && filterElement === 'All' && filterSeries === 'All'}
		<div class="alert alert-info items-start gap-3 shadow-sm" role="note">
			<div class="space-y-1">
				<p class="font-semibold text-base-content">No summon copies tracked yet</p>
				<p class="text-sm text-base-content/70">
					Add summon copies and uncaps so grids, teams, and exports can account for your summons.
				</p>
			</div>
			<div class="flex flex-wrap gap-2">
				<a href="/sync-tool" class="btn btn-primary btn-sm min-h-10">Open Sync Tool</a>
				<button class="btn btn-outline btn-sm min-h-10 font-bold" on:click={openAddRegistryModal}>Add summon</button>
			</div>
		</div>
	{/if}

	{#if showAddRegistryModal}
		<div class="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="add-summon-title" aria-describedby="add-summon-help" tabindex="-1" on:keydown={(event) => { if (event.key === 'Escape') void closeAddRegistryModal(); }}>
			<div class="modal-box max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] overflow-y-auto p-4 sm:p-6">
				<h2 id="add-summon-title" class="text-lg font-bold">Add custom summon</h2>
				<p id="add-summon-help" class="mt-1 text-sm text-base-content/70">Create a registry row without changing copy management behavior.</p>
				<div class="mt-5 space-y-3">
					<label for="new-summon-name" class="sr-only">Summon name</label>
					<input id="new-summon-name" bind:this={addRegistryNameInput} type="text" bind:value={newSumName} placeholder="Summon name" class="input input-bordered input-sm min-h-10 w-full" />
					<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<label for="new-summon-element" class="sr-only">Summon element</label>
						<select id="new-summon-element" bind:value={newSumElement} class="select select-bordered select-sm min-h-10 w-full bg-base-100">{#each elements.filter((e) => e !== 'All') as el (el)}<option value={el}>{el}</option>{/each}</select>
						<label for="new-summon-series" class="sr-only">Summon series</label>
						<select id="new-summon-series" bind:value={newSumSeries} class="select select-bordered select-sm min-h-10 w-full bg-base-100">{#each seriesList.filter((s) => s !== 'All') as s (s)}<option value={s}>{s}</option>{/each}</select>
					</div>
				</div>
				<div class="modal-action grid grid-cols-2 gap-2 sm:flex">
					<button class="btn btn-ghost min-h-11" on:click={closeAddRegistryModal}>Cancel</button>
					<button on:click={saveRegistrySummon} disabled={addingRegistry} class="btn btn-primary min-h-11">
						{addingRegistry ? 'Saving...' : 'Add to Registry'}
					</button>
				</div>
			</div>
		</div>
	{/if}

	<div class="hidden md:block overflow-hidden rounded-lg border border-base-200 bg-base-100 shadow-sm">
		<table class="table table-sm w-full table-fixed text-left whitespace-nowrap">
			<thead class="bg-base-200 border-b border-base-200 text-base-content/70">
				<tr>
					<th class="w-1/3 px-4 py-3 font-medium">Name</th>
					<th class="w-32 px-4 py-3 font-medium">Element</th>
					<th class="w-48 px-4 py-3 font-medium">Series</th>
					<th class="px-4 py-3 font-medium">Owned Inventory</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-base-200">
				{#if showAddRegistry}
					<tr class="bg-primary/5">
						<td class="px-4 py-3"><input type="text" bind:value={newSumName} placeholder="Summon name" class="input input-bordered input-sm w-full" /></td>
						<td class="px-4 py-3"><select bind:value={newSumElement} class="select select-bordered select-sm w-full bg-base-100">{#each elements.filter((e) => e !== 'All') as el (el)}<option value={el}>{el}</option>{/each}</select></td>
						<td class="px-4 py-3"><select bind:value={newSumSeries} class="select select-bordered select-sm w-full bg-base-100">{#each seriesList.filter((s) => s !== 'All') as s (s)}<option value={s}>{s}</option>{/each}</select></td>
						<td class="px-4 py-3"><button on:click={saveRegistrySummon} disabled={addingRegistry} class="btn btn-primary btn-sm w-full">{addingRegistry ? 'Saving...' : 'Add to Registry'}</button></td>
					</tr>
				{/if}
				{#each summons as sum (sum.id)}
					<tr class="cursor-pointer transition-colors hover:bg-base-200" on:click={() => toggleRow(sum.id)} on:keydown={(event) => handleRowKeydown(event, sum.id)} tabindex="0" aria-expanded={expandedIds.includes(sum.id)} aria-label={`${expandedIds.includes(sum.id) ? 'Collapse' : 'Expand'} ${sum.name} copy details`}>
						<td class="px-4 py-3 font-medium text-base-content">
							<div class="flex items-center gap-2">
								<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 transition-transform shrink-0 {expandedIds.includes(sum.id) ? 'rotate-90' : ''}" aria-hidden="true">
									<path fill-rule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clip-rule="evenodd" />
								</svg>
								{sum.name}
								{#if sum.copies.some(c => c.isFavorite)}
									<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 text-warning inline shrink-0" aria-hidden="true">
										<path d="M10.868 2.784c-.304-.793-1.432-.793-1.736 0l-1.748 4.57-4.887.433c-.85.075-1.19 1.123-.548 1.684l3.729 3.253-1.086 4.86c-.189.845.72 1.505 1.455 1.06L10 16.273l4.364 2.371c.735.445 1.644-.215 1.455-1.06l-1.086-4.86 3.73-3.253c.642-.56.302-1.609-.549-1.684l-4.887-.433-1.748-4.57z" />
									</svg>
								{/if}
							</div>
						</td>
						<td class="px-4 py-3 text-base-content/80"><ElementBadge element={sum.element} /></td>
						<td class="px-4 py-3 text-base-content/80">{sum.series}</td>
						<td class="px-4 py-3 text-xs text-base-content/60"><span class="{totalCopies(sum.copies) > 0 ? 'font-medium text-base-content/80' : 'italic text-base-content/50'}">{getSummonSummary(sum.copies)}</span></td>
					</tr>
					{#if expandedIds.includes(sum.id)}
						<tr class="bg-base-200/50">
							<td colspan="4" class="px-4 py-4">
								<div class="max-w-3xl overflow-hidden rounded-lg border border-base-200 bg-base-100 shadow-inner">
									<div class="flex flex-wrap items-center justify-between gap-3 border-b border-base-200 px-4 py-3 bg-base-200/30">
										<p class="text-sm font-bold text-base-content">{totalCopies(sum.copies)} total owned {totalCopies(sum.copies) === 1 ? 'copy' : 'copies'}</p>
										<div class="flex flex-wrap gap-1">
											{#each starLevels as stars (stars)}
												<button
													on:click|stopPropagation={() => incrementCopy(sum.id, stars)}
													class="btn btn-ghost btn-xs border-base-300 bg-base-100 hover:bg-primary/10 hover:border-primary/20"
												>+{stars}★</button>
											{/each}
										</div>
									</div>
									<table class="table table-xs w-full">
										<thead class="bg-base-300 text-base-content/60 uppercase tracking-wider">
											<tr>
												<th class="w-32 px-4 py-2 font-semibold">Uncap State</th>
												<th class="w-40 px-4 py-2 font-semibold">Copies Owned</th>
												<th class="w-32 px-4 py-2 font-semibold">Plus Marks</th>
												<th class="w-40 px-4 py-2 font-semibold">Sub-Aura Rel.</th>
												<th class="px-4 py-2 font-semibold">Notes</th>
												<th class="w-20 px-4 py-2 text-center font-semibold">Actions</th>
											</tr>
										</thead>
										<tbody class="divide-y divide-base-200">
											{#each sortedCopies(sum.copies) as copy (copy.stars)}
												<tr class="hover:bg-base-200/40 transition-colors">
													<td class="px-4 py-3">
														<div class="flex items-center gap-2">
															<StarsBadge stars={copy.stars} class="badge-sm min-w-12" />
															<button
																aria-label={copy.isFavorite ? "Unfavorite copy" : "Favorite copy"}
																on:click|stopPropagation={() => updateCopy(sum.id, { stars: copy.stars, isFavorite: !copy.isFavorite })}
																class="btn btn-ghost btn-xs p-0 min-h-0 h-auto hover:bg-transparent"
															>
																<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill={copy.isFavorite ? "currentColor" : "none"} stroke="currentColor" class="w-4 h-4 {copy.isFavorite ? 'text-warning' : 'text-base-content/30 hover:text-warning'}" aria-hidden="true">
																	<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.868 2.784c-.304-.793-1.432-.793-1.736 0l-1.748 4.57-4.887.433c-.85.075-1.19 1.123-.548 1.684l3.729 3.253-1.086 4.86c-.189.845.72 1.505 1.455 1.06L10 16.273l4.364 2.371c.735.445 1.644-.215 1.455-1.06l-1.086-4.86 3.73-3.253c.642-.56.302-1.609-.549-1.684l-4.887-.433-1.748-4.57z" />
																</svg>
															</button>
														</div>
													</td>
													<td class="px-4 py-3">
														<div class="flex items-center gap-1">
															<button
																aria-label="Decrease {copy.stars} star summon copies"
																on:click|stopPropagation={() => updateCopy(sum.id, { stars: copy.stars, quantity: copy.quantity - 1 })}
																class="btn btn-square btn-ghost btn-xs border border-base-300 bg-base-100 hover:bg-base-200"
															>-</button>
															<input
																aria-label="{copy.stars} star summon copy quantity"
																type="number"
																min="0"
																max="99"
																value={copy.quantity}
																on:change|stopPropagation={(e) => handleQuantityInput(sum.id, copy.stars, e)}
																class="input input-bordered input-xs w-12 text-center font-semibold"
															/>
															<button
																aria-label="Increase {copy.stars} star summon copies"
																on:click|stopPropagation={() => updateCopy(sum.id, { stars: copy.stars, quantity: copy.quantity + 1 })}
																class="btn btn-square btn-ghost btn-xs border border-base-300 bg-base-100 hover:bg-base-200"
															>+</button>
														</div>
													</td>
													<td class="px-4 py-3">
														<input
															aria-label="Plus Marks"
															type="number"
															min="0"
															max="99"
															value={copy.plusMarks}
															on:change|stopPropagation={(e) => updateCopy(sum.id, { stars: copy.stars, plusMarks: Number(e.currentTarget.value) })}
															class="input input-bordered input-xs w-16 text-center"
														/>
													</td>
													<td class="px-4 py-3">
														<label class="flex items-center gap-2 cursor-pointer">
															<input
																type="checkbox"
																checked={copy.subAuraRelevance}
																on:change|stopPropagation={(e) => updateCopy(sum.id, { stars: copy.stars, subAuraRelevance: e.currentTarget.checked })}
																class="checkbox checkbox-primary checkbox-xs"
															/>
															<span class="text-xs">Yes</span>
														</label>
													</td>
													<td class="px-4 py-3">
														<input
															type="text"
															value={copy.notes}
															on:blur|stopPropagation={(e) => updateCopy(sum.id, { stars: copy.stars, notes: e.currentTarget.value })}
															placeholder="Notes..."
															class="input input-bordered input-xs w-full bg-base-100/50 focus:bg-base-100"
														/>
													</td>
													<td class="px-4 py-3 text-center">
														<button
															on:click|stopPropagation={() => deleteCopy(sum.id, copy.stars)}
															class="btn btn-ghost btn-xs text-error hover:bg-error/10"
														>Delete</button>
													</td>
												</tr>
											{/each}
											{#if sum.copies.length === 0}
												<tr class="bg-base-200/20">
													<td colspan="6" class="px-4 py-6 text-center text-base-content/60">No copies recorded. Add a dropped 0★ copy below.</td>
												</tr>
											{/if}
											<tr class="bg-base-200/30">
												<td colspan="6" class="px-4 py-2">
													<button
														on:click|stopPropagation={() => addEmptyCopy(sum.id)}
														class="btn btn-ghost btn-xs text-primary hover:bg-primary/10 font-bold"
													>+ Add dropped 0★ copy</button>
												</td>
											</tr>
										</tbody>
									</table>
								</div>
							</td>
						</tr>
					{/if}
				{/each}
			</tbody>
		</table>
	</div>

	<div bind:this={desktopSentinel} class="hidden md:block rounded-lg border border-dashed border-base-300 bg-base-100 px-4 py-6 text-center text-sm text-base-content/60">
		{#if loading}
			<div class="flex items-center justify-center gap-2">
				<span class="loading loading-spinner loading-sm text-primary"></span>
				<span>Loading catalog...</span>
			</div>
		{:else if summons.length >= total && total > 0}
			<span>End of registry.</span>
		{:else if summons.length === 0 && !loading}
			<EmptyState
				title="No summons match these filters"
				description="Clear filters or add a custom summon."
				class="border-none bg-transparent shadow-none"
			>
				<div slot="action" class="flex gap-2 max-w-xs mx-auto">
					<button class="btn btn-outline btn-sm min-h-10 w-full" on:click={clearSummonFilters}>Clear filters</button>
					<button class="btn btn-primary btn-sm min-h-10 w-full" on:click={openAddRegistryModal}>Add summon</button>
				</div>
			</EmptyState>
		{/if}
	</div>
	<div class="space-y-3 md:hidden">
		{#if showAddRegistry}
			<div class="space-y-3 rounded-lg border border-primary/10 bg-primary/5 p-4">
				<input type="text" bind:value={newSumName} placeholder="Summon name" class="input input-bordered input-sm w-full" />
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<select bind:value={newSumElement} class="select select-bordered select-sm w-full bg-base-100">{#each elements.filter((e) => e !== 'All') as el (el)}<option value={el}>{el}</option>{/each}</select>
					<select bind:value={newSumSeries} class="select select-bordered select-sm w-full bg-base-100">{#each seriesList.filter((s) => s !== 'All') as s (s)}<option value={s}>{s}</option>{/each}</select>
				</div>
				<button on:click={saveRegistrySummon} disabled={addingRegistry} class="btn btn-primary btn-sm w-full">
					{addingRegistry ? 'Saving...' : 'Add to Registry'}
				</button>
			</div>
		{/if}

		{#each summons as sum (sum.id)}
			<article class="card bg-base-100 border border-base-200 p-3 shadow-sm">
				<button type="button" class="min-h-11 w-full text-left" on:click={() => toggleRow(sum.id)} aria-expanded={expandedIds.includes(sum.id)} aria-label={`${expandedIds.includes(sum.id) ? 'Collapse' : 'Expand'} ${sum.name} copy details`}>
					<div class="flex items-start justify-between gap-3">
						<div class="min-w-0 flex-1 space-y-2">
							<div class="flex items-center gap-2">
								<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 transition-transform shrink-0 {expandedIds.includes(sum.id) ? 'rotate-90' : ''}" aria-hidden="true">
									<path fill-rule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clip-rule="evenodd" />
								</svg>
								<h2 class="truncate text-base font-semibold text-base-content">{sum.name}</h2>
								{#if sum.copies.some(c => c.isFavorite)}
									<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 text-warning inline shrink-0" aria-hidden="true">
										<path d="M10.868 2.784c-.304-.793-1.432-.793-1.736 0l-1.748 4.57-4.887.433c-.85.075-1.19 1.123-.548 1.684l3.729 3.253-1.086 4.86c-.189.845.72 1.505 1.455 1.06L10 16.273l4.364 2.371c.735.445 1.644-.215 1.455-1.06l-1.086-4.86 3.73-3.253c.642-.56.302-1.609-.549-1.684l-4.887-.433-1.748-4.57z" />
									</svg>
								{/if}
							</div>
							<div class="flex flex-wrap gap-2 text-xs text-base-content/70">
								<ElementBadge element={sum.element} />
								<span class="badge badge-ghost badge-sm">{sum.series}</span>
								<span class="badge badge-sm font-medium {totalCopies(sum.copies) > 0 ? 'badge-success badge-outline' : 'badge-ghost'}">{getSummonSummary(sum.copies)}</span>
							</div>
						</div>
						<span class="badge badge-outline badge-sm text-base-content/60">{totalCopies(sum.copies)} owned</span>
					</div>
				</button>

				{#if expandedIds.includes(sum.id)}
					<div class="mt-4 space-y-3 border-t border-base-200 pt-4">
						<div class="flex flex-wrap items-center justify-between gap-3">
							<p class="text-sm font-bold text-base-content">{totalCopies(sum.copies)} total owned {totalCopies(sum.copies) === 1 ? 'copy' : 'copies'}</p>
							<div class="flex flex-wrap gap-1">
								{#each starLevels as stars (stars)}
									<button
										on:click|stopPropagation={() => incrementCopy(sum.id, stars)}
										class="btn btn-ghost btn-sm min-h-10 border border-base-300 bg-base-100 hover:bg-primary/10 hover:border-primary/20"
									>+{stars}★</button>
								{/each}
							</div>
						</div>
						<div class="space-y-3">
							{#each sortedCopies(sum.copies) as copy (copy.stars)}
								<div class="card bg-base-200/50 border border-base-300 p-3">
									<div class="flex flex-wrap items-start justify-between gap-3">
										<div class="flex items-center gap-2">
											<StarsBadge stars={copy.stars} class="badge-sm" />
											<button
												aria-label={copy.isFavorite ? "Unfavorite copy" : "Favorite copy"}
												on:click|stopPropagation={() => updateCopy(sum.id, { stars: copy.stars, isFavorite: !copy.isFavorite })}
												class="btn btn-ghost btn-xs p-0 min-h-0 h-auto hover:bg-transparent"
											>
												<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill={copy.isFavorite ? "currentColor" : "none"} stroke="currentColor" class="w-4 h-4 {copy.isFavorite ? 'text-warning' : 'text-base-content/30 hover:text-warning'}" aria-hidden="true">
													<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.868 2.784c-.304-.793-1.432-.793-1.736 0l-1.748 4.57-4.887.433c-.85.075-1.19 1.123-.548 1.684l3.729 3.253-1.086 4.86c-.189.845.72 1.505 1.455 1.06L10 16.273l4.364 2.371c.735.445 1.644-.215 1.455-1.06l-1.086-4.86 3.73-3.253c.642-.56.302-1.609-.549-1.684l-4.887-.433-1.748-4.57z" />
												</svg>
											</button>
										</div>
										<button
											on:click|stopPropagation={() => deleteCopy(sum.id, copy.stars)}
											class="btn btn-ghost btn-sm min-h-10 text-error hover:bg-error/10"
										>Delete</button>
									</div>
									<div class="mt-3 grid gap-3">
										<div class="flex items-center gap-2">
											<button
												aria-label="Decrease {copy.stars} star summon copies"
												on:click|stopPropagation={() => updateCopy(sum.id, { stars: copy.stars, quantity: copy.quantity - 1 })}
												class="btn btn-square btn-ghost btn-sm min-h-10 border border-base-300 bg-base-100 hover:bg-base-200"
											>-</button>
											<input
												aria-label="{copy.stars} star summon copy quantity"
												type="number"
												min="0"
												max="99"
												value={copy.quantity}
												on:change|stopPropagation={(e) => handleQuantityInput(sum.id, copy.stars, e)}
												class="input input-bordered input-sm min-h-10 min-w-0 flex-1 text-center font-semibold"
											/>
											<button
												aria-label="Increase {copy.stars} star summon copies"
												on:click|stopPropagation={() => updateCopy(sum.id, { stars: copy.stars, quantity: copy.quantity + 1 })}
												class="btn btn-square btn-ghost btn-sm min-h-10 border border-base-300 bg-base-100 hover:bg-base-200"
											>+</button>
										</div>
										<div class="grid grid-cols-2 gap-2">
											<div class="flex flex-col gap-1">
												<label for="mob-plus-marks-{sum.id}-{copy.stars}" class="text-[10px] font-bold uppercase tracking-wider text-base-content/50">Plus Marks</label>
												<input
													id="mob-plus-marks-{sum.id}-{copy.stars}"
													type="number"
													min="0"
													max="99"
													value={copy.plusMarks}
													on:change|stopPropagation={(e) => updateCopy(sum.id, { stars: copy.stars, plusMarks: Number(e.currentTarget.value) })}
													class="input input-bordered input-sm w-full bg-base-100"
												/>
											</div>
											<div class="flex flex-col gap-1">
												<div class="text-[10px] font-bold uppercase tracking-wider text-base-content/50">Sub-Aura Rel.</div>
												<label class="flex items-center gap-2 cursor-pointer h-10 border border-base-200 rounded px-2 hover:bg-base-200/50 bg-base-100">
													<input
														type="checkbox"
														checked={copy.subAuraRelevance}
														on:change|stopPropagation={(e) => updateCopy(sum.id, { stars: copy.stars, subAuraRelevance: e.currentTarget.checked })}
														class="checkbox checkbox-primary checkbox-xs"
													/>
													<span class="text-xs">Yes</span>
												</label>
											</div>
										</div>
										<input
											type="text"
											value={copy.notes}
											on:blur|stopPropagation={(e) => updateCopy(sum.id, { stars: copy.stars, notes: e.currentTarget.value })}
											placeholder="Notes..."
											class="input input-bordered input-sm w-full bg-base-100/50 focus:bg-base-100"
										/>
									</div>
								</div>
							{/each}
							{#if sum.copies.length === 0}
								<div class="rounded border border-dashed border-base-300 bg-base-100/50 px-4 py-5 text-center text-sm text-base-content/60">No copies recorded. Add a dropped 0★ copy below.</div>
							{/if}
						</div>
						<button
							on:click|stopPropagation={() => addEmptyCopy(sum.id)}
							class="btn btn-ghost btn-sm text-primary hover:bg-primary/10 font-bold"
						>+ Add dropped 0★ copy</button>
					</div>
				{/if}
			</article>
		{/each}

	</div>
	<div bind:this={mobileSentinel} class="rounded-lg border border-dashed border-base-300 bg-base-100 px-4 py-6 text-center text-sm text-base-content/60">
		{#if loading}
			<div class="flex items-center justify-center gap-2">
				<span class="loading loading-spinner loading-sm text-primary"></span>
				<span>Loading catalog...</span>
			</div>
		{:else if summons.length >= total && total > 0}
			<span>End of registry.</span>
		{:else if summons.length === 0 && !loading}
			<EmptyState
				title="No summons match these filters"
				description="Clear filters or add a custom summon."
				class="border-none bg-transparent shadow-none"
			>
				<div slot="action" class="flex gap-2 max-w-xs mx-auto">
					<button class="btn btn-outline btn-sm min-h-10 w-full" on:click={clearSummonFilters}>Clear filters</button>
					<button class="btn btn-primary btn-sm min-h-10 w-full" on:click={openAddRegistryModal}>Add summon</button>
				</div>
			</EmptyState>
		{/if}
	</div>
	{/if}
</div>
