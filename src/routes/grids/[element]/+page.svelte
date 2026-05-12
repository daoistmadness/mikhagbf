<svelte:options runes={false} />

<script lang="ts">
	import { page } from '$app/stores';
	import { apiFetch } from '$lib/api';
	import SearchableSelect, { type SearchableSelectOption } from '$lib/components/SearchableSelect.svelte';

	$: element = $page.params.element ?? '';

	type WeaponCopy = { stars: number; quantity: number; awakeningType?: string; awakeningLevel?: number };
	type Weapon = { id: number; name: string; element: string; copies: WeaponCopy[] };
	
	type SummonCopy = { stars: number; quantity: number };
	type Summon = { id: number; name: string; element: string; copies: SummonCopy[] };

	type GridSlot = { id: number; stars: number } | null;

	type GridWeaponSlotResponse = { slotIndex: number; stars: number; weapon: { id: number } };
	type GridSummonSlotResponse = { slotIndex: number; stars: number; summon: { id: number } };

	type GridData = {
		grid: { id: number; name: string; element: string; category: string; createdAt: number; updatedAt: number };
		weapons: { mainhand: GridWeaponSlotResponse[]; basic: GridWeaponSlotResponse[]; extra: GridWeaponSlotResponse[]; };
		summons: { main: GridSummonSlotResponse[]; friend: GridSummonSlotResponse[]; sub: GridSummonSlotResponse[]; sub_aura: GridSummonSlotResponse[]; };
	};
	type GridSummary = {
		id: number;
		name: string;
		element: string;
		category: string;
		weaponCount: number;
		summonCount: number;
		highlanderReady: boolean;
		teamCount: number;
	};

	let loading = true;
	let error: string | null = null;
	let actionError: string | null = null;
	let savingMeta = false;
	let deleting = false;

	let weaponPool: Weapon[] = [];
	let summonPool: Summon[] = [];
	let gridList: GridSummary[] = [];
	let selectedGridId: number | null = null;
	let currentGrid: GridData['grid'] | null = null;
	let gridName = '';
	let gridCategory = '';

	let gridState = {
		weapons: { mainhand: [null] as GridSlot[], basic: Array(9).fill(null) as GridSlot[], extra: Array(3).fill(null) as GridSlot[] },
		summons: { main: [null] as GridSlot[], friend: [null] as GridSlot[], sub: Array(4).fill(null) as GridSlot[], sub_aura: Array(2).fill(null) as GridSlot[] }
	};

	function initGridState() {
		return {
			weapons: { mainhand: [null] as GridSlot[], basic: Array(9).fill(null) as GridSlot[], extra: Array(3).fill(null) as GridSlot[] },
			summons: { main: [null] as GridSlot[], friend: [null] as GridSlot[], sub: Array(4).fill(null) as GridSlot[], sub_aura: Array(2).fill(null) as GridSlot[] }
		};
	}

	$: if (element) loadData(element, Number($page.url.searchParams.get('grid_id')) || null);

	function countFilled(slots: GridSlot[]) {
		return slots.filter(Boolean).length;
	}

	$: weaponCounts = {
		mainhand: countFilled(gridState.weapons.mainhand),
		basic: countFilled(gridState.weapons.basic),
		extra: countFilled(gridState.weapons.extra)
	};

	$: summonCounts = {
		main: countFilled(gridState.summons.main),
		friend: countFilled(gridState.summons.friend),
		sub: countFilled(gridState.summons.sub),
		subAura: countFilled(gridState.summons.sub_aura)
	};

	$: totalWeaponCount = weaponCounts.mainhand + weaponCounts.basic + weaponCounts.extra;
	$: totalSummonCount = summonCounts.main + summonCounts.friend + summonCounts.sub + summonCounts.subAura;

	async function loadData(el: string, requestedGridId: number | null = null) {
		loading = true;
		error = null;
		actionError = null;
		
		try {
			const [listRes, wepRes, sumRes] = await Promise.all([
				apiFetch<{ data: GridSummary[] }>(`/api/grids?element=${el}`),
				apiFetch<{ data: Weapon[] }>(`/api/weapons?owned=true`), // Get all owned weapons for cross-element support
				apiFetch<{ data: Summon[] }>(`/api/summons?owned=true`)
			]);

			gridList = listRes.data ?? [];
			weaponPool = wepRes.data || [];
			summonPool = sumRes.data || [];
			selectedGridId = requestedGridId && gridList.some((grid) => grid.id === requestedGridId) ? requestedGridId : (gridList[0]?.id ?? null);

			const newState = initGridState();
			let gridRes: { data: GridData | null } = { data: null };
			if (selectedGridId) {
				gridRes = await apiFetch<{ data: GridData | null }>(`/api/grids/${el}?grid_id=${selectedGridId}`);
			}

			if (gridRes.data) {
				currentGrid = gridRes.data.grid;
				gridName = currentGrid.name;
				gridCategory = currentGrid.category ?? '';
				const gw = gridRes.data.weapons;
				const gs = gridRes.data.summons;
				
				gw?.mainhand?.forEach(w => { if (w.slotIndex === 0) newState.weapons.mainhand[0] = { id: w.weapon.id, stars: w.stars }; });
				gw?.basic?.forEach(w => { if (w.slotIndex >= 0 && w.slotIndex < 9) newState.weapons.basic[w.slotIndex] = { id: w.weapon.id, stars: w.stars }; });
				gw?.extra?.forEach(w => { if (w.slotIndex >= 0 && w.slotIndex < 3) newState.weapons.extra[w.slotIndex] = { id: w.weapon.id, stars: w.stars }; });
				
				gs?.main?.forEach(s => { if (s.slotIndex === 0) newState.summons.main[0] = { id: s.summon.id, stars: s.stars }; });
				gs?.friend?.forEach(s => { if (s.slotIndex === 0) newState.summons.friend[0] = { id: s.summon.id, stars: s.stars }; });
				gs?.sub?.forEach(s => { if (s.slotIndex >= 0 && s.slotIndex < 4) newState.summons.sub[s.slotIndex] = { id: s.summon.id, stars: s.stars }; });
				gs?.sub_aura?.forEach(s => { if (s.slotIndex >= 0 && s.slotIndex < 2) newState.summons.sub_aura[s.slotIndex] = { id: s.summon.id, stars: s.stars }; });
			} else {
				currentGrid = null;
				gridName = `${el} Grid`;
				gridCategory = '';
			}
			gridState = newState;
		} catch (err: any) {
			error = err.message || 'Failed to load grid data';
		} finally {
			loading = false;
		}
	}

	function selectGrid(id: number) {
		window.history.replaceState({}, '', `/grids/${element}?grid_id=${id}`);
		loadData(element, id);
	}

	function handleGridChange(event: Event) {
		const id = Number((event.target as HTMLSelectElement).value);
		if (id) selectGrid(id);
	}

	async function createGrid() {
		actionError = null;
		try {
			const res = await apiFetch<{ data: GridSummary }>('/api/grids', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ element, name: `${element} Grid`, category: '' })
			});
			gridList = [...gridList, res.data];
			selectGrid(res.data.id);
		} catch (err: any) {
			actionError = err.message || 'Failed to create grid';
		}
	}

	async function saveGridMeta() {
		if (!currentGrid || !gridName.trim()) {
			actionError = 'Grid name is required.';
			return;
		}
		savingMeta = true;
		actionError = null;
		try {
			await apiFetch(`/api/grids/${element}`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: currentGrid.id, name: gridName, category: gridCategory })
			});
			await loadData(element, currentGrid.id);
		} catch (err: any) {
			actionError = err.message || 'Failed to save grid details';
		} finally {
			savingMeta = false;
		}
	}

	async function deleteGrid() {
		if (!currentGrid || !confirm(`Delete ${currentGrid.name}?`)) return;
		deleting = true;
		actionError = null;
		try {
			await apiFetch(`/api/grids/${element}`, {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: currentGrid.id })
			});
			const nextGrid = gridList.find((grid) => grid.id !== currentGrid?.id);
			if (nextGrid) selectGrid(nextGrid.id);
			else await loadData(element, null);
		} catch (err: any) {
			actionError = err.message || 'Failed to delete grid';
		} finally {
			deleting = false;
		}
	}

	async function updateWeaponSlot(slotType: 'mainhand' | 'basic' | 'extra', slotIndex: number, selection: GridSlot, original: GridSlot) {
		if (!currentGrid) {
			actionError = 'Create a grid before assigning slots.';
			return;
		}
		gridState.weapons[slotType][slotIndex] = selection;
		gridState = { ...gridState };
		actionError = null;
		
		try {
			await apiFetch(`/api/grids/${element}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ 
					gridId: currentGrid.id,
					slotType, 
					slotIndex, 
					weaponId: selection?.id ?? null,
					stars: selection?.stars ?? 0
				})
			});
		} catch (err: any) {
			gridState.weapons[slotType][slotIndex] = original;
			gridState = { ...gridState };
			actionError = `Failed to update weapon slot: ${err.message}`;
		}
	}

	async function updateSummonSlot(slotType: 'main' | 'friend' | 'sub' | 'sub_aura', slotIndex: number, selection: GridSlot, original: GridSlot) {
		if (!currentGrid) {
			actionError = 'Create a grid before assigning slots.';
			return;
		}
		gridState.summons[slotType][slotIndex] = selection;
		gridState = { ...gridState };
		actionError = null;
		
		try {
			await apiFetch(`/api/grids/${element}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ 
					gridId: currentGrid.id,
					slotType, 
					slotIndex, 
					summonId: selection?.id ?? null,
					stars: selection?.stars ?? 0
				})
			});
		} catch (err: any) {
			gridState.summons[slotType][slotIndex] = original;
			gridState = { ...gridState };
			actionError = `Failed to update summon slot: ${err.message}`;
		}
	}

	function handleSelectionValue(
		selectedValue: string | number | null,
		type: 'weapon' | 'summon',
		slotType: 'mainhand' | 'basic' | 'extra' | 'main' | 'friend' | 'sub' | 'sub_aura',
		slotIndex: number
	) {
		if (selectedValue === null || selectedValue === '') {
			if (type === 'weapon') {
				const weaponSlotType = slotType as 'mainhand' | 'basic' | 'extra';
				updateWeaponSlot(weaponSlotType, slotIndex, null, gridState.weapons[weaponSlotType][slotIndex]);
			} else {
				const summonSlotType = slotType as 'main' | 'friend' | 'sub' | 'sub_aura';
				updateSummonSlot(summonSlotType, slotIndex, null, gridState.summons[summonSlotType][slotIndex]);
			}
			return;
		}

		const [id, stars] = String(selectedValue).split('-').map(Number);
		const selection = { id, stars };

		if (type === 'weapon') {
			const weaponSlotType = slotType as 'mainhand' | 'basic' | 'extra';
			updateWeaponSlot(weaponSlotType, slotIndex, selection, gridState.weapons[weaponSlotType][slotIndex]);
		} else {
			const summonSlotType = slotType as 'main' | 'friend' | 'sub' | 'sub_aura';
			updateSummonSlot(summonSlotType, slotIndex, selection, gridState.summons[summonSlotType][slotIndex]);
		}
	}

	// Flatten pools for dropdowns
	$: flatWeaponOptions = weaponPool.flatMap(w => 
		w.copies.map(c => ({
			key: `${w.id}-${c.stars}`,
			label: w.name,
			description: `${w.element}${c.quantity ? ` · ${c.stars}★ ×${c.quantity}` : ` · ${c.stars}★`}${c.awakeningType && c.awakeningType !== 'None' ? ` · ${c.awakeningType} Awakening ${c.awakeningLevel ?? 0}` : ''}`
		}))
	).sort((a, b) => a.label.localeCompare(b.label));

	$: flatSummonOptions = summonPool.flatMap(s => 
		s.copies.map(c => ({
			key: `${s.id}-${c.stars}`,
			label: s.name,
			description: `${s.element} · ${c.stars}★ ×${c.quantity}`
		}))
	).sort((a, b) => a.label.localeCompare(b.label));

	$: weaponSelectOptions = flatWeaponOptions.map((option) => ({
		value: option.key,
		label: option.label,
		description: option.description
	})) as SearchableSelectOption[];

	$: summonSelectOptions = flatSummonOptions.map((option) => ({
		value: option.key,
		label: option.label,
		description: option.description
	})) as SearchableSelectOption[];

	async function exportRoster() {
		try {
			const res = await fetch('/api/export/roster');
			const blob = await res.blob();
			const url = window.URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url; a.download = 'gbf_roster.json';
			document.body.appendChild(a); a.click();
			window.URL.revokeObjectURL(url); document.body.removeChild(a);
		} catch (err: any) { actionError = 'Export failed'; }
	}

	$: hlSlots = [...gridState.weapons.basic, ...gridState.weapons.extra].filter(s => s !== null);
	$: hasDuplicates = new Set(hlSlots.map(s => s?.id)).size !== hlSlots.length;
	$: hlState = hlSlots.length === 0 ? 'empty' : (hasDuplicates ? 'invalid' : 'valid');
</script>

<div class="space-y-6">
	<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
		<div class="min-w-0">
			<h1 class="flex flex-wrap items-center gap-2 text-2xl font-bold sm:gap-4">
				{element} Grids
				{#if hlState === 'valid'}
					<span class="text-green-600 text-sm font-bold px-3 py-1 bg-green-50 rounded border border-green-200">Highlander ✓</span>
				{:else if hlState === 'invalid'}
					<span class="text-red-600 text-sm font-bold px-3 py-1 bg-red-50 rounded border border-red-200">Duplicates Detected</span>
				{:else}
					<span class="text-slate-500 text-sm font-medium px-3 py-1 bg-slate-100 rounded border border-slate-200">Empty Grid</span>
				{/if}
			</h1>
			<div class="mt-3 flex flex-wrap gap-2">
				<span class="rounded border border-slate-200 bg-white px-3 py-1 text-sm font-medium text-slate-700">Weapons {totalWeaponCount}/13</span>
				<span class="rounded border border-slate-200 bg-white px-3 py-1 text-sm font-medium text-slate-700">Summons {totalSummonCount}/8</span>
			</div>
			<p class="text-sm text-slate-500 mt-1">{currentGrid?.name ?? `No ${element} grid selected`}</p>
		</div>
		<button on:click={exportRoster} class="inline-flex min-h-11 items-center justify-center rounded bg-slate-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-900 sm:w-auto">
			Export JSON
		</button>
	</div>

	<div class="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
		<div class="grid grid-cols-1 lg:grid-cols-5 gap-3 items-end">
			<div>
				<label for="grid-selector" class="block text-xs text-slate-500 mb-1">Selected Grid</label>
				<select id="grid-selector" value={selectedGridId ?? ''} on:change={handleGridChange} class="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white">
					{#each gridList as grid (grid.id)}
						<option value={grid.id}>{grid.name}</option>
					{/each}
				</select>
			</div>
			<div>
				<label for="grid-name" class="block text-xs text-slate-500 mb-1">Name</label>
				<input id="grid-name" bind:value={gridName} disabled={!currentGrid} class="w-full border border-slate-300 rounded px-3 py-2 text-sm disabled:bg-slate-100" />
			</div>
			<div>
				<label for="grid-category" class="block text-xs text-slate-500 mb-1">Category</label>
				<input id="grid-category" bind:value={gridCategory} disabled={!currentGrid} placeholder="FA, M3, Burst" class="w-full border border-slate-300 rounded px-3 py-2 text-sm disabled:bg-slate-100" />
			</div>
			<div class="flex flex-col gap-2 sm:flex-row">
				<button on:click={saveGridMeta} disabled={!currentGrid || savingMeta} class="flex-1 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
					{savingMeta ? 'Saving...' : 'Save'}
				</button>
				<button on:click={createGrid} class="flex-1 rounded border border-slate-300 px-4 py-2 text-sm font-medium">
					New
				</button>
			</div>
			<button on:click={deleteGrid} disabled={!currentGrid || deleting} class="rounded border border-red-200 px-4 py-2 text-sm font-medium text-red-600 disabled:opacity-50">
				{deleting ? 'Deleting...' : 'Delete Grid'}
			</button>
		</div>
		{#if gridList.length === 0}
			<p class="text-sm text-slate-500 mt-3">Create a {element} grid before assigning weapon or summon slots.</p>
		{/if}
	</div>

	{#if actionError}
		<div class="bg-red-50 text-red-600 p-3 rounded text-sm flex justify-between items-center border border-red-100">
			<span>{actionError}</span>
			<button on:click={() => actionError = null}>&times;</button>
		</div>
	{/if}

	{#if loading}
		<p class="text-slate-600">Loading grid...</p>
	{:else if error}
		<p class="text-red-600 font-medium">{error}</p>
	{:else}
		<div class="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:gap-8 items-start">
			<!-- Weapons Section -->
			<div class="bg-white rounded-lg border border-slate-200 p-4 shadow-sm sm:p-6">
				<h2 class="text-lg font-bold mb-4 border-b pb-2 flex items-center justify-between gap-3">
					<span>Weapons</span>
					<span class="text-sm font-semibold text-slate-500">Weapons {totalWeaponCount}/13</span>
				</h2>
				<div class="space-y-6">
					<div>
						<label for="weapon-mainhand" class="mb-1 flex items-center justify-between gap-3 text-sm font-bold text-slate-700">
							<span>Mainhand</span>
							<span class="text-xs font-semibold text-slate-500">{weaponCounts.mainhand}/1</span>
						</label>
						<SearchableSelect
							id="weapon-mainhand"
							value={gridState.weapons.mainhand[0] ? `${gridState.weapons.mainhand[0].id}-${gridState.weapons.mainhand[0].stars}` : null}
							options={weaponSelectOptions}
							placeholder="— empty —"
							searchPlaceholder="Search weapons..."
							clearable
							ariaLabel="Mainhand weapon"
							onSelect={(selected) => handleSelectionValue(selected, 'weapon', 'mainhand', 0)}
						/>
					</div>
					<div>
						<p class="mb-2 flex items-center justify-between gap-3 text-sm font-bold text-slate-700">
							<span>Basic Slots</span>
							<span class="text-xs font-semibold text-slate-500">{weaponCounts.basic}/9</span>
						</p>
						<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
							{#each Array(9) as _, i (i)}
								<div>
									<label for="weapon-basic-{i}" class="block text-xs font-medium text-slate-500 mb-1">Slot {i + 1}</label>
									<SearchableSelect
										id="weapon-basic-{i}"
										value={gridState.weapons.basic[i] ? `${gridState.weapons.basic[i]?.id}-${gridState.weapons.basic[i]?.stars}` : null}
										options={weaponSelectOptions}
										placeholder="— empty —"
										searchPlaceholder="Search weapons..."
										clearable
										ariaLabel={`Basic weapon slot ${i + 1}`}
										onSelect={(selected) => handleSelectionValue(selected, 'weapon', 'basic', i)}
									/>
								</div>
							{/each}
						</div>
					</div>
					<div class="pt-4 border-t border-slate-100">
						<p class="mb-2 flex items-center justify-between gap-3 text-sm font-bold text-purple-700">
							<span>Extra Slots</span>
							<span class="text-xs font-semibold text-purple-500">{weaponCounts.extra}/3</span>
						</p>
						<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
							{#each Array(3) as _, i (i)}
								<div>
									<label for="weapon-extra-{i}" class="block text-xs font-medium text-purple-500 mb-1">EX{i + 1}</label>
									<SearchableSelect
										id="weapon-extra-{i}"
										value={gridState.weapons.extra[i] ? `${gridState.weapons.extra[i]?.id}-${gridState.weapons.extra[i]?.stars}` : null}
										options={weaponSelectOptions}
										placeholder="— empty —"
										searchPlaceholder="Search weapons..."
										clearable
										ariaLabel={`Extra weapon slot ${i + 1}`}
										class="border-purple-200 bg-purple-50"
										onSelect={(selected) => handleSelectionValue(selected, 'weapon', 'extra', i)}
									/>
								</div>
							{/each}
						</div>
					</div>
				</div>
			</div>

			<!-- Summons Section -->
			<div class="bg-white rounded-lg border border-slate-200 p-4 shadow-sm sm:p-6">
				<h2 class="text-lg font-bold mb-4 border-b pb-2 flex items-center justify-between gap-3">
					<span>Summons</span>
					<span class="text-sm font-semibold text-slate-500">Summons {totalSummonCount}/8</span>
				</h2>
				<div class="space-y-6">
					<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div>
							<label for="summon-main" class="mb-1 flex items-center justify-between gap-3 text-sm font-bold text-slate-700">
								<span>Main</span>
								<span class="text-xs font-semibold text-slate-500">{summonCounts.main}/1</span>
							</label>
							<SearchableSelect
								id="summon-main"
								value={gridState.summons.main[0] ? `${gridState.summons.main[0].id}-${gridState.summons.main[0].stars}` : null}
								options={summonSelectOptions}
								placeholder="— empty —"
								searchPlaceholder="Search summons..."
								clearable
								ariaLabel="Main summon"
								onSelect={(selected) => handleSelectionValue(selected, 'summon', 'main', 0)}
							/>
						</div>
						<div>
							<label for="summon-friend" class="mb-1 flex items-center justify-between gap-3 text-sm font-bold text-slate-700">
								<span>Friend</span>
								<span class="text-xs font-semibold text-slate-500">{summonCounts.friend}/1</span>
							</label>
							<SearchableSelect
								id="summon-friend"
								value={gridState.summons.friend[0] ? `${gridState.summons.friend[0].id}-${gridState.summons.friend[0].stars}` : null}
								options={summonSelectOptions}
								placeholder="— empty —"
								searchPlaceholder="Search summons..."
								clearable
								ariaLabel="Friend summon"
								onSelect={(selected) => handleSelectionValue(selected, 'summon', 'friend', 0)}
							/>
						</div>
					</div>
					<div>
						<p class="mb-2 flex items-center justify-between gap-3 text-sm font-bold text-slate-700">
							<span>Sub Slots</span>
							<span class="text-xs font-semibold text-slate-500">{summonCounts.sub}/4</span>
						</p>
						<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
							{#each Array(4) as _, i (i)}
								<div>
									<label for="summon-sub-{i}" class="block text-xs font-medium text-slate-500 mb-1">Sub {i + 1}</label>
									<SearchableSelect
										id="summon-sub-{i}"
										value={gridState.summons.sub[i] ? `${gridState.summons.sub[i]?.id}-${gridState.summons.sub[i]?.stars}` : null}
										options={summonSelectOptions}
										placeholder="— empty —"
										searchPlaceholder="Search summons..."
										clearable
										ariaLabel={`Sub summon slot ${i + 1}`}
										onSelect={(selected) => handleSelectionValue(selected, 'summon', 'sub', i)}
									/>
								</div>
							{/each}
						</div>
					</div>
					<div class="pt-4 border-t border-slate-100">
						<p class="mb-2 flex items-center justify-between gap-3 text-sm font-bold text-blue-700">
							<span>Sub Aura</span>
							<span class="text-xs font-semibold text-blue-500">{summonCounts.subAura}/2</span>
						</p>
						<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
							{#each Array(2) as _, i (i)}
								<div>
									<label for="summon-aura-{i}" class="block text-xs font-medium text-blue-500 mb-1">Aura {i + 1}</label>
									<SearchableSelect
										id="summon-aura-{i}"
										value={gridState.summons.sub_aura[i] ? `${gridState.summons.sub_aura[i]?.id}-${gridState.summons.sub_aura[i]?.stars}` : null}
										options={summonSelectOptions}
										placeholder="— empty —"
										searchPlaceholder="Search summons..."
										clearable
										ariaLabel={`Sub aura slot ${i + 1}`}
										class="border-blue-200 bg-blue-50"
										onSelect={(selected) => handleSelectionValue(selected, 'summon', 'sub_aura', i)}
									/>
								</div>
							{/each}
						</div>
					</div>
				</div>
			</div>
		</div>
	{/if}
</div>
