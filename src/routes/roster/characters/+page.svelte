<script lang="ts">
	import { invalidate } from '$app/navigation';
	import { onMount, tick } from 'svelte';
	import type { PageData } from './$types';
	import { apiFetch } from '$lib/api';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import ElementSwitcher from '$lib/components/ElementSwitcher.svelte';
	import MutationStatus from '$lib/components/MutationStatus.svelte';

	export let data: PageData;

	type Character = {
		id: number;
		name: string;
		element: string;
		version: string;
		notes: string | null;
		isOwned: boolean;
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
</script>

<svelte:head>
	<title>Characters | GBF Roster Manager</title>
	<meta name="description" content="Manage owned characters, versions, element profiles, and custom tactical notes for Granblue Fantasy." />
</svelte:head>

<svelte:window bind:scrollY bind:innerHeight={viewportHeight} />

<div class="space-y-6 text-base-content">

	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Roster', href: '/roster/characters' }, { label: 'Characters' }]} />
	<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div class="space-y-1">
			<h1 class="text-2xl font-bold">Characters</h1>
			<p class="text-sm text-base-content/60">Mark owned units and keep notes current for exports.</p>
		</div>
		<div class="flex flex-wrap items-center gap-3">
			<span class="text-sm text-base-content/60">Total: {total}</span>
			<button 
				bind:this={addButton}
				on:click={openAddModal}
				class="btn btn-primary btn-sm h-10"
			>
				Add custom
			</button>
		</div>
	</div>

	<ElementSwitcher active={filterElement === 'All' || filterElement === 'Any' ? 'Fire' : filterElement as 'Fire' | 'Water' | 'Earth' | 'Wind' | 'Light' | 'Dark'} onChange={(element) => { filterElement = element; }} />
	<MutationStatus state={mutationState} message={mutationMessage} />

	{#if total === 0 && !loading && !searchQuery && filterElement === 'All' && filterVersion === 'All'}
		<div class="card bg-base-100 border border-base-200 shadow-sm">
			<div class="card-body p-6 text-center max-w-lg mx-auto gap-4 py-12">
				<div class="flex items-center justify-center h-16 w-16 rounded-full bg-primary/10 text-primary mx-auto shrink-0">
					<svg class="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
					</svg>
				</div>
				<div>
					<h2 class="text-xl font-bold text-base-content">Your Character Catalog is Empty</h2>
					<p class="mt-2 text-sm text-base-content/70 leading-relaxed">
						It looks like you haven't synced your local database with the GBF Wiki cargo registry yet. Syncing takes less than a minute and populates all characters, elements, and versions.
					</p>
				</div>
				<div class="flex flex-wrap justify-center gap-3 mt-2">
					<a href="/sync-tool" class="btn btn-primary btn-sm min-h-10 font-bold">Go to Sync Tool →</a>
					<button class="btn btn-outline btn-sm min-h-10 font-bold" on:click={openAddModal}>Add Custom Character</button>
				</div>
			</div>
		</div>
	{:else}
		<!-- Filters -->
		<div class="sticky top-2 z-20 card bg-base-100 border border-base-200 p-3 sm:p-4 shadow-md rounded-lg">
			<div class="grid gap-3 md:gap-4 grid-cols-2 md:grid-cols-4">
				<div class="flex flex-col gap-1 col-span-2 md:col-span-1">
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
				<div class="flex items-end pb-0.5 col-span-2 md:col-span-1">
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

	<div class="hidden md:block bg-base-100 rounded-lg shadow-sm border border-base-200 overflow-hidden">
		<table class="table table-sm w-full text-left whitespace-nowrap">
			<thead class="bg-base-200 border-b border-base-200 text-base-content/70">
				<tr>
					<th class="px-4 py-3 font-medium">Name</th>
					<th class="px-4 py-3 font-medium">Element</th>
					<th class="px-4 py-3 font-medium">Version</th>
					<th class="px-4 py-3 font-medium">Notes</th>
					<th class="px-4 py-3 font-medium w-24 text-center">Owned</th>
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
							<span 
								contenteditable="true" 
								class="outline-none focus:bg-base-200 focus:ring-2 focus:ring-primary/40 rounded px-1.5 py-0.5 -ml-1.5 border border-transparent inline-block min-w-[80px] transition-all"
								on:blur={(e) => updateField(char, 'name', e)}
								role="textbox"
								aria-label={`Edit character name for ${char.name}`}
								tabindex="0"
							>{char.name}</span>
						</td>
						<td class="px-4 py-3 text-base-content/80">{char.element}</td>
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
			<div class="space-y-3">
				<div>
					<p class="font-semibold text-base-content">No characters match these filters.</p>
					<p class="mt-1 text-sm text-base-content/60">Clear filters or add a custom character.</p>
				</div>
				<div class="grid grid-cols-2 gap-2">
					<button class="btn btn-outline btn-sm min-h-10" on:click={clearCharacterFilters}>Clear filters</button>
					<button class="btn btn-primary btn-sm min-h-10" on:click={openAddModal}>Add custom</button>
				</div>
			</div>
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
						<div
							contenteditable="true"
							class="min-h-8 rounded px-1 py-0.5 text-sm font-bold text-base-content outline-none transition focus:bg-base-200 focus:ring-2 focus:ring-primary/40"
							on:blur={(e) => updateField(char, 'name', e)}
							role="textbox"
							aria-label={`Edit character name for ${char.name}`}
							tabindex="0"
						>{char.name}</div>
						<div class="flex flex-wrap gap-1.5 text-[10px] uppercase font-bold tracking-wider">
							<span class="badge badge-ghost badge-xs px-1.5 h-5">{char.element}</span>
							<span class="badge badge-ghost badge-xs px-1.5 h-5">{char.version}</span>
							<span class="badge badge-xs px-1.5 h-5 {char.isOwned ? 'badge-success badge-outline' : 'badge-ghost text-base-content/40'}">{char.isOwned ? 'Owned' : 'Not owned'}</span>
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
			<div class="space-y-3">
				<div>
					<p class="font-semibold text-base-content">No characters match these filters.</p>
					<p class="mt-1 text-sm text-base-content/60">Clear filters or add a custom character.</p>
				</div>
				<div class="grid grid-cols-2 gap-2">
					<button class="btn btn-outline btn-sm min-h-10" on:click={clearCharacterFilters}>Clear filters</button>
					<button class="btn btn-primary btn-sm min-h-10" on:click={openAddModal}>Add custom</button>
				</div>
			</div>
		{/if}
	</div>
	{/if}
</div>
