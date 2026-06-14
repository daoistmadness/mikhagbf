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
	import { calculateFarmingPlan, type FarmingPlan } from '$lib/farming-planner';

	export let data: PageData;

	type WeaponCopy = {
		id: number;
		weaponId: number;
		stars: number;
		quantity: number;
		awakeningType: string;
		awakeningLevel: number;
		transcendenceLevel?: number;
		notes: string;
		plusMarks: number;
		axSkills: string;
		skillLevel: number;
		isFavorite: boolean;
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

	let weapons: Weapon[] = (data.weapons ?? []) as Weapon[];
	let recurringTasks: any[] = data.recurringTasks ?? [];
	let loading = false;
	let error: string | null = data.error ?? null;
	let actionError: string | null = null;
	let ownedCopyCount = 0;

	// Pagination & Infinite Scroll
	let offset = weapons.length;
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
	let activePlanKey: string | null = null;
	let planTargets: Record<string, { stars: number; transcendence: number }> = {};

	// Filters
	let filterElement = 'All';
	let filterType = 'All';
	let filterSeries = 'All';
	let searchQuery = '';
	let showOwnedOnly = false;
	let firstFilterRun = true;

	// Add Registry Weapon state
	let showAddRegistry = false;
	let showAddRegistryModal = false;
	let newWepName = '';
	let newWepElement = 'Fire';
	let newWepType = 'Sword';
	let newWepSeries = 'Omega';
	let addingRegistry = false;
	let mutationState: 'idle' | 'saving' | 'success' | 'error' = 'idle';
	let mutationMessage = '';
	let mutationTimer: ReturnType<typeof setTimeout> | null = null;
	let addRegistryButton: HTMLButtonElement;
	let addRegistryNameInput: HTMLInputElement;

	// Options
	const elements = ['All', 'Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'];
	const types = ['All', 'Sword', 'Dagger', 'Spear', 'Axe', 'Staff', 'Gun', 'Melee', 'Bow', 'Harp', 'Katana'];
	const seriesList = ['All', 'Omega', 'Primal', 'Dark Opus', 'Ultima', 'Bahamut', 'Revans', 'Exo', 'CCW', 'Other'];
	const awakeningTypes = ['None', 'Attack', 'Defense', 'Special'];
	const starLevels = [0, 1, 2, 3, 4, 5];
	const transcendenceLevels = [0, 1, 2, 3, 4, 5];

	$: ownedCopyCount = weapons.reduce((sum, weapon) => sum + totalCopies(weapon.copies), 0);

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

	function clearWeaponFilters() {
		filterElement = 'All';
		filterType = 'All';
		filterSeries = 'All';
		searchQuery = '';
		showOwnedOnly = false;
	}

	function loadMoreIfNeeded() {
		if (!mounted || loading || (weapons.length >= total && total > 0)) return;

		const documentHeight = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
		const nearBottom = viewportHeight + scrollY >= documentHeight - 200;
		if (nearBottom) {
			void loadWeapons();
		}
	}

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
			offset = weapons.length;
		} catch (err: any) {
			error = err.message || 'Failed to load weapons';
		} finally {
			loading = false;
		}
	}

	$: {
		filterElement; filterType; filterSeries; searchQuery; showOwnedOnly;

		if (firstFilterRun) {
			firstFilterRun = false;
		} else {
			loadWeapons(true);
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
			if (entries[0].isIntersecting && !loading && (weapons.length < total || total === 0)) {
				void loadWeapons();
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

	function getOwnershipSummary(copies: WeaponCopy[]) {
		const total = totalCopies(copies);
		if (total === 0) return 'Not owned';
		return sortedCopies(copies)
			.map((copy) => {
				let text = `${copy.quantity} ${copy.stars}★`;
				const extras: string[] = [];
				if (copy.skillLevel > 1) extras.push(`SL${copy.skillLevel}`);
				if (copy.plusMarks > 0) extras.push(`+${copy.plusMarks}`);
				if (copy.axSkills) extras.push(copy.axSkills);
				if (copy.isFavorite) extras.push(`★`);
				if (extras.length > 0) {
					text += ` (${extras.join(', ')})`;
				}
				return text;
			})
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

	function planKey(weapon: Weapon, copy: WeaponCopy) {
		return `${weapon.id}:${copy.stars}`;
	}

	function defaultTarget(weapon: Weapon, copy: WeaponCopy) {
		if (weapon.series === 'Dark Opus') {
			return copy.stars < 5
				? { stars: 5, transcendence: copy.transcendenceLevel ?? 0 }
				: { stars: 5, transcendence: Math.max(copy.transcendenceLevel ?? 0, 5) };
		}
		if (weapon.series === 'Revans' || weapon.series === 'Omega') {
			return { stars: Math.max(copy.stars, 4), transcendence: copy.transcendenceLevel ?? 0 };
		}
		return { stars: copy.stars, transcendence: copy.transcendenceLevel ?? 0 };
	}

	function getPlanTarget(weapon: Weapon, copy: WeaponCopy) {
		const key = planKey(weapon, copy);
		if (!planTargets[key]) planTargets[key] = defaultTarget(weapon, copy);
		return planTargets[key];
	}

	function updatePlanTarget(weapon: Weapon, copy: WeaponCopy, changes: Partial<{ stars: number; transcendence: number }>) {
		const key = planKey(weapon, copy);
		planTargets = {
			...planTargets,
			[key]: { ...getPlanTarget(weapon, copy), ...changes }
		};
	}

	function getFarmingPlan(weapon: Weapon, copy: WeaponCopy): FarmingPlan {
		const target = getPlanTarget(weapon, copy);
		return calculateFarmingPlan(
			{ ...copy, weapon },
			target.stars,
			target.transcendence,
			recurringTasks
		);
	}

	function taskStatusLabel(status: string) {
		if (status === 'enabled_completed') return 'task complete';
		if (status === 'enabled_incomplete') return 'task active';
		if (status === 'enabled_skipped') return 'task skipped';
		if (status === 'disabled') return 'task disabled';
		if (status === 'absent') return 'task missing';
		return 'no linked task';
	}

	// Registry Actions
	async function saveRegistryWeapon() {
		if (!newWepName.trim()) return;
		addingRegistry = true;
		setMutationState('saving', 'Creating custom weapon.');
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
				showAddRegistryModal = false;
				newWepName = '';
				await tick();
				addRegistryButton?.focus();
				setMutationState('success', 'Custom weapon created.');
			}
		} catch (err: any) {
			actionError = err.message;
			setMutationState('error', actionError ?? 'Failed to add weapon');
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
						notes: copyData.notes ?? '',
						plusMarks: copyData.plusMarks ?? 0,
						axSkills: copyData.axSkills ?? '',
						skillLevel: copyData.skillLevel ?? 1,
						isFavorite: copyData.isFavorite ?? false
					});
				}
			}
			weapons = [...weapons];
			setMutationState('saving', `Saving ${weapon.name}.`);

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
			setMutationState('success', `${weapon.name} saved.`);
		} catch (err: any) {
			weapon.copies = originalCopies;
			weapons = [...weapons];
			actionError = `Failed to update copy: ${err.message}`;
			setMutationState('error', `Failed to save ${weapon.name}.`);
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
			notes: existing?.notes ?? '',
			plusMarks: existing?.plusMarks ?? 0,
			axSkills: existing?.axSkills ?? '',
			skillLevel: existing?.skillLevel ?? 1,
			isFavorite: existing?.isFavorite ?? false
		});
	}

	function handleQuantityInput(wepId: number, stars: number, event: Event) {
		const value = Number((event.currentTarget as HTMLInputElement).value);
		if (Number.isInteger(value)) updateCopy(wepId, { stars, quantity: value });
	}
</script>

<svelte:head>
	<title>Weapons | Mikhagbf</title>
	<meta
		name="description"
		content="Track your weapon copies, uncap stages, and augmentation slots."
	/>
</svelte:head>

<svelte:window bind:scrollY bind:innerHeight={viewportHeight} />

<div class="space-y-6 text-base-content">

	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Roster', href: '/roster/characters' }, { label: 'Weapons' }]} />
	<PageHeader
		title="Weapons"
		description="Track copies, awakenings, and owned registry rows."
	>
		<span slot="metadata" class="text-sm text-base-content/60">Total: {total}</span>
		<button slot="actions" bind:this={addRegistryButton} on:click={openAddRegistryModal} class="btn btn-primary btn-sm h-10">
			Add to Registry
		</button>
	</PageHeader>

	<ElementSwitcher active={filterElement === 'All' || filterElement === 'Any' ? 'Fire' : filterElement as 'Fire' | 'Water' | 'Earth' | 'Wind' | 'Light' | 'Dark'} onChange={(element) => { filterElement = element; }} />
	<MutationStatus state={mutationState} message={mutationMessage} />

	{#if total === 0 && !loading && !searchQuery && filterElement === 'All' && filterType === 'All' && filterSeries === 'All'}
		<EmptyState
			title="No weapon copies tracked yet"
			description="Add weapon copies, uncaps, awakenings, and notes so grids and exports reflect your real account."
		>
			<div slot="action" class="flex flex-wrap justify-center gap-3 mt-2">
				<a href="/sync-tool" class="btn btn-primary btn-sm min-h-10 font-bold">Open Sync Tool</a>
				<button class="btn btn-outline btn-sm min-h-10 font-bold" on:click={openAddRegistryModal}>Add Custom Weapon</button>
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
				<label for="type" class="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-base-content/50 sm:text-xs">Type</label>
				<select id="type" bind:value={filterType} class="select select-bordered select-sm h-10 w-full sm:h-8">
					{#each types as t (t)}<option value={t}>{t}</option>{/each}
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
			<button class="font-bold hover:underline" on:click={() => actionError = null} aria-label="Dismiss weapon error">Dismiss</button>
		</div>
	{/if}

	{#if error}
		<div class="alert alert-error items-start text-sm shadow-sm" role="alert">
			<div>
				<p class="font-bold">Weapons could not load.</p>
				<p>{error}</p>
			</div>
			<button class="btn btn-outline btn-sm" on:click={() => loadWeapons(true)}>Retry</button>
		</div>
	{/if}

	{#if total > 0 && ownedCopyCount === 0 && !loading && !searchQuery && filterElement === 'All' && filterType === 'All' && filterSeries === 'All'}
		<div class="alert alert-info items-start gap-3 shadow-sm" role="note">
			<div class="space-y-1">
				<p class="font-semibold text-base-content">No weapon copies tracked yet</p>
				<p class="text-sm text-base-content/70">
					Add weapon copies, uncaps, awakenings, and notes so grids and exports reflect your real account.
				</p>
			</div>
			<div class="flex flex-wrap gap-2">
				<a href="/sync-tool" class="btn btn-primary btn-sm min-h-10">Open Sync Tool</a>
				<button class="btn btn-outline btn-sm min-h-10 font-bold" on:click={openAddRegistryModal}>Add weapon</button>
			</div>
		</div>
	{/if}

	{#if showAddRegistryModal}
		<div class="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="add-weapon-title" aria-describedby="add-weapon-help" tabindex="-1" on:keydown={(event) => { if (event.key === 'Escape') void closeAddRegistryModal(); }}>
			<div class="modal-box max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] overflow-y-auto p-4 sm:p-6">
				<h2 id="add-weapon-title" class="text-lg font-bold">Add custom weapon</h2>
				<p id="add-weapon-help" class="mt-1 text-sm text-base-content/70">Create a registry row without touching copy management behavior.</p>
				<div class="mt-5 space-y-3">
					<label for="new-weapon-name" class="sr-only">Weapon name</label>
					<input id="new-weapon-name" bind:this={addRegistryNameInput} type="text" bind:value={newWepName} placeholder="Weapon name" class="input input-bordered input-sm min-h-10 w-full" />
					<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
						<label for="new-weapon-element" class="sr-only">Weapon element</label>
						<select id="new-weapon-element" bind:value={newWepElement} class="select select-bordered select-sm min-h-10 w-full bg-base-100">{#each elements.filter((e) => e !== 'All') as el (el)}<option value={el}>{el}</option>{/each}</select>
						<label for="new-weapon-type" class="sr-only">Weapon type</label>
						<select id="new-weapon-type" bind:value={newWepType} class="select select-bordered select-sm min-h-10 w-full bg-base-100">{#each types.filter((t) => t !== 'All') as t (t)}<option value={t}>{t}</option>{/each}</select>
						<label for="new-weapon-series" class="sr-only">Weapon series</label>
						<select id="new-weapon-series" bind:value={newWepSeries} class="select select-bordered select-sm min-h-10 w-full bg-base-100">{#each seriesList.filter((s) => s !== 'All') as s (s)}<option value={s}>{s}</option>{/each}</select>
					</div>
				</div>
				<div class="modal-action grid grid-cols-2 gap-2 sm:flex">
					<button class="btn btn-ghost min-h-11" on:click={closeAddRegistryModal}>Cancel</button>
					<button on:click={saveRegistryWeapon} disabled={addingRegistry} class="btn btn-primary min-h-11">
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
					<tr class="cursor-pointer transition-colors hover:bg-base-200" on:click={() => toggleRow(wep.id)} on:keydown={(event) => handleRowKeydown(event, wep.id)} tabindex="0" aria-expanded={expandedIds.includes(wep.id)} aria-label={`${expandedIds.includes(wep.id) ? 'Collapse' : 'Expand'} ${wep.name} copy details`}>
						<td class="px-4 py-3 font-medium text-base-content">
							<div class="flex items-center gap-2">
								<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 transition-transform shrink-0 {expandedIds.includes(wep.id) ? 'rotate-90' : ''}" aria-hidden="true">
									<path fill-rule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clip-rule="evenodd" />
								</svg>
								{wep.name}
								{#if wep.copies.some(c => c.isFavorite)}
									<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 text-warning inline shrink-0" aria-hidden="true">
										<path d="M10.868 2.784c-.304-.793-1.432-.793-1.736 0l-1.748 4.57-4.887.433c-.85.075-1.19 1.123-.548 1.684l3.729 3.253-1.086 4.86c-.189.845.72 1.505 1.455 1.06L10 16.273l4.364 2.371c.735.445 1.644-.215 1.455-1.06l-1.086-4.86 3.73-3.253c.642-.56.302-1.609-.549-1.684l-4.887-.433-1.748-4.57z" />
									</svg>
								{/if}
							</div>
						</td>
						<td class="px-4 py-3 text-base-content/80">
							<ElementBadge element={wep.element} />
						</td>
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
												<th class="w-40 px-4 py-2">SL / Plus Marks</th>
												<th class="w-44 px-4 py-2">AX Skills</th>
												<th class="w-56 px-4 py-2">Awakening</th>
												<th class="px-4 py-2">Notes</th>
												<th class="w-36 px-4 py-2">Actions</th>
											</tr>
										</thead>
										<tbody class="divide-y divide-base-200">
											{#each sortedCopies(wep.copies) as copy (copy.stars)}
												<tr>
													<td class="px-4 py-3">
														<div class="flex items-center gap-2">
															<StarsBadge stars={copy.stars} class="badge-sm min-w-12" />
															<button
																aria-label={copy.isFavorite ? "Unfavorite copy" : "Favorite copy"}
																on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, isFavorite: !copy.isFavorite })}
																class="btn btn-ghost btn-xs p-0 min-h-0 h-auto hover:bg-transparent"
															>
																<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill={copy.isFavorite ? "currentColor" : "none"} stroke="currentColor" class="w-4 h-4 {copy.isFavorite ? 'text-warning' : 'text-base-content/30 hover:text-warning'}" aria-hidden="true">
																	<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.868 2.784c-.304-.793-1.432-.793-1.736 0l-1.748 4.57-4.887.433c-.85.075-1.19 1.123-.548 1.684l3.729 3.253-1.086 4.86c-.189.845.72 1.505 1.455 1.06L10 16.273l4.364 2.371c.735.445 1.644-.215 1.455-1.06l-1.086-4.86 3.73-3.253c.642-.56.302-1.609-.549-1.684l-4.887-.433-1.748-4.57z" />
																</svg>
															</button>
														</div>
													</td>
													<td class="px-4 py-3">
														<div class="flex items-center gap-2">
															<button aria-label="Decrease {copy.stars} star weapon copies" on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity - 1 })} class="btn btn-square btn-ghost btn-xs border border-base-300 bg-base-100 hover:bg-base-200">-</button>
															<input aria-label="{copy.stars} star weapon copy quantity" type="number" min="0" max="99" value={copy.quantity} on:change|stopPropagation={(e) => handleQuantityInput(wep.id, copy.stars, e)} class="input input-bordered input-xs w-16 text-center font-semibold" />
															<button aria-label="Increase {copy.stars} star weapon copies" on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity + 1 })} class="btn btn-square btn-ghost btn-xs border border-base-300 bg-base-100 hover:bg-base-200">+</button>
														</div>
													</td>
													<td class="px-4 py-3">
														<div class="flex items-center gap-1">
															<label for="desk-sl-{wep.id}-{copy.stars}" class="sr-only">Skill Level</label>
															<input
																id="desk-sl-{wep.id}-{copy.stars}"
																aria-label="Skill Level"
																type="number"
																min="1"
																max="20"
																value={copy.skillLevel}
																on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, skillLevel: Number(e.currentTarget.value) })}
																class="input input-bordered input-xs w-12 text-center"
															/>
															<span class="text-base-content/40">/</span>
															<label for="desk-pm-{wep.id}-{copy.stars}" class="sr-only">Plus Marks</label>
															<input
																id="desk-pm-{wep.id}-{copy.stars}"
																aria-label="Plus Marks"
																type="number"
																min="0"
																max="99"
																value={copy.plusMarks}
																on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, plusMarks: Number(e.currentTarget.value) })}
																class="input input-bordered input-xs w-12 text-center"
															/>
														</div>
													</td>
													<td class="px-4 py-3">
														<input
															aria-label="AX Skills"
															type="text"
															value={copy.axSkills}
															on:blur|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, axSkills: e.currentTarget.value })}
															placeholder="e.g. Stamina 3"
															class="input input-bordered input-xs w-full bg-base-100/50 focus:bg-base-100"
														/>
													</td>
													<td class="px-4 py-3"><div class="flex items-center gap-1"><select value={copy.awakeningType} on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningType: e.currentTarget.value })} class="select select-bordered select-xs w-28 bg-base-100">{#each awakeningTypes as type (type)}<option value={type}>{type}</option>{/each}</select><input type="number" min="0" max="9" value={copy.awakeningLevel} disabled={copy.awakeningType === 'None'} on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, awakeningLevel: Number(e.currentTarget.value) })} class="input input-bordered input-xs w-12 text-center" /></div></td>
													<td class="px-4 py-3"><input type="text" value={copy.notes} on:blur|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, notes: e.currentTarget.value })} placeholder="Notes..." class="input input-bordered input-xs w-full bg-base-100/50 focus:bg-base-100" /></td>
													<td class="px-4 py-3 text-right">
														<div class="flex justify-end gap-1">
															<button on:click|stopPropagation={() => activePlanKey = activePlanKey === planKey(wep, copy) ? null : planKey(wep, copy)} class="btn btn-ghost btn-xs text-primary hover:bg-primary/10">Plan</button>
															<button on:click|stopPropagation={() => deleteCopy(wep.id, copy.stars)} class="btn btn-ghost btn-xs text-error hover:bg-error/10">Delete</button>
														</div>
													</td>
												</tr>
												{#if activePlanKey === planKey(wep, copy)}
													{@const plan = getFarmingPlan(wep, copy)}
													{@const target = getPlanTarget(wep, copy)}
													<tr class="bg-base-200/40">
														<td colspan="5" class="px-4 py-3">
															<div class="rounded-md border border-base-300 bg-base-100 p-3">
																<div class="flex flex-wrap items-end justify-between gap-3">
																	<div>
																		<p class="text-sm font-bold text-base-content">Upgrade plan</p>
																		<p class="text-xs text-base-content/60">Current {copy.stars}★ / Transcendence {copy.transcendenceLevel ?? 0}</p>
																	</div>
																	<div class="flex flex-wrap gap-2">
																		<label class="form-control w-28">
																			<span class="label-text text-xs">Target stars</span>
																			<select value={target.stars} on:change|stopPropagation={(e) => updatePlanTarget(wep, copy, { stars: Number(e.currentTarget.value) })} class="select select-bordered select-xs bg-base-100">
																				{#each starLevels.filter((stars) => stars >= copy.stars) as stars (stars)}
																					<option value={stars}>{stars}★</option>
																				{/each}
																			</select>
																		</label>
																		<label class="form-control w-36">
																			<span class="label-text text-xs">Transcendence</span>
																			<select value={target.transcendence} on:change|stopPropagation={(e) => updatePlanTarget(wep, copy, { transcendence: Number(e.currentTarget.value) })} class="select select-bordered select-xs bg-base-100">
																				{#each transcendenceLevels.filter((level) => level >= (copy.transcendenceLevel ?? 0)) as level (level)}
																					<option value={level}>Stage {level}</option>
																				{/each}
																			</select>
																		</label>
																	</div>
																</div>
																{#if plan.materialsNeeded.length > 0}
																	<ul class="mt-3 grid gap-2 text-xs sm:grid-cols-2">
																		{#each plan.materialsNeeded as material (material.item)}
																			<li class="rounded border border-base-200 bg-base-200/40 p-2">
																				<div class="flex items-start justify-between gap-2">
																					<span class="font-semibold text-base-content">{material.totalRequired.toLocaleString()}x {material.item}</span>
																					<span class="badge badge-xs {material.taskStatus === 'enabled_incomplete' || material.taskStatus === 'enabled_completed' ? 'badge-success' : material.taskStatus === 'disabled' || material.taskStatus === 'absent' ? 'badge-warning' : 'badge-ghost'}">{taskStatusLabel(material.taskStatus)}</span>
																				</div>
																				<p class="mt-1 text-base-content/60">{material.source}</p>
																			</li>
																		{/each}
																	</ul>
																{:else}
																	<p class="mt-3 rounded border border-base-200 bg-base-200/40 p-2 text-xs text-base-content/60">No verified material delta is available for this target.</p>
																{/if}
																{#if plan.unsupportedSteps.length > 0}
																	<div class="mt-3 alert alert-warning py-2 text-xs">
																		<div>
																			<p class="font-bold">Unsupported verified recipe step</p>
																			{#each plan.unsupportedSteps as step (step)}
																				<p>{step}</p>
																			{/each}
																		</div>
																	</div>
																{/if}
															</div>
														</td>
													</tr>
												{/if}
											{/each}
											{#if wep.copies.length === 0}
												<tr class="bg-base-200/30"><td colspan="5" class="px-4 py-4 text-center text-base-content/60">No copies recorded. Add a dropped 0★ copy below.</td></tr>
											{/if}
											<tr class="bg-base-200/30"><td colspan="5" class="px-4 py-2"><button on:click|stopPropagation={() => addEmptyCopy(wep.id)} class="btn btn-ghost btn-xs text-primary hover:bg-primary/10 font-bold">+ Add dropped 0★ copy</button></td></tr>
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
		{:else if weapons.length >= total && total > 0}
			<span>End of registry.</span>
		{:else if weapons.length === 0 && !loading}
			<EmptyState
				title="No weapons match these filters"
				description="Clear filters or add a custom weapon."
				class="border-none bg-transparent shadow-none"
			>
				<div slot="action" class="flex gap-2 max-w-xs mx-auto">
					<button class="btn btn-outline btn-sm min-h-10 w-full" on:click={clearWeaponFilters}>Clear filters</button>
					<button class="btn btn-primary btn-sm min-h-10 w-full" on:click={openAddRegistryModal}>Add weapon</button>
				</div>
			</EmptyState>
		{/if}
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
			<article class="card bg-base-100 border border-base-200 p-3 shadow-sm">
				<button type="button" class="min-h-11 w-full text-left" on:click={() => toggleRow(wep.id)} aria-expanded={expandedIds.includes(wep.id)} aria-label={`${expandedIds.includes(wep.id) ? 'Collapse' : 'Expand'} ${wep.name} copy details`}>
					<div class="flex items-start justify-between gap-3">
						<div class="min-w-0 flex-1 space-y-2">
							<div class="flex items-center gap-2">
								<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 transition-transform shrink-0 {expandedIds.includes(wep.id) ? 'rotate-90' : ''}" aria-hidden="true">
									<path fill-rule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clip-rule="evenodd" />
								</svg>
								<h2 class="truncate text-base font-semibold text-base-content">{wep.name}</h2>
								{#if wep.copies.some(c => c.isFavorite)}
									<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 text-warning inline shrink-0" aria-hidden="true">
										<path d="M10.868 2.784c-.304-.793-1.432-.793-1.736 0l-1.748 4.57-4.887.433c-.85.075-1.19 1.123-.548 1.684l3.729 3.253-1.086 4.86c-.189.845.72 1.505 1.455 1.06L10 16.273l4.364 2.371c.735.445 1.644-.215 1.455-1.06l-1.086-4.86 3.73-3.253c.642-.56.302-1.609-.549-1.684l-4.887-.433-1.748-4.57z" />
									</svg>
								{/if}
							</div>
							<div class="flex flex-wrap gap-2 text-xs text-base-content/70">
								<ElementBadge element={wep.element} class="badge-sm" />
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
										class="btn btn-ghost btn-sm min-h-10 border border-base-300 bg-base-100 hover:bg-primary/10 hover:border-primary/20"
									>+{stars}★</button>
								{/each}
							</div>
						</div>
						<div class="space-y-3">
							{#each sortedCopies(wep.copies) as copy (copy.stars)}
								<div class="card bg-base-200/50 border border-base-300 p-3">
									<div class="flex flex-wrap items-start justify-between gap-3">
										<div class="flex items-center gap-2">
											<StarsBadge stars={copy.stars} class="badge-sm" />
											<button
												aria-label={copy.isFavorite ? "Unfavorite copy" : "Favorite copy"}
												on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, isFavorite: !copy.isFavorite })}
												class="btn btn-ghost btn-xs p-0 min-h-0 h-auto hover:bg-transparent"
											>
												<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill={copy.isFavorite ? "currentColor" : "none"} stroke="currentColor" class="w-4 h-4 {copy.isFavorite ? 'text-warning' : 'text-base-content/30 hover:text-warning'}" aria-hidden="true">
													<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.868 2.784c-.304-.793-1.432-.793-1.736 0l-1.748 4.57-4.887.433c-.85.075-1.19 1.123-.548 1.684l3.729 3.253-1.086 4.86c-.189.845.72 1.505 1.455 1.06L10 16.273l4.364 2.371c.735.445 1.644-.215 1.455-1.06l-1.086-4.86 3.73-3.253c.642-.56.302-1.609-.549-1.684l-4.887-.433-1.748-4.57z" />
												</svg>
											</button>
										</div>
										<div class="flex gap-1">
											<button
												on:click|stopPropagation={() => activePlanKey = activePlanKey === planKey(wep, copy) ? null : planKey(wep, copy)}
												class="btn btn-ghost btn-sm min-h-10 text-primary hover:bg-primary/10"
											>Plan</button>
											<button
												on:click|stopPropagation={() => deleteCopy(wep.id, copy.stars)}
												class="btn btn-ghost btn-sm min-h-10 text-error hover:bg-error/10"
											>Delete</button>
										</div>
									</div>
									<div class="mt-3 grid gap-3">
										<div class="flex items-center gap-2">
											<button
												aria-label="Decrease {copy.stars} star weapon copies"
												on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity - 1 })}
												class="btn btn-square btn-ghost btn-sm min-h-10 border border-base-300 bg-base-100 hover:bg-base-200"
											>-</button>
											<input
												aria-label="{copy.stars} star weapon copy quantity"
												type="number"
												min="0"
												max="99"
												value={copy.quantity}
												on:change|stopPropagation={(e) => handleQuantityInput(wep.id, copy.stars, e)}
												class="input input-bordered input-sm min-h-10 min-w-0 flex-1 text-center font-semibold"
											/>
											<button
												aria-label="Increase {copy.stars} star weapon copies"
												on:click|stopPropagation={() => updateCopy(wep.id, { stars: copy.stars, quantity: copy.quantity + 1 })}
												class="btn btn-square btn-ghost btn-sm min-h-10 border border-base-300 bg-base-100 hover:bg-base-200"
											>+</button>
										</div>
										<div class="grid grid-cols-2 gap-2">
											<div class="flex flex-col gap-1">
												<label for="mob-sl-{wep.id}-{copy.stars}" class="text-[10px] font-bold uppercase tracking-wider text-base-content/50">Skill Level</label>
												<input
													id="mob-sl-{wep.id}-{copy.stars}"
													type="number"
													min="1"
													max="20"
													value={copy.skillLevel}
													on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, skillLevel: Number(e.currentTarget.value) })}
													class="input input-bordered input-sm w-full bg-base-100"
												/>
											</div>
											<div class="flex flex-col gap-1">
												<label for="mob-pm-{wep.id}-{copy.stars}" class="text-[10px] font-bold uppercase tracking-wider text-base-content/50">Plus Marks</label>
												<input
													id="mob-pm-{wep.id}-{copy.stars}"
													type="number"
													min="0"
													max="99"
													value={copy.plusMarks}
													on:change|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, plusMarks: Number(e.currentTarget.value) })}
													class="input input-bordered input-sm w-full bg-base-100"
												/>
											</div>
										</div>
										<div class="flex flex-col gap-1">
											<label for="mob-ax-{wep.id}-{copy.stars}" class="text-[10px] font-bold uppercase tracking-wider text-base-content/50">AX Skills</label>
											<input
												id="mob-ax-{wep.id}-{copy.stars}"
												type="text"
												value={copy.axSkills}
												on:blur|stopPropagation={(e) => updateCopy(wep.id, { stars: copy.stars, axSkills: e.currentTarget.value })}
												placeholder="e.g. Stamina 3"
												class="input input-bordered input-sm w-full bg-base-100"
											/>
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
									{#if activePlanKey === planKey(wep, copy)}
										{@const plan = getFarmingPlan(wep, copy)}
										{@const target = getPlanTarget(wep, copy)}
										<div class="mt-3 rounded-md border border-base-300 bg-base-100 p-3">
											<div class="grid grid-cols-2 gap-2">
												<label class="form-control">
													<span class="label-text text-xs">Target stars</span>
													<select value={target.stars} on:change|stopPropagation={(e) => updatePlanTarget(wep, copy, { stars: Number(e.currentTarget.value) })} class="select select-bordered select-sm bg-base-100">
														{#each starLevels.filter((stars) => stars >= copy.stars) as stars (stars)}
															<option value={stars}>{stars}★</option>
														{/each}
													</select>
												</label>
												<label class="form-control">
													<span class="label-text text-xs">Transcendence</span>
													<select value={target.transcendence} on:change|stopPropagation={(e) => updatePlanTarget(wep, copy, { transcendence: Number(e.currentTarget.value) })} class="select select-bordered select-sm bg-base-100">
														{#each transcendenceLevels.filter((level) => level >= (copy.transcendenceLevel ?? 0)) as level (level)}
															<option value={level}>Stage {level}</option>
														{/each}
													</select>
												</label>
											</div>
											{#if plan.materialsNeeded.length > 0}
												<ul class="mt-3 space-y-2 text-xs">
													{#each plan.materialsNeeded as material (material.item)}
														<li class="rounded border border-base-200 bg-base-200/40 p-2">
															<div class="flex items-start justify-between gap-2">
																<span class="font-semibold text-base-content">{material.totalRequired.toLocaleString()}x {material.item}</span>
																<span class="badge badge-xs {material.taskStatus === 'enabled_incomplete' || material.taskStatus === 'enabled_completed' ? 'badge-success' : material.taskStatus === 'disabled' || material.taskStatus === 'absent' ? 'badge-warning' : 'badge-ghost'}">{taskStatusLabel(material.taskStatus)}</span>
															</div>
															<p class="mt-1 text-base-content/60">{material.source}</p>
														</li>
													{/each}
												</ul>
											{:else}
												<p class="mt-3 rounded border border-base-200 bg-base-200/40 p-2 text-xs text-base-content/60">No verified material delta is available for this target.</p>
											{/if}
											{#if plan.unsupportedSteps.length > 0}
												<div class="mt-3 alert alert-warning py-2 text-xs">
													<div>
														<p class="font-bold">Unsupported verified recipe step</p>
														{#each plan.unsupportedSteps as step (step)}
															<p>{step}</p>
														{/each}
													</div>
												</div>
											{/if}
										</div>
									{/if}
								</div>
							{/each}
							{#if wep.copies.length === 0}
								<div class="rounded border border-dashed border-base-300 bg-base-100/50 px-4 py-5 text-center text-sm text-base-content/60">No copies recorded. Add a dropped 0★ copy below.</div>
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

	</div>
	<div bind:this={mobileSentinel} class="rounded-lg border border-dashed border-base-300 bg-base-100 px-4 py-6 text-center text-sm text-base-content/60">
		{#if loading}
			<div class="flex items-center justify-center gap-2">
				<span class="loading loading-spinner loading-sm text-primary"></span>
				<span>Loading catalog...</span>
			</div>
		{:else if weapons.length >= total && total > 0}
			<span>End of registry.</span>
		{:else if weapons.length === 0 && !loading}
			<EmptyState
				title="No weapons match these filters"
				description="Clear filters or add a custom weapon."
				class="border-none bg-transparent shadow-none"
			>
				<div slot="action" class="flex gap-2 max-w-xs mx-auto">
					<button class="btn btn-outline btn-sm min-h-10 w-full" on:click={clearWeaponFilters}>Clear filters</button>
					<button class="btn btn-primary btn-sm min-h-10 w-full" on:click={openAddRegistryModal}>Add weapon</button>
				</div>
			</EmptyState>
		{/if}
	</div>
	{/if}
</div>
