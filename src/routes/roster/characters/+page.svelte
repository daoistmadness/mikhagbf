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

	export let data: PageData;

	type Character = {
		id: number;
		name: string;
		element: string;
		version: string;
		notes: string | null;
		isOwned: boolean;
		level: number;
		awakeningType: string;
		awakeningLevel: number;
		empNotes: string;
		ringEarringNotes: string;
		roleTags: string;
		isFavorite: boolean;
	};

	type PaginatedResponse = {
		data: Character[];
		total: number;
		limit: number;
		offset: number;
	};

	let characters: Character[] = (data.characters ?? []) as Character[];
	let loading = false;
	let error: string | null = data.error ?? null;
	let actionError: string | null = null;
	let ownedCharacterCount = 0;

	// Pagination state
	let offset = characters.length;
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

	// Filters
	let filterElement = 'All';
	let filterVersion = 'All';
	let searchQuery = '';
	let showOwnedOnly = false;
	let firstFilterRun = true;

	// Add Custom state
	let showAddRow = false;
	let showAddModal = false;
	let newCharName = '';
	let newCharElement = 'Fire';
	let newCharVersion = 'Standard';
	let adding = false;
	let addError: string | null = null;
	let addButton: HTMLButtonElement;
	let addNameInput: HTMLInputElement;
	let mutationState: 'idle' | 'saving' | 'success' | 'error' = 'idle';
	let mutationMessage = '';
	let mutationTimer: ReturnType<typeof setTimeout> | null = null;

	const elements = ['All', 'Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'];
	const addElements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'];
	const versions = ['All', 'Standard', 'Grand', 'Eternal', 'Evoker', 'Summer', 'Yukata', '4 Saints', '12 Generals', 'Fantasy', 'Collab'];
	const addVersions = ['Standard', 'Grand', 'Eternal', 'Evoker', 'Summer', 'Yukata', '4 Saints', '12 Generals', 'Fantasy', 'Collab'];

	$: ownedCharacterCount = characters.filter((character) => character.isOwned).length;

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

	async function openAddModal() {
		showAddModal = true;
		addError = null;
		await tick();
		addNameInput?.focus();
	}

	async function closeAddModal() {
		showAddModal = false;
		addError = null;
		await tick();
		addButton?.focus();
	}

	function clearCharacterFilters() {
		filterElement = 'All';
		filterVersion = 'All';
		searchQuery = '';
		showOwnedOnly = false;
	}

	function loadMoreIfNeeded() {
		if (!mounted || loading || (characters.length >= total && total > 0)) return;

		const documentHeight = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
		const nearBottom = viewportHeight + scrollY >= documentHeight - 200;
		if (nearBottom) {
			void loadCharacters();
		}
	}

	async function loadCharacters(reset = false) {
		if (loading) return;
		if (!reset && characters.length >= total && total > 0) return;

		loading = true;
		error = null;

		if (reset) {
			offset = 0;
			characters = [];
		}

		try {
			const params = new URLSearchParams({
				limit: limit.toString(),
				offset: offset.toString()
			});

			if (filterElement !== 'All') params.set('element', filterElement);
			if (filterVersion !== 'All') params.set('version', filterVersion);
			if (showOwnedOnly) params.set('owned', 'true');
			if (searchQuery.trim()) params.set('name', searchQuery.trim());

			const res = await apiFetch<PaginatedResponse>(`/api/characters?${params.toString()}`);

			if (reset) {
				characters = res.data;
			} else {
				characters = [...characters, ...res.data];
			}

			total = res.total;
			offset = characters.length;
		} catch (err: any) {
			error = err.message || 'Failed to load characters';
		} finally {
			loading = false;
		}
	}

	// Reset and reload when filters change
	$: {
		filterElement;
		filterVersion;
		searchQuery;
		showOwnedOnly;

		if (firstFilterRun) {
			firstFilterRun = false;
		} else {
			loadCharacters(true);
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
			if (entries[0].isIntersecting && !loading && (characters.length < total || total === 0)) {
				void loadCharacters();
			}
		}, { threshold: 0.1 });

		void tick().then(() => loadMoreIfNeeded());

		return () => observer?.disconnect();
	});

	async function toggleOwned(char: Character) {
		const originalState = char.isOwned;
		char.isOwned = !char.isOwned;
		characters = [...characters];
		actionError = null;
		setMutationState('saving', `Updating ${char.name}.`);

		try {
			await apiFetch(`/api/characters`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: char.id, is_owned: char.isOwned })
			});
			setMutationState('success', `${char.name} saved.`);
		} catch (err: any) {
			char.isOwned = originalState;
			characters = [...characters];
			actionError = `Failed to update ownership for ${char.name}: ${err.message || 'Unknown error'}`;
			setMutationState('error', `Failed to save ${char.name}.`);
		}
	}

	async function updateField(char: Character, field: 'name' | 'notes', event: Event) {
		const el = event.target as HTMLElement;
		const newValue = el.innerText;

		if (char[field] === newValue) return;

		if (field === 'name' && !newValue.trim()) {
			el.innerText = char.name;
			return;
		}

		const originalValue = char[field];
		// @ts-ignore
		char[field] = newValue;
		actionError = null;
		setMutationState('saving', `Saving ${char.name}.`);

		try {
			await apiFetch(`/api/characters`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: char.id, [field === 'notes' ? 'notes' : 'name']: newValue })
			});
			setMutationState('success', `${char.name} saved.`);
		} catch (err: any) {
			// @ts-ignore
			char[field] = originalValue;
			el.innerText = originalValue || '';
			actionError = `Failed to update ${field} for ${char.name}: ${err.message || 'Unknown error'}`;
			setMutationState('error', `Failed to save ${char.name}.`);
		}
	}

	async function saveCustomCharacter() {
		if (!newCharName.trim()) {
			addError = 'Name is required';
			return;
		}

		adding = true;
		addError = null;
		setMutationState('saving', 'Creating custom character.');

		try {
			const res = await apiFetch<{ data: Character }>('/api/characters', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: newCharName.trim(),
					element: newCharElement,
					version: newCharVersion,
					notes: '',
					is_owned: true
				})
			});

			if (res && res.data) {
				characters = [res.data, ...characters];
				total += 1;
			}

			newCharName = '';
			newCharElement = 'Fire';
			newCharVersion = 'Standard';
			showAddModal = false;
			await tick();
			addButton?.focus();
			setMutationState('success', 'Custom character created.');
		} catch (err: any) {
			addError = err.message || 'Failed to add character';
			setMutationState('error', addError ?? 'Failed to add character');
		} finally {
			adding = false;
		}
	}

	let showEditModal = false;
	let editChar: Character | null = null;
	let editLevel = 1;
	let editAwakeningType = 'Balanced';
	let editAwakeningLevel = 1;
	let editEmpNotes = '';
	let editRingEarringNotes = '';
	let editRoleTags = '';
	let editIsFavorite = false;
	let editNotes = '';

	function openEditModal(char: Character) {
		editChar = char;
		editLevel = (char as any).level || 1;
		editAwakeningType = (char as any).awakeningType || 'Balanced';
		editAwakeningLevel = (char as any).awakeningLevel || 1;
		editEmpNotes = (char as any).empNotes || '';
		editRingEarringNotes = (char as any).ringEarringNotes || '';
		editRoleTags = (char as any).roleTags || '';
		editIsFavorite = (char as any).isFavorite || false;
		editNotes = char.notes || '';
		showEditModal = true;
	}

	function closeEditModal() {
		showEditModal = false;
		editChar = null;
	}

	async function saveCharacterDetails() {
		if (!editChar) return;
		await updateCharacterDetails(editChar, {
			level: editLevel,
			awakeningType: editAwakeningType,
			awakeningLevel: editAwakeningLevel,
			empNotes: editEmpNotes,
			ringEarringNotes: editRingEarringNotes,
			roleTags: editRoleTags,
			isFavorite: editIsFavorite,
			notes: editNotes
		});
		closeEditModal();
	}

	async function updateCharacterDetails(char: Character, updates: Partial<{
		notes: string | null;
		level: number;
		awakeningType: string;
		awakeningLevel: number;
		empNotes: string;
		ringEarringNotes: string;
		roleTags: string;
		isFavorite: boolean;
	}>) {
		const originalValues = {
			notes: char.notes,
			level: (char as any).level,
			awakeningType: (char as any).awakeningType,
			awakeningLevel: (char as any).awakeningLevel,
			empNotes: (char as any).empNotes,
			ringEarringNotes: (char as any).ringEarringNotes,
			roleTags: (char as any).roleTags,
			isFavorite: (char as any).isFavorite
		};

		// Optimistic update
		Object.assign(char, updates);
		characters = [...characters];

		setMutationState('saving', `Saving ${char.name}.`);
		actionError = null;

		const body: any = { id: char.id };
		if (updates.notes !== undefined) body.notes = updates.notes;
		if (updates.level !== undefined) body.level = updates.level;
		if (updates.awakeningType !== undefined) body.awakening_type = updates.awakeningType;
		if (updates.awakeningLevel !== undefined) body.awakening_level = updates.awakeningLevel;
		if (updates.empNotes !== undefined) body.emp_notes = updates.empNotes;
		if (updates.ringEarringNotes !== undefined) body.ring_earring_notes = updates.ringEarringNotes;
		if (updates.roleTags !== undefined) body.role_tags = updates.roleTags;
		if (updates.isFavorite !== undefined) body.is_favorite = updates.isFavorite;

		try {
			const res = await apiFetch<{ data: any }>(`/api/characters`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});
			if (res?.data) {
				Object.assign(char, res.data);
				characters = [...characters];
			}
			setMutationState('success', `${char.name} saved.`);
		} catch (err: any) {
			Object.assign(char, originalValues);
			characters = [...characters];
			actionError = `Failed to update character details: ${err.message || 'Unknown error'}`;
			setMutationState('error', `Failed to save ${char.name}.`);
		}
	}
</script>

<svelte:head>
	<title>Characters | Mikhagbf</title>
	<meta
		name="description"
		content="Manage your owned Granblue Fantasy characters, track uncap levels, and filter by element."
	/>
</svelte:head>

<svelte:window bind:scrollY bind:innerHeight={viewportHeight} />

<div class="space-y-6 text-base-content">

	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Roster', href: '/roster/characters' }, { label: 'Characters' }]} />
	<PageHeader
		title="Characters"
		description="Mark owned units and keep notes current for exports."
	>
		<span slot="metadata" class="text-sm text-base-content/60">Total: {total}</span>
		<button
			slot="actions"
			bind:this={addButton}
			on:click={openAddModal}
			class="btn btn-primary btn-sm h-10"
		>
			Add custom
		</button>
	</PageHeader>

	<ElementSwitcher active={filterElement === 'All' || filterElement === 'Any' ? 'Fire' : filterElement as 'Fire' | 'Water' | 'Earth' | 'Wind' | 'Light' | 'Dark'} onChange={(element) => { filterElement = element; }} />
	<MutationStatus state={mutationState} message={mutationMessage} />

	{#if total > 0 && ownedCharacterCount === 0 && !loading && !searchQuery && filterElement === 'All' && filterVersion === 'All'}
		<div class="alert alert-info items-start gap-3 shadow-sm" role="note">
			<div class="space-y-1">
				<p class="font-semibold text-base-content">No owned characters marked yet</p>
				<p class="text-sm text-base-content/70">
					After syncing the registry, mark the characters you own so teams and exports can understand your roster.
				</p>
			</div>
			<div class="flex flex-wrap gap-2">
				<a href="/sync-tool" class="btn btn-primary btn-sm min-h-10">Open Sync Tool</a>
				<button class="btn btn-outline btn-sm min-h-10 font-bold" on:click={openAddModal}>Add custom</button>
			</div>
		</div>
	{/if}

	{#if total === 0 && !loading && !searchQuery && filterElement === 'All' && filterVersion === 'All'}
		<EmptyState
			title="No owned characters marked yet"
			description="After syncing the registry, mark the characters you own so teams and exports can understand your roster."
		>
			<div slot="action" class="flex flex-wrap justify-center gap-3 mt-2">
				<a href="/sync-tool" class="btn btn-primary btn-sm min-h-10 font-bold">Open Sync Tool</a>
				<button class="btn btn-outline btn-sm min-h-10 font-bold" on:click={openAddModal}>Add Custom Character</button>
			</div>
		</EmptyState>
	{:else}
		<!-- Filters -->
		<div class="sticky top-2 z-20 card bg-base-100 border border-base-200 p-3 sm:p-4 shadow-md rounded-lg">
			<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 md:gap-4">
				<div class="flex flex-col gap-1 sm:col-span-2 md:col-span-1">
					<label for="search" class="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-base-content/50 mb-0.5">Search Name</label>
					<input
						id="search"
						type="text"
						bind:value={searchQuery}
						placeholder="Filter by name..."
						class="input input-bordered input-sm w-full h-10 sm:h-8"
					/>
				</div>
				<div class="flex flex-col gap-1">
					<label for="element" class="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-base-content/50 mb-0.5">Element</label>
					<select id="element" bind:value={filterElement} class="select select-bordered select-sm w-full h-10 sm:h-8">
						{#each elements as el}
							<option value={el}>{el}</option>
						{/each}
					</select>
				</div>
				<div class="flex flex-col gap-1">
					<label for="version" class="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-base-content/50 mb-0.5">Version</label>
					<select id="version" bind:value={filterVersion} class="select select-bordered select-sm w-full h-10 sm:h-8">
						{#each versions as v}
							<option value={v}>{v}</option>
						{/each}
					</select>
				</div>
				<div class="flex items-end pb-0.5 sm:col-span-2 md:col-span-1">
					<label class="flex h-10 sm:h-8 w-full items-center gap-3 rounded-md border border-base-200 px-3 text-sm cursor-pointer hover:bg-base-200/50 transition-colors">
						<input type="checkbox" bind:checked={showOwnedOnly} class="checkbox checkbox-primary checkbox-sm" />
						<span class="text-xs font-medium">Show owned only</span>
					</label>
				</div>
			</div>
		</div>

		{#if actionError}
			<div class="alert alert-error text-sm p-3 shadow-sm flex justify-between items-center animate-in fade-in slide-in-from-top-2" role="alert">
				<span>{actionError}</span>
				<button class="font-bold hover:underline" on:click={() => actionError = null} aria-label="Dismiss character error">Dismiss</button>
			</div>
		{/if}

		{#if error}
			<div class="alert alert-error items-start text-sm shadow-sm" role="alert">
				<div>
					<p class="font-bold">Characters could not load.</p>
					<p>{error}</p>
				</div>
				<button class="btn btn-outline btn-sm" on:click={() => loadCharacters(true)}>Retry</button>
			</div>
		{/if}

		{#if showAddModal}
		<div class="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="add-character-title" aria-describedby="add-character-help" tabindex="-1" on:keydown={(event) => { if (event.key === 'Escape') void closeAddModal(); }}>
			<div class="modal-box max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] overflow-y-auto p-4 sm:p-6">
				<h2 id="add-character-title" class="text-lg font-bold">Add custom character</h2>
				<p id="add-character-help" class="mt-1 text-sm text-base-content/70">Create a custom registry row without changing the underlying roster logic.</p>
				<div class="mt-5 space-y-3">
					<label for="new-character-name" class="sr-only">Character name</label>
					<input id="new-character-name" bind:this={addNameInput} type="text" bind:value={newCharName} aria-describedby={addError ? 'add-character-error' : 'add-character-help'} placeholder="Character name" class="input input-bordered input-sm min-h-10 w-full" />
					<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<label for="new-character-element" class="sr-only">Character element</label>
						<select id="new-character-element" bind:value={newCharElement} class="select select-bordered select-sm min-h-10 w-full bg-base-100">
							{#each addElements as el}
								<option value={el}>{el}</option>
							{/each}
						</select>
						<label for="new-character-version" class="sr-only">Character version</label>
						<select id="new-character-version" bind:value={newCharVersion} class="select select-bordered select-sm min-h-10 w-full bg-base-100">
							{#each addVersions as v}
								<option value={v}>{v}</option>
							{/each}
						</select>
					</div>
					<p class="text-xs text-base-content/50">Notes can be added after saving.</p>
					{#if addError}
						<p id="add-character-error" class="text-sm text-error" role="alert">{addError}</p>
					{/if}
				</div>
				<div class="modal-action grid grid-cols-2 gap-2 sm:flex">
					<button class="btn btn-ghost min-h-11" on:click={closeAddModal}>Cancel</button>
					<button on:click={saveCustomCharacter} disabled={adding} class="btn btn-primary min-h-11">
						{adding ? 'Saving...' : 'Save'}
					</button>
				</div>
			</div>
		</div>
	{/if}

	{#if showEditModal && editChar}
		<div class="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="edit-character-title" tabindex="-1" on:keydown={(event) => { if (event.key === 'Escape') void closeEditModal(); }}>
			<div class="modal-box max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] md:max-w-2xl overflow-y-auto p-4 sm:p-6 space-y-4">
				<div class="flex items-center justify-between border-b border-base-200 pb-3">
					<h2 id="edit-character-title" class="text-lg font-bold flex items-center gap-2">
						Edit {editChar.name}
						<button
							aria-label={editIsFavorite ? "Unfavorite character" : "Favorite character"}
							on:click|stopPropagation={() => editIsFavorite = !editIsFavorite}
							class="btn btn-ghost btn-xs p-0 min-h-0 h-auto hover:bg-transparent"
						>
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill={editIsFavorite ? "currentColor" : "none"} stroke="currentColor" class="w-5 h-5 {editIsFavorite ? 'text-warning' : 'text-base-content/30 hover:text-warning'}" aria-hidden="true">
								<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.868 2.784c-.304-.793-1.432-.793-1.736 0l-1.748 4.57-4.887.433c-.85.075-1.19 1.123-.548 1.684l3.729 3.253-1.086 4.86c-.189.845.72 1.505 1.455 1.06L10 16.273l4.364 2.371c.735.445 1.644-.215 1.455-1.06l-1.086-4.86 3.73-3.253c.642-.56.302-1.609-.549-1.684l-4.887-.433-1.748-4.57z" />
							</svg>
						</button>
					</h2>
					<div class="flex items-center gap-2">
						<ElementBadge element={editChar.element} />
						<span class="badge badge-ghost badge-sm">{editChar.version}</span>
					</div>
				</div>

				<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
					<div class="flex flex-col gap-1">
						<label for="edit-level" class="text-xs font-bold uppercase tracking-wider text-base-content/50">Level</label>
						<input id="edit-level" type="number" min="1" max="150" bind:value={editLevel} class="input input-bordered input-sm w-full bg-base-100" />
					</div>

					<div class="grid grid-cols-2 gap-2">
						<div class="flex flex-col gap-1">
							<label for="edit-awakening-type" class="text-xs font-bold uppercase tracking-wider text-base-content/50">Awakening Type</label>
							<select id="edit-awakening-type" bind:value={editAwakeningType} class="select select-bordered select-sm w-full bg-base-100">
								<option value="Balanced">Balanced</option>
								<option value="Attack">Attack</option>
								<option value="Defense">Defense</option>
								<option value="Multiattack">Multiattack</option>
								<option value="Dodge">Dodge</option>
								<option value="Healing">Healing</option>
								<option value="Ougi">Ougi</option>
							</select>
						</div>
						<div class="flex flex-col gap-1">
							<label for="edit-awakening-level" class="text-xs font-bold uppercase tracking-wider text-base-content/50">Level (1-9)</label>
							<input id="edit-awakening-level" type="number" min="1" max="9" bind:value={editAwakeningLevel} class="input input-bordered select-sm w-full bg-base-100" />
						</div>
					</div>
				</div>

				<div class="flex flex-col gap-1">
					<label for="edit-role-tags" class="text-xs font-bold uppercase tracking-wider text-base-content/50">Role Tags (comma-separated)</label>
					<input id="edit-role-tags" type="text" bind:value={editRoleTags} placeholder="e.g. attacker, buffer, healer" class="input input-bordered input-sm w-full bg-base-100" />
				</div>

				<div class="flex flex-col gap-1">
					<label for="edit-notes" class="text-xs font-bold uppercase tracking-wider text-base-content/50">General Notes</label>
					<textarea id="edit-notes" bind:value={editNotes} rows="2" placeholder="General progression notes..." class="textarea textarea-bordered textarea-sm w-full bg-base-100"></textarea>
				</div>

				<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
					<div class="flex flex-col gap-1">
						<label for="edit-emp-notes" class="text-xs font-bold uppercase tracking-wider text-base-content/50">EMP Nodes / Priority</label>
						<textarea id="edit-emp-notes" bind:value={editEmpNotes} rows="2" placeholder="e.g. TA 3*, Skill Cap 3*..." class="textarea textarea-bordered textarea-sm w-full bg-base-100"></textarea>
					</div>

					<div class="flex flex-col gap-1">
						<label for="edit-ring-earring-notes" class="text-xs font-bold uppercase tracking-wider text-base-content/50">Rings & Earrings Stats</label>
						<textarea id="edit-ring-earring-notes" bind:value={editRingEarringNotes} rows="2" placeholder="e.g. Stamina +9, Crit +20%..." class="textarea textarea-bordered textarea-sm w-full bg-base-100"></textarea>
					</div>
				</div>

				<div class="modal-action border-t border-base-200 pt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
					<button class="btn btn-ghost min-h-11" on:click={closeEditModal}>Cancel</button>
					<button on:click={saveCharacterDetails} class="btn btn-primary min-h-11">Save Details</button>
				</div>
			</div>
		</div>
	{/if}

	<div class="hidden md:block bg-base-100 rounded-lg shadow-sm border border-base-200 overflow-hidden">
		<table class="table table-sm w-full text-left whitespace-nowrap">
			<thead class="bg-base-200 border-b border-base-200 text-base-content/70">
				<tr>
					<th class="px-4 py-3 font-medium w-1/3">Name</th>
					<th class="px-4 py-3 font-medium w-24">Element</th>
					<th class="px-4 py-3 font-medium w-32">Version</th>
					<th class="px-4 py-3 font-medium">Notes</th>
					<th class="px-4 py-3 font-medium w-24 text-center">Owned</th>
					<th class="px-4 py-3 font-medium w-28 text-center">Details</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-base-200">
				{#if showAddRow}
					<tr class="bg-primary/5">
						<td class="px-4 py-3">
							<input
								type="text"
								bind:value={newCharName}
								placeholder="Character name"
								class="input input-bordered input-sm w-full"
							/>
						</td>
						<td class="px-4 py-3">
							<select bind:value={newCharElement} class="select select-bordered select-sm w-full bg-base-100">
								{#each addElements as el}
									<option value={el}>{el}</option>
								{/each}
							</select>
						</td>
						<td class="px-4 py-3">
							<select bind:value={newCharVersion} class="select select-bordered select-sm w-full bg-base-100">
								{#each addVersions as v}
									<option value={v}>{v}</option>
								{/each}
							</select>
						</td>
						<td class="px-4 py-3">
							<span class="text-base-content/40 italic text-xs">Notes can be added after saving</span>
						</td>
						<td class="px-4 py-3 text-center relative">
							<button
								on:click={saveCustomCharacter}
								disabled={adding}
								class="btn btn-primary btn-xs w-full"
							>
								{adding ? 'Saving...' : 'Save'}
							</button>
							{#if addError}
								<div class="text-error text-xs mt-1 absolute -bottom-5 left-0 right-0">{addError}</div>
							{/if}
						</td>
					</tr>
				{/if}

				{#each characters as char (char.id)}
					<tr class="hover:bg-base-200 transition-colors">
						<td class="px-4 py-3 font-medium text-base-content">
							<div class="flex items-center gap-2">
								<span
									contenteditable="true"
									class="outline-none focus:bg-base-200 focus:ring-2 focus:ring-primary/40 rounded px-1.5 py-0.5 -ml-1.5 border border-transparent inline-block min-w-[80px] transition-all"
									on:blur={(e) => updateField(char, 'name', e)}
									role="textbox"
									aria-label={`Edit character name for ${char.name}`}
									tabindex="0"
								>{char.name}</span>
								{#if (char as any).isFavorite}
									<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 text-warning inline shrink-0" aria-hidden="true">
										<path d="M10.868 2.784c-.304-.793-1.432-.793-1.736 0l-1.748 4.57-4.887.433c-.85.075-1.19 1.123-.548 1.684l3.729 3.253-1.086 4.86c-.189.845.72 1.505 1.455 1.06L10 16.273l4.364 2.371c.735.445 1.644-.215 1.455-1.06l-1.086-4.86 3.73-3.253c.642-.56.302-1.609-.549-1.684l-4.887-.433-1.748-4.57z" />
									</svg>
								{/if}
							</div>
							{#if char.isOwned && (((char as any).level || 0) > 1 || ((char as any).awakeningLevel || 0) > 1 || (char as any).roleTags)}
								<div class="flex flex-wrap gap-1 mt-1 text-[10px] items-center">
									{#if ((char as any).level || 0) > 1}
										<span class="badge badge-outline badge-xs">Lv.{(char as any).level}</span>
									{/if}
									{#if ((char as any).awakeningLevel || 0) > 1}
										<span class="badge badge-outline badge-xs">Awakening: {(char as any).awakeningType} Lv.{(char as any).awakeningLevel}</span>
									{/if}
									{#if (char as any).roleTags}
										<span class="text-base-content/50">Tags: {(char as any).roleTags}</span>
									{/if}
								</div>
							{/if}
						</td>
						<td class="px-4 py-3 text-base-content/80">
							<ElementBadge element={char.element} />
						</td>
						<td class="px-4 py-3 text-base-content/80">{char.version}</td>
						<td class="px-4 py-3 max-w-[300px] truncate hover:whitespace-normal hover:break-words">
							<span
								contenteditable="true"
								class="outline-none focus:bg-base-200 focus:ring-2 focus:ring-primary/40 rounded px-1.5 py-0.5 -ml-1.5 border border-transparent inline-block w-full min-h-[24px] text-base-content/70 empty:before:content-['Add_note...'] empty:before:text-base-content/40 transition-all"
								on:blur={(e) => updateField(char, 'notes', e)}
								role="textbox"
								aria-label={`Edit notes for ${char.name}`}
								aria-multiline="true"
								tabindex="0"
							>{char.notes || ''}</span>
						</td>
						<td class="px-4 py-3 text-center">
							<input
								type="checkbox"
								checked={char.isOwned}
								on:change={() => toggleOwned(char)}
								aria-label={`Mark ${char.name} as ${char.isOwned ? 'not owned' : 'owned'}`}
								class="checkbox checkbox-primary checkbox-sm"
							/>
						</td>
						<td class="px-4 py-3 text-center">
							<button
								on:click={() => openEditModal(char)}
								disabled={!char.isOwned}
								class="btn btn-outline btn-xs btn-primary disabled:btn-ghost disabled:text-base-content/20"
							>Edit</button>
						</td>
					</tr>
				{/each}

			</tbody>
		</table>
	</div>

	<div bind:this={desktopSentinel} class="hidden md:block rounded-lg border border-dashed border-base-300 bg-base-100 px-4 py-6 text-center text-sm text-base-content/60">
		{#if loading}
			<div class="flex items-center justify-center gap-2">
				<span class="loading loading-spinner loading-sm text-primary"></span>
				<span>Loading more skyfarers...</span>
			</div>
		{:else if characters.length >= total && total > 0}
			<span>End of the crew.</span>
		{:else if characters.length === 0 && !loading}
			<EmptyState
				title="No characters match these filters"
				description="Clear filters or add a custom character."
				class="border-none bg-transparent shadow-none"
			>
				<div slot="action" class="flex gap-2 max-w-xs mx-auto">
					<button class="btn btn-outline btn-sm min-h-10 w-full" on:click={clearCharacterFilters}>Clear filters</button>
					<button class="btn btn-primary btn-sm min-h-10 w-full" on:click={openAddModal}>Add custom</button>
				</div>
			</EmptyState>
		{/if}
	</div>

	<div class="space-y-3 md:hidden">
		{#if showAddRow}
			<div class="rounded-lg border border-primary/10 bg-primary/5 p-4 space-y-3">
				<div class="grid gap-3">
					<input
						type="text"
						bind:value={newCharName}
						placeholder="Character name"
						class="input input-bordered input-sm w-full"
					/>
					<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<select bind:value={newCharElement} class="select select-bordered select-sm w-full bg-base-100">
							{#each addElements as el}
								<option value={el}>{el}</option>
							{/each}
						</select>
						<select bind:value={newCharVersion} class="select select-bordered select-sm w-full bg-base-100">
							{#each addVersions as v}
								<option value={v}>{v}</option>
							{/each}
						</select>
					</div>
					<p class="text-xs text-base-content/50">Notes can be added after saving.</p>
					<div class="flex flex-col gap-2">
						<button
							on:click={saveCustomCharacter}
							disabled={adding}
							class="btn btn-primary btn-sm w-full"
						>
							{adding ? 'Saving...' : 'Save'}
						</button>
						{#if addError}
							<p class="text-sm text-error">{addError}</p>
						{/if}
					</div>
				</div>
			</div>
		{/if}

		{#each characters as char (char.id)}
			<article class="card bg-base-100 border border-base-200 p-3 shadow-sm active:bg-base-200/30 transition-colors">
				<div class="flex items-start justify-between gap-3">
					<div class="min-w-0 flex-1 space-y-1.5">
						<div class="flex items-center gap-2">
							<div
								contenteditable="true"
								class="min-h-8 rounded px-1 py-0.5 text-sm font-bold text-base-content outline-none transition focus:bg-base-200 focus:ring-2 focus:ring-primary/40 flex-1"
								on:blur={(e) => updateField(char, 'name', e)}
								role="textbox"
								aria-label={`Edit character name for ${char.name}`}
								tabindex="0"
							>{char.name}</div>
							{#if (char as any).isFavorite}
								<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 text-warning inline shrink-0" aria-hidden="true">
									<path d="M10.868 2.784c-.304-.793-1.432-.793-1.736 0l-1.748 4.57-4.887.433c-.85.075-1.19 1.123-.548 1.684l3.729 3.253-1.086 4.86c-.189.845.72 1.505 1.455 1.06L10 16.273l4.364 2.371c.735.445 1.644-.215 1.455-1.06l-1.086-4.86 3.73-3.253c.642-.56.302-1.609-.549-1.684l-4.887-.433-1.748-4.57z" />
								</svg>
							{/if}
						</div>
						<div class="flex flex-wrap gap-1.5 text-[10px] uppercase font-bold tracking-wider">
							<ElementBadge element={char.element} class="px-1.5 h-5" />
							<span class="badge badge-ghost badge-xs px-1.5 h-5">{char.version}</span>
							<span class="badge badge-xs px-1.5 h-5 {char.isOwned ? 'badge-success badge-outline' : 'badge-ghost text-base-content/40'}">{char.isOwned ? 'Owned' : 'Not owned'}</span>
							{#if char.isOwned && (((char as any).level || 0) > 1 || ((char as any).awakeningLevel || 0) > 1 || (char as any).roleTags)}
								<div class="flex flex-wrap gap-1 w-full mt-1 normal-case font-normal text-base-content/75">
									{#if ((char as any).level || 0) > 1}
										<span class="badge badge-outline badge-xs">Lv.{(char as any).level}</span>
									{/if}
									{#if ((char as any).awakeningLevel || 0) > 1}
										<span class="badge badge-outline badge-xs">Awakening: {(char as any).awakeningType} Lv.{(char as any).awakeningLevel}</span>
									{/if}
									{#if (char as any).roleTags}
										<span class="text-base-content/60">Tags: {(char as any).roleTags}</span>
									{/if}
								</div>
							{/if}
						</div>
					</div>
					<label class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-base-200 bg-base-100 shadow-sm active:scale-95 transition-transform">
						<input
							type="checkbox"
							checked={char.isOwned}
							on:change={() => toggleOwned(char)}
							aria-label={`Mark ${char.name} as ${char.isOwned ? 'not owned' : 'owned'}`}
							class="checkbox checkbox-primary"
						/>
					</label>
				</div>
				<div class="mt-3 space-y-1.5">
					<p class="text-[10px] font-bold uppercase tracking-wider text-base-content/40 px-1">Notes</p>
					<div
						contenteditable="true"
						class="min-h-10 rounded-md border border-base-200 bg-base-200/10 px-3 py-2 text-xs text-base-content/80 outline-none transition focus:bg-base-200 focus:ring-2 focus:ring-primary/40 empty:before:content-['Add_note...'] empty:before:text-base-content/40"
							on:blur={(e) => updateField(char, 'notes', e)}
							role="textbox"
							aria-label={`Edit notes for ${char.name}`}
							aria-multiline="true"
							tabindex="0"
					>{char.notes || ''}</div>
				</div>
				{#if char.isOwned}
					<div class="mt-3 flex justify-end">
						<button
							on:click={() => openEditModal(char)}
							class="btn btn-outline btn-xs btn-primary"
						>Edit Details</button>
					</div>
				{/if}
			</article>
		{/each}

	</div>
	<div bind:this={mobileSentinel} class="rounded-lg border border-dashed border-base-300 bg-base-100 px-4 py-6 text-center text-sm text-base-content/60">
		{#if loading}
			<div class="flex items-center justify-center gap-2">
				<span class="loading loading-spinner loading-sm text-primary"></span>
				<span>Loading more skyfarers...</span>
			</div>
		{:else if characters.length >= total && total > 0}
			<span>End of the crew.</span>
		{:else if characters.length === 0 && !loading}
			<EmptyState
				title="No characters match these filters"
				description="Clear filters or add a custom character."
				class="border-none bg-transparent shadow-none"
			>
				<div slot="action" class="flex gap-2 max-w-xs mx-auto">
					<button class="btn btn-outline btn-sm min-h-10 w-full" on:click={clearCharacterFilters}>Clear filters</button>
					<button class="btn btn-primary btn-sm min-h-10 w-full" on:click={openAddModal}>Add custom</button>
				</div>
			</EmptyState>
		{/if}
	</div>
	{/if}
</div>
