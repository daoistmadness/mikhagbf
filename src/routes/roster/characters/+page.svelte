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

<div class="space-y-6">
	<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div class="space-y-1">
			<h1 class="text-2xl font-bold">Characters</h1>
			<p class="text-sm text-slate-500">Mark owned units and keep notes current for exports.</p>
		</div>
		<div class="flex flex-wrap items-center gap-3">
			<span class="text-sm text-slate-500">Total: {total}</span>
			<button 
				on:click={() => { showAddRow = !showAddRow; addError = null; }}
				class="inline-flex items-center justify-center rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
			>
				{showAddRow ? 'Cancel Add' : 'Add custom'}
			</button>
		</div>
	</div>

	<!-- Filters -->
	<div class="sticky top-3 z-10 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
		<div class="grid gap-4 md:grid-cols-4">
		<div class="flex flex-col gap-1">
			<label for="search" class="text-xs text-slate-500 mb-1">Search Name</label>
			<input 
				id="search" 
				type="text" 
				bind:value={searchQuery}
				placeholder="Filter by name..." 
				class="w-full rounded border border-slate-300 px-3 py-2 text-sm outline-none transition-all focus:ring-2 focus:ring-blue-500"
			/>
		</div>
		<div class="flex flex-col gap-1">
			<label for="element" class="text-xs text-slate-500 mb-1">Element</label>
			<select id="element" bind:value={filterElement} class="w-full rounded border border-slate-300 px-3 py-2 text-sm bg-white outline-none transition-all focus:ring-2 focus:ring-blue-500">
				{#each elements as el}
					<option value={el}>{el}</option>
				{/each}
			</select>
		</div>
		<div class="flex flex-col gap-1">
			<label for="version" class="text-xs text-slate-500 mb-1">Version</label>
			<select id="version" bind:value={filterVersion} class="w-full rounded border border-slate-300 px-3 py-2 text-sm bg-white outline-none transition-all focus:ring-2 focus:ring-blue-500">
				{#each versions as v}
					<option value={v}>{v}</option>
				{/each}
			</select>
		</div>
		<div class="flex items-center">
			<label class="flex min-h-11 items-center gap-2 rounded-md border border-slate-200 px-3 text-sm cursor-pointer">
				<input type="checkbox" bind:checked={showOwnedOnly} class="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
				Show owned only
			</label>
		</div>
		</div>
	</div>

	{#if actionError}
		<div class="bg-red-50 text-red-600 p-3 rounded text-sm flex justify-between items-center border border-red-100 animate-in fade-in slide-in-from-top-2">
			<span>{actionError}</span>
			<button class="text-red-800 hover:underline" on:click={() => actionError = null}>Dismiss</button>
		</div>
	{/if}

	<div class="hidden md:block bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
		<table class="w-full text-left text-sm whitespace-nowrap">
			<thead class="bg-slate-50 border-b border-slate-200 text-slate-600">
				<tr>
					<th class="px-4 py-3 font-medium">Name</th>
					<th class="px-4 py-3 font-medium">Element</th>
					<th class="px-4 py-3 font-medium">Version</th>
					<th class="px-4 py-3 font-medium">Notes</th>
					<th class="px-4 py-3 font-medium w-24 text-center">Owned</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-slate-100">
				{#if showAddRow}
					<tr class="bg-blue-50/30">
						<td class="px-4 py-3">
							<input 
								type="text" 
								bind:value={newCharName} 
								placeholder="Character name" 
								class="border border-slate-300 rounded px-2 py-1.5 w-full text-sm outline-none focus:ring-2 focus:ring-blue-500"
							/>
						</td>
						<td class="px-4 py-3">
							<select bind:value={newCharElement} class="border border-slate-300 rounded px-2 py-1.5 text-sm w-full bg-white outline-none focus:ring-2 focus:ring-blue-500">
								{#each addElements as el}
									<option value={el}>{el}</option>
								{/each}
							</select>
						</td>
						<td class="px-4 py-3">
							<select bind:value={newCharVersion} class="border border-slate-300 rounded px-2 py-1.5 text-sm w-full bg-white outline-none focus:ring-2 focus:ring-blue-500">
								{#each addVersions as v}
									<option value={v}>{v}</option>
								{/each}
							</select>
						</td>
						<td class="px-4 py-3">
							<span class="text-slate-400 italic text-xs">Notes can be added after saving</span>
						</td>
						<td class="px-4 py-3 text-center relative">
							<button 
								on:click={saveCustomCharacter} 
								disabled={adding}
								class="bg-blue-600 text-white px-4 py-1.5 rounded text-xs font-medium hover:bg-blue-700 disabled:opacity-50 w-full transition-colors"
							>
								{adding ? 'Saving...' : 'Save'}
							</button>
							{#if addError}
								<div class="text-red-600 text-xs mt-1 absolute -bottom-5 left-0 right-0">{addError}</div>
							{/if}
						</td>
					</tr>
				{/if}

				{#each characters as char (char.id)}
					<tr class="hover:bg-slate-50 transition-colors">
						<td class="px-4 py-3 font-medium text-slate-900">
							<span 
								contenteditable="true" 
								class="outline-none focus:bg-white focus:ring-2 focus:ring-blue-400 rounded px-1.5 py-0.5 -ml-1.5 border border-transparent inline-block min-w-[80px] transition-all"
								on:blur={(e) => updateField(char, 'name', e)}
								role="textbox"
								tabindex="0"
							>{char.name}</span>
						</td>
						<td class="px-4 py-3 text-slate-700">{char.element}</td>
						<td class="px-4 py-3 text-slate-700">{char.version}</td>
						<td class="px-4 py-3 max-w-[300px] truncate hover:whitespace-normal hover:break-words">
							<span 
								contenteditable="true" 
								class="outline-none focus:bg-white focus:ring-2 focus:ring-blue-400 rounded px-1.5 py-0.5 -ml-1.5 border border-transparent inline-block w-full min-h-[24px] text-slate-600 empty:before:content-['Add_note...'] empty:before:text-slate-400 transition-all"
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
								class="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
							/>
						</td>
					</tr>
				{/each}

				<!-- Sentinel for Infinite Scroll -->
				<tr bind:this={sentinel}>
					<td colspan="5" class="px-4 py-8 text-center text-slate-500">
						{#if loading}
							<div class="flex items-center justify-center gap-2">
								<div class="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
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
			<div class="rounded-lg border border-blue-200 bg-blue-50/40 p-4 space-y-3">
				<div class="grid gap-3">
					<input
						type="text"
						bind:value={newCharName}
						placeholder="Character name"
						class="w-full rounded border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
					/>
					<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<select bind:value={newCharElement} class="w-full rounded border border-slate-300 px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">
							{#each addElements as el}
								<option value={el}>{el}</option>
							{/each}
						</select>
						<select bind:value={newCharVersion} class="w-full rounded border border-slate-300 px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">
							{#each addVersions as v}
								<option value={v}>{v}</option>
							{/each}
						</select>
					</div>
					<p class="text-xs text-slate-500">Notes can be added after saving.</p>
					<div class="flex flex-col gap-2">
						<button
							on:click={saveCustomCharacter}
							disabled={adding}
							class="inline-flex min-h-11 items-center justify-center rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
						>
							{adding ? 'Saving...' : 'Save'}
						</button>
						{#if addError}
							<p class="text-sm text-red-600">{addError}</p>
						{/if}
					</div>
				</div>
			</div>
		{/if}

		{#each characters as char (char.id)}
			<article class="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
				<div class="flex items-start justify-between gap-3">
					<div class="min-w-0 flex-1 space-y-2">
						<div
							contenteditable="true"
							class="min-h-8 rounded px-1.5 py-0.5 text-sm font-medium text-slate-900 outline-none transition focus:bg-slate-50 focus:ring-2 focus:ring-blue-400"
							on:blur={(e) => updateField(char, 'name', e)}
							role="textbox"
							tabindex="0"
						>{char.name}</div>
						<div class="flex flex-wrap gap-2 text-xs text-slate-500">
							<span class="rounded bg-slate-100 px-2 py-1">{char.element}</span>
							<span class="rounded bg-slate-100 px-2 py-1">{char.version}</span>
							<span class="rounded px-2 py-1 font-medium {char.isOwned ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}">{char.isOwned ? 'Owned' : 'Not owned'}</span>
						</div>
					</div>
					<label class="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-slate-200 bg-white">
						<input
							type="checkbox"
							checked={char.isOwned}
							on:change={() => toggleOwned(char)}
							class="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
						/>
					</label>
				</div>
				<div class="mt-3 space-y-2">
					<p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Notes</p>
					<div
						contenteditable="true"
						class="min-h-10 rounded border border-slate-200 px-3 py-2 text-sm text-slate-600 outline-none transition focus:bg-slate-50 focus:ring-2 focus:ring-blue-400 empty:before:content-['Add_note...'] empty:before:text-slate-400"
						on:blur={(e) => updateField(char, 'notes', e)}
						role="textbox"
						tabindex="0"
					>{char.notes || ''}</div>
				</div>
			</article>
		{/each}

		<div bind:this={sentinel} class="py-4 text-center text-slate-500">
			{#if loading}
				<div class="flex items-center justify-center gap-2">
					<div class="h-4 w-4 rounded-full border-2 border-blue-600 border-t-transparent animate-spin"></div>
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
