<script lang="ts">
	import { onMount } from 'svelte';
	import { apiFetch } from '$lib/api';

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

	let characters: Character[] = [];
	let loading = false;
	let error: string | null = null;
	let actionError: string | null = null;

	// Pagination state
	let offset = 0;
	let total = 0;
	const limit = 50;
	let sentinel: HTMLElement;

	// Filters
	let filterElement = 'All';
	let filterVersion = 'All';
	let searchQuery = '';
	let showOwnedOnly = false;

	// Add Custom state
	let showAddRow = false;
	let newCharName = '';
	let newCharElement = 'Fire';
	let newCharVersion = 'Standard';
	let adding = false;
	let addError: string | null = null;

	const elements = ['All', 'Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'];
	const addElements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'];
	const versions = ['All', 'Standard', 'Grand', 'Eternal', 'Evoker', 'Summer', 'Yukata', '4 Saints', '12 Generals', 'Fantasy', 'Collab'];
	const addVersions = ['Standard', 'Grand', 'Eternal', 'Evoker', 'Summer', 'Yukata', '4 Saints', '12 Generals', 'Fantasy', 'Collab'];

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
			offset += limit;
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
		loadCharacters(true);
	}

	onMount(() => {
		const observer = new IntersectionObserver((entries) => {
			if (entries[0].isIntersecting && !loading) {
				loadCharacters();
			}
		}, { threshold: 0.1 });

		if (sentinel) observer.observe(sentinel);
		
		return () => observer.disconnect();
	});

	async function toggleOwned(char: Character) {
		const originalState = char.isOwned;
		char.isOwned = !char.isOwned;
		characters = [...characters];
		actionError = null;
		
		try {
			await apiFetch(`/api/characters`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: char.id, is_owned: char.isOwned })
			});
		} catch (err: any) {
			char.isOwned = originalState;
			characters = [...characters];
			actionError = `Failed to update ownership for ${char.name}: ${err.message || 'Unknown error'}`;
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
		
		try {
			await apiFetch(`/api/characters`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: char.id, [field === 'notes' ? 'notes' : 'name']: newValue })
			});
		} catch (err: any) {
			// @ts-ignore
			char[field] = originalValue;
			el.innerText = originalValue || '';
			actionError = `Failed to update ${field} for ${char.name}: ${err.message || 'Unknown error'}`;
		}
	}

	async function saveCustomCharacter() {
		if (!newCharName.trim()) {
			addError = 'Name is required';
			return;
		}
		
		adding = true;
		addError = null;
		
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
			showAddRow = false;
		} catch (err: any) {
			addError = err.message || 'Failed to add character';
		} finally {
			adding = false;
		}
	}
</script>

<div class="space-y-6 text-base-content">
	<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div class="space-y-1">
			<h1 class="text-2xl font-bold">Characters</h1>
			<p class="text-sm text-base-content/60">Mark owned units and keep notes current for exports.</p>
		</div>
		<div class="flex flex-wrap items-center gap-3">
			<span class="text-sm text-base-content/60">Total: {total}</span>
			<button 
				on:click={() => { showAddRow = !showAddRow; addError = null; }}
				class="btn btn-primary btn-sm h-10"
			>
				{showAddRow ? 'Cancel Add' : 'Add custom'}
			</button>
		</div>
	</div>

	<!-- Filters -->
	<div class="sticky top-3 z-10 card bg-base-100 border border-base-200 p-4 shadow-sm rounded-lg">
		<div class="grid gap-4 md:grid-cols-4">
		<div class="flex flex-col gap-1">
			<label for="search" class="text-xs text-base-content/60 mb-1">Search Name</label>
			<input 
				id="search" 
				type="text" 
				bind:value={searchQuery}
				placeholder="Filter by name..." 
				class="input input-bordered input-sm w-full"
			/>
		</div>
		<div class="flex flex-col gap-1">
			<label for="element" class="text-xs text-base-content/60 mb-1">Element</label>
			<select id="element" bind:value={filterElement} class="select select-bordered select-sm w-full">
				{#each elements as el}
					<option value={el}>{el}</option>
				{/each}
			</select>
		</div>
		<div class="flex flex-col gap-1">
			<label for="version" class="text-xs text-base-content/60 mb-1">Version</label>
			<select id="version" bind:value={filterVersion} class="select select-bordered select-sm w-full">
				{#each versions as v}
					<option value={v}>{v}</option>
				{/each}
			</select>
		</div>
		<div class="flex items-end pb-0.5">
			<label class="flex h-8 w-full items-center gap-2 rounded-md border border-base-200 px-3 text-sm cursor-pointer">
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
								tabindex="0"
							>{char.notes || ''}</span>
						</td>
						<td class="px-4 py-3 text-center">
							<input 
								type="checkbox" 
								checked={char.isOwned}
								on:change={() => toggleOwned(char)}
								class="checkbox checkbox-primary checkbox-sm"
							/>
						</td>
					</tr>
				{/each}

				<!-- Sentinel for Infinite Scroll -->
				<tr bind:this={sentinel}>
					<td colspan="5" class="px-4 py-8 text-center text-base-content/50">
						{#if loading}
							<div class="flex items-center justify-center gap-2">
								<span class="loading loading-spinner loading-sm text-primary"></span>
								<span>Loading more skyfarers...</span>
							</div>
						{:else if characters.length >= total && total > 0}
							<span>End of the crew.</span>
						{:else if characters.length === 0 && !loading}
							<span>No characters found matching the current filters.</span>
						{/if}
					</td>
				</tr>
			</tbody>
		</table>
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
			<article class="card bg-base-100 border border-base-200 p-4 shadow-sm">
				<div class="flex items-start justify-between gap-3">
					<div class="min-w-0 flex-1 space-y-2">
						<div
							contenteditable="true"
							class="min-h-8 rounded px-1.5 py-0.5 text-sm font-medium text-base-content outline-none transition focus:bg-base-200 focus:ring-2 focus:ring-primary/40"
							on:blur={(e) => updateField(char, 'name', e)}
							role="textbox"
							tabindex="0"
						>{char.name}</div>
						<div class="flex flex-wrap gap-2 text-xs text-base-content/50">
							<span class="badge badge-ghost badge-sm">{char.element}</span>
							<span class="badge badge-ghost badge-sm">{char.version}</span>
							<span class="badge badge-sm {char.isOwned ? 'badge-success badge-outline' : 'badge-ghost text-base-content/60'}">{char.isOwned ? 'Owned' : 'Not owned'}</span>
						</div>
					</div>
					<label class="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-base-200 bg-base-100">
						<input
							type="checkbox"
							checked={char.isOwned}
							on:change={() => toggleOwned(char)}
							class="checkbox checkbox-primary checkbox-sm"
						/>
					</label>
				</div>
				<div class="mt-3 space-y-2">
					<p class="text-xs font-semibold uppercase tracking-wide text-base-content/50">Notes</p>
					<div
						contenteditable="true"
						class="min-h-10 rounded border border-base-200 px-3 py-2 text-sm text-base-content/70 outline-none transition focus:bg-base-200 focus:ring-2 focus:ring-primary/40 empty:before:content-['Add_note...'] empty:before:text-base-content/40"
						on:blur={(e) => updateField(char, 'notes', e)}
						role="textbox"
						tabindex="0"
					>{char.notes || ''}</div>
				</div>
			</article>
		{/each}

		<div bind:this={sentinel} class="py-4 text-center text-base-content/50">
			{#if loading}
				<div class="flex items-center justify-center gap-2">
					<span class="loading loading-spinner loading-sm text-primary"></span>
					<span>Loading more skyfarers...</span>
				</div>
			{:else if characters.length >= total && total > 0}
				<span>End of the crew.</span>
			{:else if characters.length === 0 && !loading}
				<span>No characters found matching the current filters.</span>
			{/if}
		</div>
	</div>
</div>
