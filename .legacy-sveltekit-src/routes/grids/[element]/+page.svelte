<svelte:options runes={false} />

<script lang="ts">
	import { page } from '$app/stores';
	import { apiFetch } from '$lib/api';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import ElementSwitcher from '$lib/components/ElementSwitcher.svelte';
	import MutationStatus from '$lib/components/MutationStatus.svelte';
	import SearchableSelect, { type SearchableSelectOption } from '$lib/components/SearchableSelect.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { simulateInvestment, type VirtualUpgrade } from '$lib/investment-simulator';
	import { sieteRaidProfile } from '$lib/raid-db';
	import type { ExportGridLike } from '$lib/grid-diagnostics';
	import { buildGridChecklist } from '$lib/grid-checklist';

	$: element = $page.params.element ?? '';

	type WeaponCopy = { id: number; stars: number; quantity: number; awakeningType?: string; awakeningLevel?: number; transcendenceLevel?: number };
	type Weapon = { id: number; name: string; element: string; series: string; copies: WeaponCopy[]; isHighlanderEligible: boolean };

	type SummonCopy = { id: number; stars: number; quantity: number; transcendenceLevel?: number };
	type Summon = { id: number; name: string; element: string; series: string; copies: SummonCopy[] };

	type GridSlot = { id: number; stars: number; copyId?: number | null; transcendenceLevel?: number; keySkill2?: string | null; keySkill3?: string | null } | null;
	type WeaponSlotType = 'mainhand' | 'basic' | 'extra';
	type SummonSlotType = 'main' | 'friend' | 'sub' | 'sub_aura';

	type GridWeaponSlotResponse = { slotIndex: number; stars: number; transcendenceLevel?: number; weaponCopyId?: number | null; keySkill2?: string | null; keySkill3?: string | null; weapon: { id: number; name?: string } };
	type GridSummonSlotResponse = { slotIndex: number; stars: number; transcendenceLevel?: number; summonCopyId?: number | null; summon: { id: number } };

	type GridData = {
		grid: { id: number; name: string; element: string; category: string; highlanderEnabled: boolean; highlanderReason: string | null; createdAt: number; updatedAt: number };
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
		highlanderEnabled: boolean;
		highlanderReason: string | null;
		teamCount: number;
	};
	type LinkedTeam = { id: number; name: string; element: string; type: string; gridId: number | null };

	let loading = true;
	let error: string | null = null;
	let actionError: string | null = null;
	let savingMeta = false;
	let deleting = false;
	let deleteDialog: HTMLDialogElement | null = null;
	let linkedTeams: LinkedTeam[] = [];
	let loadingLinkedTeams = false;
	let deleteModalError: string | null = null;

	let weaponPool: Weapon[] = [];
	let summonPool: Summon[] = [];
	let gridList: GridSummary[] = [];
	let selectedGridId: number | null = null;
	let currentGrid: GridData['grid'] | null = null;
	let gridName = '';
	let gridCategory = '';
	let highlanderEnabled = false;
	let highlanderReason = '';
	let mutationState: 'idle' | 'saving' | 'success' | 'error' = 'idle';
	let mutationMessage = '';
	let mutationTimer: ReturnType<typeof setTimeout> | null = null;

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

	$: poolWeapons = [
		...gridState.weapons.basic.filter(Boolean),
		...gridState.weapons.extra.filter(Boolean)
	].map(slot => {
		return weaponPool.find(w => w.id === slot!.id);
	}).filter((w): w is Weapon => Boolean(w));

	$: duplicateWeaponNames = (() => {
		const counts = new Map<string, number>();
		for (const w of poolWeapons) {
			counts.set(w.name, (counts.get(w.name) || 0) + 1);
		}
		const dups: string[] = [];
		for (const [name, count] of counts.entries()) {
			if (count > 1) dups.push(name);
		}
		return dups;
	})();

	$: ineligibleWeapons = poolWeapons.filter(w => !w.isHighlanderEligible);

	$: hlState = {
		ready: poolWeapons.length > 0 && duplicateWeaponNames.length === 0 && ineligibleWeapons.length === 0,
		duplicates: duplicateWeaponNames,
		ineligible: ineligibleWeapons
	};

	$: currentChecklist = (() => {
		if (!currentGrid) return [];

		// Gather equipped weapons in basic + extra + mainhand
		const wSlots = [];
		if (gridState.weapons.mainhand[0]) {
			wSlots.push({ slotType: 'mainhand', slotIndex: 0, weaponId: gridState.weapons.mainhand[0].id, stars: gridState.weapons.mainhand[0].stars });
		}
		gridState.weapons.basic.forEach((slot, slotIndex) => {
			if (slot) wSlots.push({ slotType: 'basic', slotIndex, weaponId: slot.id, stars: slot.stars });
		});
		gridState.weapons.extra.forEach((slot, slotIndex) => {
			if (slot) wSlots.push({ slotType: 'extra', slotIndex, weaponId: slot.id, stars: slot.stars });
		});

		// Gather summons
		const sSlots = [];
		if (gridState.summons.main[0]) {
			sSlots.push({ slotType: 'main', summonId: gridState.summons.main[0].id, stars: gridState.summons.main[0].stars });
		}
		if (gridState.summons.friend[0]) {
			sSlots.push({ slotType: 'friend', summonId: gridState.summons.friend[0].id, stars: gridState.summons.friend[0].stars });
		}

		// Helper maps
		const weaponsMap = new Map(weaponPool.map(w => [w.id, w]));
		const summonsMap = new Map(summonPool.map(s => [s.id, s]));

		return buildGridChecklist(
			{
				name: gridName,
				element,
				category: gridCategory,
				highlanderEnabled: highlanderEnabled
			},
			wSlots,
			sSlots,
			weaponsMap,
			summonsMap
		);
	})();

	$: visualWeaponSlots = [
		{ label: 'MH', slotType: 'mainhand' as WeaponSlotType, slotIndex: 0, slot: gridState.weapons.mainhand[0] },
		{ label: 'B1', slotType: 'basic' as WeaponSlotType, slotIndex: 0, slot: gridState.weapons.basic[0] },
		{ label: 'B2', slotType: 'basic' as WeaponSlotType, slotIndex: 1, slot: gridState.weapons.basic[1] },
		{ label: 'B3', slotType: 'basic' as WeaponSlotType, slotIndex: 2, slot: gridState.weapons.basic[2] },
		{ label: 'EX1', slotType: 'extra' as WeaponSlotType, slotIndex: 0, slot: gridState.weapons.extra[0] },
		{ label: 'B4', slotType: 'basic' as WeaponSlotType, slotIndex: 3, slot: gridState.weapons.basic[3] },
		{ label: 'B5', slotType: 'basic' as WeaponSlotType, slotIndex: 4, slot: gridState.weapons.basic[4] },
		{ label: 'B6', slotType: 'basic' as WeaponSlotType, slotIndex: 5, slot: gridState.weapons.basic[5] },
		{ label: 'EX2', slotType: 'extra' as WeaponSlotType, slotIndex: 1, slot: gridState.weapons.extra[1] },
		{ label: 'B7', slotType: 'basic' as WeaponSlotType, slotIndex: 6, slot: gridState.weapons.basic[6] },
		{ label: 'B8', slotType: 'basic' as WeaponSlotType, slotIndex: 7, slot: gridState.weapons.basic[7] },
		{ label: 'B9', slotType: 'basic' as WeaponSlotType, slotIndex: 8, slot: gridState.weapons.basic[8] },
		{ label: 'EX3', slotType: 'extra' as WeaponSlotType, slotIndex: 2, slot: gridState.weapons.extra[2] }
	];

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
				highlanderEnabled = currentGrid.highlanderEnabled ?? false;
				highlanderReason = currentGrid.highlanderReason ?? '';
				const gw = gridRes.data.weapons;
				const gs = gridRes.data.summons;

				gw?.mainhand?.forEach(w => { if (w.slotIndex === 0) newState.weapons.mainhand[0] = { id: w.weapon.id, stars: w.stars, copyId: w.weaponCopyId ?? null, transcendenceLevel: w.transcendenceLevel ?? 0, keySkill2: w.keySkill2 ?? null, keySkill3: w.keySkill3 ?? null }; });
				gw?.basic?.forEach(w => { if (w.slotIndex >= 0 && w.slotIndex < 9) newState.weapons.basic[w.slotIndex] = { id: w.weapon.id, stars: w.stars, copyId: w.weaponCopyId ?? null, transcendenceLevel: w.transcendenceLevel ?? 0, keySkill2: w.keySkill2 ?? null, keySkill3: w.keySkill3 ?? null }; });
				gw?.extra?.forEach(w => { if (w.slotIndex >= 0 && w.slotIndex < 3) newState.weapons.extra[w.slotIndex] = { id: w.weapon.id, stars: w.stars, copyId: w.weaponCopyId ?? null, transcendenceLevel: w.transcendenceLevel ?? 0, keySkill2: w.keySkill2 ?? null, keySkill3: w.keySkill3 ?? null }; });

				gs?.main?.forEach(s => { if (s.slotIndex === 0) newState.summons.main[0] = { id: s.summon.id, stars: s.stars, copyId: s.summonCopyId ?? null, transcendenceLevel: s.transcendenceLevel ?? 0 }; });
				gs?.friend?.forEach(s => { if (s.slotIndex === 0) newState.summons.friend[0] = { id: s.summon.id, stars: s.stars, copyId: s.summonCopyId ?? null, transcendenceLevel: s.transcendenceLevel ?? 0 }; });
				gs?.sub?.forEach(s => { if (s.slotIndex >= 0 && s.slotIndex < 4) newState.summons.sub[s.slotIndex] = { id: s.summon.id, stars: s.stars, copyId: s.summonCopyId ?? null, transcendenceLevel: s.transcendenceLevel ?? 0 }; });
				gs?.sub_aura?.forEach(s => { if (s.slotIndex >= 0 && s.slotIndex < 2) newState.summons.sub_aura[s.slotIndex] = { id: s.summon.id, stars: s.stars, copyId: s.summonCopyId ?? null, transcendenceLevel: s.transcendenceLevel ?? 0 }; });
			} else {
				currentGrid = null;
				gridName = `${el} Grid`;
				gridCategory = '';
				highlanderEnabled = false;
				highlanderReason = '';
			}
			gridState = newState;
			initVirtualUpgrades();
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
		setMutationState('saving', 'Saving grid details.');
		try {
			await apiFetch(`/api/grids/${element}`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: currentGrid.id, name: gridName, category: gridCategory, highlanderEnabled, highlanderReason })
			});
			await loadData(element, currentGrid.id);
			setMutationState('success', 'Grid details saved.');
		} catch (err: any) {
			actionError = err.message || 'Failed to save grid details';
			setMutationState('error', actionError ?? 'Failed to save grid details');
		} finally {
			savingMeta = false;
		}
	}

	async function refreshLinkedTeams() {
		if (!currentGrid) return;
		loadingLinkedTeams = true;
		linkedTeams = [];
		try {
			const res = await apiFetch<{ data: LinkedTeam[] }>(`/api/teams?element=${element}`);
			linkedTeams = (res.data ?? []).filter((team) => team.gridId === currentGrid?.id);
		} catch (err: any) {
			deleteModalError = err.message || 'Failed to check linked teams';
		} finally {
			loadingLinkedTeams = false;
		}
	}

	async function openDeleteDialog() {
		if (!currentGrid) return;
		actionError = null;
		deleteModalError = null;
		deleteDialog?.showModal();
		await refreshLinkedTeams();
	}

	async function deleteGrid() {
		if (!currentGrid || linkedTeams.length > 0) return;
		deleting = true;
		actionError = null;
		deleteModalError = null;
		try {
			const response = await fetch(`/api/grids/${element}`, {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: currentGrid.id })
			});
			if (!response.ok) {
				let message = `HTTP Error ${response.status}: ${response.statusText}`;
				try {
					const data = await response.json() as { error?: unknown };
					if (typeof data.error === 'string') message = data.error;
				} catch {
					// Keep the status-derived fallback when the error body is not JSON.
				}
				deleteModalError = message;
				if (response.status === 409) await refreshLinkedTeams();
				return;
			}
			const nextGrid = gridList.find((grid) => grid.id !== currentGrid?.id);
			if (nextGrid) selectGrid(nextGrid.id);
			else await loadData(element, null);
			deleteDialog?.close();
		} catch (err: any) {
			deleteModalError = err.message || 'Failed to delete grid';
		} finally {
			deleting = false;
		}
	}

	async function updateWeaponSlot(slotType: WeaponSlotType, slotIndex: number, selection: GridSlot, original: GridSlot) {
		if (!currentGrid) {
			actionError = 'Create a grid before assigning slots.';
			return false;
		}
		gridState.weapons[slotType][slotIndex] = selection;
		gridState = { ...gridState };
		actionError = null;
		setMutationState('saving', 'Updating weapon slot.');

		try {
			await apiFetch(`/api/grids/${element}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					gridId: currentGrid.id,
					slotType,
					slotIndex,
					weaponId: selection?.id ?? null,
					weaponCopyId: selection?.copyId ?? null,
					stars: selection?.stars ?? 0,
					transcendenceLevel: selection?.transcendenceLevel ?? 0,
					keySkill2: selection?.keySkill2 ?? null,
					keySkill3: selection?.keySkill3 ?? null
				})
			});
			setMutationState('success', 'Weapon slot saved.');
			return true;
		} catch (err: any) {
			gridState.weapons[slotType][slotIndex] = original;
			gridState = { ...gridState };
			actionError = `Failed to update weapon slot: ${err.message}`;
			setMutationState('error', actionError);
			return false;
		}
	}

	async function updateSummonSlot(slotType: SummonSlotType, slotIndex: number, selection: GridSlot, original: GridSlot) {
		if (!currentGrid) {
			actionError = 'Create a grid before assigning slots.';
			return false;
		}
		gridState.summons[slotType][slotIndex] = selection;
		gridState = { ...gridState };
		actionError = null;
		setMutationState('saving', 'Updating summon slot.');

		try {
			await apiFetch(`/api/grids/${element}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					gridId: currentGrid.id,
					slotType,
					slotIndex,
					summonId: selection?.id ?? null,
					summonCopyId: selection?.copyId ?? null,
					stars: selection?.stars ?? 0,
					transcendenceLevel: selection?.transcendenceLevel ?? 0
				})
			});
			setMutationState('success', 'Summon slot saved.');
			return true;
		} catch (err: any) {
			gridState.summons[slotType][slotIndex] = original;
			gridState = { ...gridState };
			actionError = `Failed to update summon slot: ${err.message}`;
			setMutationState('error', actionError);
			return false;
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
				const weaponSlotType = slotType as WeaponSlotType;
				updateWeaponSlot(weaponSlotType, slotIndex, null, gridState.weapons[weaponSlotType][slotIndex]);
			} else {
				const summonSlotType = slotType as SummonSlotType;
				updateSummonSlot(summonSlotType, slotIndex, null, gridState.summons[summonSlotType][slotIndex]);
			}
			return;
		}

		if (type === 'weapon') {
			const selection = weaponSelectionFromValue(selectedValue);
			const weaponSlotType = slotType as WeaponSlotType;
			updateWeaponSlot(weaponSlotType, slotIndex, selection, gridState.weapons[weaponSlotType][slotIndex]);
		} else {
			const selection = summonSelectionFromValue(selectedValue);
			const summonSlotType = slotType as SummonSlotType;
			updateSummonSlot(summonSlotType, slotIndex, selection, gridState.summons[summonSlotType][slotIndex]);
		}
	}

	function weaponSelectionFromValue(selectedValue: string | number): GridSlot {
		const [id, copyId] = String(selectedValue).split('-').map(Number);
		const weapon = weaponPool.find((item) => item.id === id);
		const copy = weapon?.copies.find((item) => item.id === copyId);
		return {
			id,
			copyId: copy?.id ?? null,
			stars: copy?.stars ?? 0,
			transcendenceLevel: copy?.transcendenceLevel ?? 0
		};
	}

	function summonSelectionFromValue(selectedValue: string | number): GridSlot {
		const [id, copyId] = String(selectedValue).split('-').map(Number);
		const summon = summonPool.find((item) => item.id === id);
		const copy = summon?.copies.find((item) => item.id === copyId);
		return {
			id,
			copyId: copy?.id ?? null,
			stars: copy?.stars ?? 0,
			transcendenceLevel: copy?.transcendenceLevel ?? 0
		};
	}

	// Flatten pools for dropdowns
	$: flatWeaponOptions = weaponPool.flatMap(w =>
		w.copies.map(c => ({
			key: `${w.id}-${c.id}`,
			label: `${w.name} (${c.stars}★${c.transcendenceLevel ? ` · Trans ${c.transcendenceLevel}` : ''})`,
			element: w.element,
			stars: c.stars,
			description: `${w.element} weapon · ${c.quantity ? `×${c.quantity}` : 'copy tracked'}${c.awakeningType && c.awakeningType !== 'None' ? ` · ${c.awakeningType} Awakening ${c.awakeningLevel ?? 0}` : ''}`
		}))
	).sort((a, b) => {
		const elementRank = Number(a.element !== element) - Number(b.element !== element);
		if (elementRank !== 0) return elementRank;
		const nameRank = a.label.localeCompare(b.label);
		return nameRank || b.stars - a.stars;
	});

	$: flatSummonOptions = summonPool.flatMap(s =>
		s.copies.map(c => ({
			key: `${s.id}-${c.id}`,
			label: `${s.name} (${c.stars}★${c.transcendenceLevel ? ` · Trans ${c.transcendenceLevel}` : ''})`,
			element: s.element,
			stars: c.stars,
			description: `${s.element} summon · ×${c.quantity}`
		}))
	).sort((a, b) => {
		const elementRank = Number(a.element !== element) - Number(b.element !== element);
		if (elementRank !== 0) return elementRank;
		const nameRank = a.label.localeCompare(b.label);
		return nameRank || b.stars - a.stars;
	});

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

	$: duplicateWeaponIds = (() => {
		if (!highlanderEnabled) return new Set<number>();
		const duplicateNames = new Set(hlState.duplicates);
		const ids = new Set<number>();
		for (const slot of [...gridState.weapons.basic, ...gridState.weapons.extra].filter(Boolean)) {
			const w = weaponPool.find(item => item.id === slot!.id);
			if (w && duplicateNames.has(w.name)) {
				ids.add(slot!.id);
			}
		}
		return ids;
	})();

	function slotWrapperClass(slot: GridSlot, slotType: 'mainhand' | 'basic' | 'extra' | 'main' | 'friend' | 'sub' | 'sub_aura') {
		const isDuplicate = slot?.id ? duplicateWeaponIds.has(slot.id) : false;
		const base = 'rounded-lg border p-2 sm:p-3 transition-colors';
		if (slotType === 'mainhand') return `${base} border-primary/25 bg-primary/5`;
		if (slotType === 'extra') return `${base} border-secondary/25 bg-secondary/5`;
		if (slotType === 'friend' || slotType === 'sub_aura') return `${base} border-base-300 bg-base-100`;
		if (isDuplicate) return `${base} border-error/30 bg-error/5`;
		return `${base} border-base-200 bg-base-100`;
	}

	function selectedWeaponLabel(slot: GridSlot) {
		if (!slot) return 'Empty';
		const weapon = weaponPool.find((item) => item.id === slot.id);
		return weapon ? `${weapon.name} (${slot.stars}★)` : `Weapon #${slot.id} (${slot.stars}★)`;
	}

	function selectedSummonLabel(slot: GridSlot) {
		if (!slot) return 'Empty';
		const summon = summonPool.find((item) => item.id === slot.id);
		return summon ? `${summon.name} (${slot.stars}★)` : `Summon #${slot.id} (${slot.stars}★)`;
	}

	function selectedWeaponCopySummary(slot: GridSlot) {
		if (!slot) return 'Empty';
		const weapon = weaponPool.find((item) => item.id === slot.id);
		const matchingCopies = weapon?.copies.filter((item) => slot.copyId ? item.id === slot.copyId : item.stars === slot.stars) ?? [];
		const copy = matchingCopies[0];
		if (!copy) return `${slot.stars} stars`;
		const details = [
			`${copy.stars} stars`,
			copy.transcendenceLevel ? `trans ${copy.transcendenceLevel}` : '',
			copy.quantity ? `${copy.quantity} copy${copy.quantity === 1 ? '' : 'ies'}` : 'copy tracked',
			copy.awakeningType && copy.awakeningType !== 'None' ? `${copy.awakeningType} awakening ${copy.awakeningLevel ?? 0}` : '',
			slot.keySkill2 ? `key 2: ${slot.keySkill2}` : '',
			slot.keySkill3 ? `key 3: ${slot.keySkill3}` : ''
		].filter(Boolean).join(' · ');
		if (matchingCopies.length > 1) return `Multiple matching copies · Copy info may vary · ${details}`;
		return details;
	}

	function selectedWeaponValue(slot: GridSlot) {
		if (!slot) return null;
		if (slot.copyId) return `${slot.id}-${slot.copyId}`;
		const weapon = weaponPool.find((item) => item.id === slot.id);
		const copy = weapon?.copies.find((item) => item.stars === slot.stars && (slot.transcendenceLevel ?? 0) === (item.transcendenceLevel ?? 0));
		return copy ? `${slot.id}-${copy.id}` : null;
	}

	function selectedSummonValue(slot: GridSlot) {
		if (!slot) return null;
		if (slot.copyId) return `${slot.id}-${slot.copyId}`;
		const summon = summonPool.find((item) => item.id === slot.id);
		const copy = summon?.copies.find((item) => item.stars === slot.stars && (slot.transcendenceLevel ?? 0) === (item.transcendenceLevel ?? 0));
		return copy ? `${slot.id}-${copy.id}` : null;
	}

	function showsStructuredKeys(slot: GridSlot) {
		if (!slot) return false;
		const weapon = weaponPool.find((item) => item.id === slot.id);
		return /dark opus|draconic/i.test(weapon?.name ?? '');
	}

	async function updateWeaponKey(slotType: WeaponSlotType, slotIndex: number) {
		const slot = gridState.weapons[slotType][slotIndex];
		if (!slot) return;
		await updateWeaponSlot(slotType, slotIndex, { ...slot }, { ...slot });
	}

	function weaponControlId(slotType: WeaponSlotType, slotIndex: number) {
		if (slotType === 'mainhand') return 'weapon-mainhand';
		return `weapon-${slotType}-${slotIndex}`;
	}

	function focusWeaponSlot(slotType: WeaponSlotType, slotIndex: number) {
		const id = weaponControlId(slotType, slotIndex);
		document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
		document.getElementById(id)?.focus({ preventScroll: true });
	}

	function visualWeaponSlotClass(slotType: WeaponSlotType) {
		const base = 'min-h-20 rounded-lg border p-2 text-left text-base-content transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
		if (slotType === 'mainhand') return `${base} border-primary/30 bg-primary/5 ring-1 ring-primary/20 hover:bg-primary/10`;
		return `${base} border-base-300 bg-base-200 hover:bg-base-300`;
	}

	function nextEmptyIndex(slots: GridSlot[], slotIndex: number) {
		const after = slots.findIndex((slot, index) => index > slotIndex && !slot);
		if (after !== -1) return after;
		return slots.findIndex((slot, index) => index !== slotIndex && !slot);
	}

	async function clearWeaponSlot(slotType: WeaponSlotType, slotIndex: number) {
		await updateWeaponSlot(slotType, slotIndex, null, gridState.weapons[slotType][slotIndex]);
	}

	async function clearSummonSlot(slotType: SummonSlotType, slotIndex: number) {
		await updateSummonSlot(slotType, slotIndex, null, gridState.summons[slotType][slotIndex]);
	}

	async function copyWeaponToNextEmpty(slotType: WeaponSlotType, slotIndex: number) {
		const slot = gridState.weapons[slotType][slotIndex];
		const targetIndex = nextEmptyIndex(gridState.weapons[slotType], slotIndex);
		if (!slot || targetIndex === -1) return;
		await updateWeaponSlot(slotType, targetIndex, { ...slot }, gridState.weapons[slotType][targetIndex]);
	}

	async function copySummonToNextEmpty(slotType: SummonSlotType, slotIndex: number) {
		const slot = gridState.summons[slotType][slotIndex];
		const targetIndex = nextEmptyIndex(gridState.summons[slotType], slotIndex);
		if (!slot || targetIndex === -1) return;
		await updateSummonSlot(slotType, targetIndex, { ...slot }, gridState.summons[slotType][targetIndex]);
	}

	async function swapWeaponSlot(slotType: WeaponSlotType, slotIndex: number, direction: 1 | -1) {
		const targetIndex = slotIndex + direction;
		const slots = gridState.weapons[slotType];
		if (targetIndex < 0 || targetIndex >= slots.length) return;
		const current = slots[slotIndex];
		const target = slots[targetIndex];
		if (await updateWeaponSlot(slotType, targetIndex, current ? { ...current } : null, target)) {
			await updateWeaponSlot(slotType, slotIndex, target ? { ...target } : null, current);
		}
	}

	async function swapSummonSlot(slotType: SummonSlotType, slotIndex: number, direction: 1 | -1) {
		const targetIndex = slotIndex + direction;
		const slots = gridState.summons[slotType];
		if (targetIndex < 0 || targetIndex >= slots.length) return;
		const current = slots[slotIndex];
		const target = slots[targetIndex];
		if (await updateSummonSlot(slotType, targetIndex, current ? { ...current } : null, target)) {
			await updateSummonSlot(slotType, slotIndex, target ? { ...target } : null, current);
		}
	}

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

	// Track 3 Simulator UI State
	let ownedDamascus = 0;
	let ownedGoldBricks = 0;
	let ownedSunlightStones = 0;
	let showSimulator = false;

	let virtualUpgrades: Record<string, {
		targetStars: number;
		targetTransLevel: number;
		keySkill2: string;
		keySkill3: string;
		bindCopy: boolean;
	}> = {};

	function initVirtualUpgrades() {
		const newUpgrades: typeof virtualUpgrades = {};

		const allWeaponSlots = [
			...gridState.weapons.mainhand.map((s, idx) => ({ slotType: 'mainhand', slotIndex: idx, slot: s })),
			...gridState.weapons.basic.map((s, idx) => ({ slotType: 'basic', slotIndex: idx, slot: s })),
			...gridState.weapons.extra.map((s, idx) => ({ slotType: 'extra', slotIndex: idx, slot: s }))
		];

		const allSummonSlots = [
			...gridState.summons.main.map((s, idx) => ({ slotType: 'main', slotIndex: idx, slot: s })),
			...gridState.summons.friend.map((s, idx) => ({ slotType: 'friend', slotIndex: idx, slot: s })),
			...gridState.summons.sub.map((s, idx) => ({ slotType: 'sub', slotIndex: idx, slot: s })),
			...gridState.summons.sub_aura.map((s, idx) => ({ slotType: 'sub_aura', slotIndex: idx, slot: s }))
		];

		for (const entry of allWeaponSlots) {
			if (!entry.slot) continue;
			const key = `${entry.slotType}-${entry.slotIndex}`;
			newUpgrades[key] = {
				targetStars: entry.slot.stars,
				targetTransLevel: entry.slot.transcendenceLevel ?? 0,
				keySkill2: entry.slot.keySkill2 ?? '',
				keySkill3: entry.slot.keySkill3 ?? '',
				bindCopy: Boolean(entry.slot.copyId)
			};
		}

		for (const entry of allSummonSlots) {
			if (!entry.slot) continue;
			const key = `${entry.slotType}-${entry.slotIndex}`;
			newUpgrades[key] = {
				targetStars: entry.slot.stars,
				targetTransLevel: entry.slot.transcendenceLevel ?? 0,
				keySkill2: '',
				keySkill3: '',
				bindCopy: Boolean(entry.slot.copyId)
			};
		}

		virtualUpgrades = newUpgrades;
	}

	function buildSimulatorGridPayload(): ExportGridLike {
		const weapons: ExportGridLike['weapons'] = {
			mainhand: gridState.weapons.mainhand.map((slot, idx) => {
				if (!slot) return { slot_index: idx };
				const wep = weaponPool.find(w => w.id === slot.id);
				return {
					slot_index: idx,
					stars: slot.stars,
					transcendence_level: slot.transcendenceLevel,
					weapon_copy_id: slot.copyId,
					key_skill_2: slot.keySkill2,
					key_skill_3: slot.keySkill3,
					weapon: wep ? { id: wep.id, name: wep.name, element: wep.element, series: wep.series } : null
				};
			}),
			basic: gridState.weapons.basic.map((slot, idx) => {
				if (!slot) return { slot_index: idx };
				const wep = weaponPool.find(w => w.id === slot.id);
				return {
					slot_index: idx,
					stars: slot.stars,
					transcendence_level: slot.transcendenceLevel,
					weapon_copy_id: slot.copyId,
					key_skill_2: slot.keySkill2,
					key_skill_3: slot.keySkill3,
					weapon: wep ? { id: wep.id, name: wep.name, element: wep.element, series: wep.series } : null
				};
			}),
			extra: gridState.weapons.extra.map((slot, idx) => {
				if (!slot) return { slot_index: idx };
				const wep = weaponPool.find(w => w.id === slot.id);
				return {
					slot_index: idx,
					stars: slot.stars,
					transcendence_level: slot.transcendenceLevel,
					weapon_copy_id: slot.copyId,
					key_skill_2: slot.keySkill2,
					key_skill_3: slot.keySkill3,
					weapon: wep ? { id: wep.id, name: wep.name, element: wep.element, series: wep.series } : null
				};
			})
		};

		const summons: ExportGridLike['summons'] = {
			main: gridState.summons.main.map((slot, idx) => {
				if (!slot) return { slot_index: idx };
				const sum = summonPool.find(s => s.id === slot.id);
				return {
					slot_index: idx,
					stars: slot.stars,
					transcendence_level: slot.transcendenceLevel,
					summon_copy_id: slot.copyId,
					summon: sum ? { id: sum.id, name: sum.name, element: sum.element, series: sum.series } : null
				};
			}),
			friend: gridState.summons.friend.map((slot, idx) => {
				if (!slot) return { slot_index: idx };
				const sum = summonPool.find(s => s.id === slot.id);
				return {
					slot_index: idx,
					stars: slot.stars,
					transcendence_level: slot.transcendenceLevel,
					summon_copy_id: slot.copyId,
					summon: sum ? { id: sum.id, name: sum.name, element: sum.element, series: sum.series } : null
				};
			}),
			sub: gridState.summons.sub.map((slot, idx) => {
				if (!slot) return { slot_index: idx };
				const sum = summonPool.find(s => s.id === slot.id);
				return {
					slot_index: idx,
					stars: slot.stars,
					transcendence_level: slot.transcendenceLevel,
					summon_copy_id: slot.copyId,
					summon: sum ? { id: sum.id, name: sum.name, element: sum.element, series: sum.series } : null
				};
			}),
			sub_aura: gridState.summons.sub_aura.map((slot, idx) => {
				if (!slot) return { slot_index: idx };
				const sum = summonPool.find(s => s.id === slot.id);
				return {
					slot_index: idx,
					stars: slot.stars,
					transcendence_level: slot.transcendenceLevel,
					summon_copy_id: slot.copyId,
					summon: sum ? { id: sum.id, name: sum.name, element: sum.element, series: sum.series } : null
				};
			})
		};

		return {
			element,
			weapons,
			summons
		};
	}

	$: simulatedImpact = (() => {
		if (!currentGrid) return null;

		const upgradesPayload: VirtualUpgrade[] = Object.entries(virtualUpgrades).map(([key, up]) => {
			const [slotType, slotIndexStr] = key.split('-');
			const slot_index = Number(slotIndexStr);
			return {
				slotType: slotType as any,
				slot_index,
				targetStars: up.targetStars,
				targetTransLevel: up.targetTransLevel,
				key_skill_2: up.keySkill2 || null,
				key_skill_3: up.keySkill3 || null,
				bindCopy: up.bindCopy
			};
		});

		const payloadGrid = buildSimulatorGridPayload();
		const teamPayload = { element };

		return simulateInvestment(teamPayload, payloadGrid, upgradesPayload, sieteRaidProfile);
	})();
</script>

<svelte:head>
	<title>{$page.params.element || 'Element'} Grid | Mikhagbf</title>
	<meta
		name="description"
		content="Build your {$page.params.element || 'element'} weapon grid with Highlander and cap analysis."
	/>
</svelte:head>

<div class="space-y-6">

	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Grids', href: '/grids' }, { label: element }]} />
	<ElementSwitcher active={element as 'Fire' | 'Water' | 'Earth' | 'Wind' | 'Light' | 'Dark'} hrefForElement={(nextElement) => `/grids/${nextElement}${selectedGridId ? `?grid_id=${selectedGridId}` : ''}`} />
	<MutationStatus state={mutationState} message={mutationMessage} />
	<PageHeader
		title="{element} Grids"
		description={currentGrid?.name ?? `No ${element} grid selected`}
	>
		<div slot="metadata" class="flex flex-wrap items-center gap-2">
			{#if !currentGrid}
				<span class="badge badge-neutral badge-sm bg-base-200 border-base-300 font-medium">Empty Grid</span>
			{:else if highlanderEnabled}
				{#if hlState.ready}
					<span class="badge badge-success badge-sm font-bold">Highlander OK</span>
				{:else}
					<span class="badge badge-error badge-sm font-bold">Highlander Error</span>
				{/if}
			{/if}
			<span class="badge badge-outline badge-sm font-medium border-base-300 bg-base-100">Weapons {totalWeaponCount}/13</span>
			<span class="badge badge-outline badge-sm font-medium border-base-300 bg-base-100">Summons {totalSummonCount}/8</span>
		</div>
		<button slot="actions" on:click={exportRoster} class="btn btn-neutral min-h-11 sm:w-auto font-bold" aria-label={`Export ${element} grid roster JSON`}>
			Export JSON
		</button>
	</PageHeader>

	<div class="card bg-base-100 border border-base-200 shadow-sm">
		<div class="card-body p-3 sm:p-4">
			<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
				<div class="sm:col-span-2 lg:col-span-1">
					<label for="grid-selector" class="block text-[10px] font-bold uppercase tracking-wider text-base-content/40 mb-1">Selected Grid</label>
					<select id="grid-selector" value={selectedGridId ?? ''} on:change={handleGridChange} class="select select-bordered select-sm w-full h-10 sm:h-8">
						{#each gridList as grid (grid.id)}
							<option value={grid.id}>{grid.name}</option>
						{/each}
					</select>
				</div>
				<div class="sm:col-span-2 lg:col-span-1">
					<label for="grid-name" class="block text-[10px] font-bold uppercase tracking-wider text-base-content/40 mb-1">Grid name</label>
					<input id="grid-name" bind:value={gridName} disabled={!currentGrid} class="input input-bordered input-sm w-full h-10 sm:h-8" />
				</div>
				<div class="sm:col-span-2 lg:col-span-1">
					<label for="grid-category" class="block text-[10px] font-bold uppercase tracking-wider text-base-content/40 mb-1">Grid category</label>
					<input id="grid-category" bind:value={gridCategory} disabled={!currentGrid} placeholder="FA, M3, Burst" aria-describedby="grid-category-help" class="input input-bordered input-sm w-full h-10 sm:h-8" />
					<p id="grid-category-help" class="sr-only">Optional short label such as Full Auto, M3, or Burst.</p>
				</div>
				<div class="flex gap-2 lg:col-span-1">
					<button on:click={saveGridMeta} disabled={!currentGrid || savingMeta} class="btn btn-primary btn-sm min-h-10 flex-1 font-bold sm:h-8" aria-label="Save grid name and category">
						{savingMeta ? 'Saving' : 'Save'}
					</button>
					<button on:click={createGrid} class="btn btn-outline btn-sm min-h-10 flex-1 font-bold sm:h-8" aria-label={`Create new ${element} grid`}>
						New
					</button>
				</div>
				<button on:click={openDeleteDialog} disabled={!currentGrid || deleting} class="btn btn-error btn-outline btn-sm min-h-10 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 lg:col-span-1 sm:h-8" aria-label={`Review delete safety for selected ${element} grid`}>
					{deleting ? 'Deleting' : 'Delete'}
				</button>
			</div>
			{#if gridList.length === 0}
				<p class="text-xs text-base-content/40 mt-2 italic px-1">Create a {element} grid before assigning slots.</p>
			{/if}
		</div>
	</div>

	{#if actionError}
		<div class="alert alert-error text-sm p-3 shadow-sm flex justify-between items-center" role="alert">
			<span>{actionError}</span>
			<button on:click={() => actionError = null} class="btn btn-ghost btn-xs btn-circle" aria-label="Dismiss grid error">&times;</button>
		</div>
	{/if}

	<dialog bind:this={deleteDialog} class="modal" aria-labelledby="delete-grid-title" aria-describedby="delete-grid-description">
		<div class="modal-box max-w-lg border border-base-300 bg-base-100 text-base-content">
			<h2 id="delete-grid-title" class="text-lg font-bold">Delete {currentGrid?.name ?? 'grid'}?</h2>
			<p id="delete-grid-description" class="mt-2 text-sm text-base-content/70">
				This checks whether teams still link to the selected grid before any delete request is sent.
			</p>

			{#if loadingLinkedTeams}
				<div class="mt-4 flex items-center gap-3 text-sm" role="status">
					<span class="loading loading-spinner loading-sm"></span>
					<span>Checking linked teams...</span>
				</div>
			{:else if deleteModalError || linkedTeams.length > 0}
				<div class="alert alert-warning mt-4 items-start text-sm" role="alert">
					<div>
						{#if linkedTeams.length > 0}
							<p class="font-bold">Deletion blocked because this grid is linked to teams.</p>
							<p>Unlink or move these teams before deleting the grid:</p>
							<ul class="mt-2 list-disc space-y-1 pl-5">
								{#each linkedTeams as team (team.id)}
									<li>{team.name} <span class="badge badge-outline badge-sm">{team.type}</span></li>
								{/each}
							</ul>
						{:else}
							<p class="font-bold">Grid could not be deleted.</p>
						{/if}
						{#if deleteModalError}
							<p class="mt-2">{deleteModalError}</p>
						{/if}
					</div>
				</div>
			{:else}
				<div class="alert alert-warning mt-4 items-start text-sm" role="alert">
					<div>
						<p class="font-bold">No linked teams were found.</p>
						<p>Deleting this grid will remove its weapon and summon slot assignments.</p>
					</div>
				</div>
			{/if}

			<div class="modal-action">
				<form method="dialog">
					<button class="btn btn-outline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">Cancel</button>
				</form>
				<button
					on:click={deleteGrid}
					disabled={loadingLinkedTeams || linkedTeams.length > 0 || deleting}
					class="btn btn-error focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
					aria-label={`Confirm delete ${currentGrid?.name ?? 'selected grid'}`}
				>
					{deleting ? 'Deleting' : 'Delete grid'}
				</button>
			</div>
		</div>
		<form method="dialog" class="modal-backdrop">
			<button aria-label="Close delete grid dialog">close</button>
		</form>
	</dialog>

	{#if currentGrid}
		<div class="card bg-base-100 border border-base-200 shadow-sm mt-3" id="readiness-checklist-card">
			<div class="card-body p-3 sm:p-4">
				<h3 class="text-sm font-bold uppercase tracking-wider text-base-content/70 flex items-center gap-2">
					<span>📊 Grid Readiness Checklist</span>
				</h3>
				<p class="text-[11px] text-base-content/65 leading-relaxed mb-2">
					Advisory checks for key grid components. This is not a strict damage calculation.
				</p>
				<div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
					{#each currentChecklist as item (item.check)}
						<div class="flex flex-col gap-0.5 border-b border-base-200/50 pb-2.5 last:border-0 last:pb-0">
							<div class="flex items-center justify-between">
								<span class="font-medium text-base-content/85">{item.check}</span>
								<span class="badge badge-xs font-bold shrink-0 {
									item.status === 'ok' ? 'badge-success text-[9px]' :
									item.status === 'info' ? 'badge-info text-[9px]' :
									item.status === 'warning' ? 'badge-warning text-[9px]' :
									'badge-error text-[9px]'
								}">
									{item.status.toUpperCase()}
								</span>
							</div>
							{#if item.status !== 'ok'}
								<p class="text-[10px] text-base-content/55 leading-normal pl-0.5 mt-0.5">{item.message}</p>
							{/if}
						</div>
					{/each}
				</div>
			</div>
		</div>

		<div class="card bg-base-100 border border-base-200 shadow-sm mt-3" id="highlander-config-card">
			<div class="card-body p-3 sm:p-4">
				<h3 class="text-sm font-bold uppercase tracking-wider text-base-content/40 mb-2">Highlander Configuration</h3>
				<div class="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
					<label class="label cursor-pointer gap-2 py-0">
						<input type="checkbox" bind:checked={highlanderEnabled} class="checkbox checkbox-primary checkbox-sm h-6 w-6" aria-label="Enable Highlander checking for this grid" />
						<span class="label-text font-bold text-sm">Enable Highlander Checking</span>
					</label>
					{#if highlanderEnabled}
						<div class="flex-1 w-full sm:w-auto">
							<input
								type="text"
								bind:value={highlanderReason}
								placeholder="Reason (e.g., Caim backline, Gilgamesh passive)"
								class="input input-bordered input-sm w-full h-10 sm:h-8"
								aria-label="Highlander activation reason"
							/>
						</div>
					{/if}
				</div>

				{#if highlanderEnabled}
					<div class="mt-3 space-y-2">
						{#if hlState.duplicates.length > 0}
							<div class="alert alert-warning py-2 px-3 text-xs shadow-sm flex items-start gap-2" role="alert">
								<svg xmlns="http://www.w3.org/2000/svg" class="stroke-current shrink-0 h-4 w-4 mt-0.5" fill="none" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
								</svg>
								<div>
									<p class="font-bold">Duplicate weapon names in grid:</p>
									<p>Repeated weapons: <span class="font-mono">{hlState.duplicates.join(', ')}</span>. Mainhand slot is ignored.</p>
								</div>
							</div>
						{/if}

						{#if hlState.ineligible.length > 0}
							<div class="alert alert-warning py-2 px-3 text-xs shadow-sm flex items-start gap-2" role="alert">
								<svg xmlns="http://www.w3.org/2000/svg" class="stroke-current shrink-0 h-4 w-4 mt-0.5" fill="none" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
								</svg>
								<div>
									<p class="font-bold">Ineligible Highlander weapons in grid:</p>
									<p>The following weapons cannot be used in a Highlander grid: <span class="font-mono">{hlState.ineligible.map(w => w.name).join(', ')}</span>.</p>
								</div>
							</div>
						{/if}

						{#if hlState.ready}
							<div class="alert alert-success py-2 px-3 text-xs shadow-sm flex items-center gap-2" role="status">
								<svg xmlns="http://www.w3.org/2000/svg" class="stroke-current shrink-0 h-4 w-4" fill="none" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
								</svg>
								<span class="font-bold">Grid matches all Highlander requirements (unique names and eligible weapons).</span>
							</div>
						{/if}
					</div>
				{/if}
			</div>
		</div>

		<!-- Damascus & Gold Brick Investment Simulator -->
		<div class="card bg-base-100 border border-base-200 shadow-sm mt-3" id="brick-simulator-card">
			<div class="card-body p-3 sm:p-4">
				<div class="flex items-center justify-between gap-3 cursor-pointer" on:click={() => showSimulator = !showSimulator} on:keydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showSimulator = !showSimulator; } }} tabindex="0" role="button" aria-expanded={showSimulator}>
					<h3 class="text-sm font-bold uppercase tracking-wider text-base-content/70 flex items-center gap-2">
						<span>💎 Damascus & Gold Brick Investment Simulator</span>
						{#if showSimulator}
							<span class="badge badge-sm badge-neutral">Active</span>
						{/if}
					</h3>
					<span class="text-xs font-bold text-primary hover:underline select-none">
						{showSimulator ? 'Collapse ▴' : 'Expand Simulator ▾'}
					</span>
				</div>

				{#if showSimulator}
					<div class="mt-4 border-t border-base-200 pt-4 space-y-4">
						<div class="alert alert-info py-2 px-3 text-xs leading-5">
							<p><strong>Sandbox Simulator Mode:</strong> Modify slotted weapon/summon uncaps, pendulum keys, or copy bindings below to dynamically view shifts in rare resource costs and grid diagnostics. Changes are sandboxed and do <strong>not</strong> write to your database.</p>
						</div>

						<!-- Owned resources inputs -->
						<div class="grid grid-cols-1 gap-3 bg-base-200/40 p-3 rounded-lg sm:grid-cols-3">
							<div>
								<label for="sim-owned-damascus" class="block text-[10px] font-bold uppercase tracking-wider text-base-content/60 mb-1">Damascus Bars Owned</label>
								<input id="sim-owned-damascus" type="number" min="0" bind:value={ownedDamascus} class="input input-bordered input-sm w-full h-8" />
							</div>
							<div>
								<label for="sim-owned-bricks" class="block text-[10px] font-bold uppercase tracking-wider text-base-content/60 mb-1">Gold Bricks Owned</label>
								<input id="sim-owned-bricks" type="number" min="0" bind:value={ownedGoldBricks} class="input input-bordered input-sm w-full h-8" />
							</div>
							<div>
								<label for="sim-owned-stones" class="block text-[10px] font-bold uppercase tracking-wider text-base-content/60 mb-1">Sunlight Stones Owned</label>
								<input id="sim-owned-stones" type="number" min="0" bind:value={ownedSunlightStones} class="input input-bordered input-sm w-full h-8" />
							</div>
						</div>

						<!-- Simulation Results Bill -->
						{#if simulatedImpact}
							{@const dmaDeficit = Math.max(0, simulatedImpact.damascusBarsCost - ownedDamascus)}
							{@const brickDeficit = Math.max(0, simulatedImpact.goldBricksCost - ownedGoldBricks)}
							{@const stoneDeficit = Math.max(0, simulatedImpact.sunlightStonesCost - ownedSunlightStones)}
							<div class="grid grid-cols-1 md:grid-cols-2 gap-4 border border-base-200 rounded-lg p-3 bg-base-100">
								<div>
									<h4 class="text-xs font-bold uppercase tracking-wide text-base-content/50 mb-2">Simulated Rare Resource Bill</h4>
									<div class="space-y-2">
										<div class="flex items-center justify-between text-xs">
											<span class="font-medium">Damascus Bars Required:</span>
											<div class="flex items-center gap-1.5">
												<span class="font-bold">{simulatedImpact.damascusBarsCost}</span>
												{#if dmaDeficit > 0}
													<span class="badge badge-xs badge-error font-bold">- {dmaDeficit} deficit</span>
												{:else}
													<span class="badge badge-xs badge-success font-semibold">OK</span>
												{/if}
											</div>
										</div>
										<div class="flex items-center justify-between text-xs">
											<span class="font-medium">Gold Bricks Required:</span>
											<div class="flex items-center gap-1.5">
												<span class="font-bold">{simulatedImpact.goldBricksCost}</span>
												{#if brickDeficit > 0}
													<span class="badge badge-xs badge-error font-bold">- {brickDeficit} deficit</span>
												{:else}
													<span class="badge badge-xs badge-success font-semibold">OK</span>
												{/if}
											</div>
										</div>
										<div class="flex items-center justify-between text-xs">
											<span class="font-medium">Sunlight Stones Required:</span>
											<div class="flex items-center gap-1.5">
												<span class="font-bold">{simulatedImpact.sunlightStonesCost}</span>
												{#if stoneDeficit > 0}
													<span class="badge badge-xs badge-error font-bold">- {stoneDeficit} deficit</span>
												{:else}
													<span class="badge badge-xs badge-success font-semibold">OK</span>
												{/if}
											</div>
										</div>
									</div>
								</div>

								<div class="border-l border-base-200 pl-0 md:pl-4">
									<h4 class="text-xs font-bold uppercase tracking-wide text-base-content/50 mb-2">Grid Diagnostic Shift</h4>
									<div class="flex items-center justify-between gap-2 text-xs">
										<span class="font-medium">Readiness Status Shift:</span>
										{#if simulatedImpact.readinessShift === 'UNRESTRICTED'}
											<span class="badge badge-success font-bold text-xs uppercase tracking-wide py-2">UNRESTRICTED (Valid Grid!)</span>
										{:else if simulatedImpact.readinessShift === 'IMPROVED'}
											<span class="badge badge-success badge-outline font-bold text-xs py-2">IMPROVED</span>
										{:else if simulatedImpact.readinessShift === 'DEGRADED'}
											<span class="badge badge-error font-bold text-xs py-2">DEGRADED</span>
										{:else}
											<span class="badge badge-ghost font-medium text-xs py-2">NO CHANGE</span>
										{/if}
									</div>
									<div class="mt-3 grid grid-cols-2 gap-2 text-[10px] uppercase font-bold text-base-content/50">
										<div class="bg-base-200/30 p-1.5 rounded text-center">
											<p>Original</p>
											<p class="text-xs text-base-content font-bold mt-0.5">{simulatedImpact.beforeDiagnostics.diagnostics.length} issues</p>
										</div>
										<div class="bg-base-200/30 p-1.5 rounded text-center">
											<p>Simulated</p>
											<p class="text-xs text-base-content font-bold mt-0.5">{simulatedImpact.afterDiagnostics.diagnostics.length} issues</p>
										</div>
									</div>
								</div>
							</div>
						{/if}

						<!-- List of virtual upgrades modifiers for slotted items -->
						<div class="space-y-3">
							<h4 class="text-xs font-bold uppercase tracking-wide text-base-content/50">Adjust Slot Configurations</h4>
							<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-96 overflow-y-auto pr-1">
								<!-- Slotted Weapons modifiers -->
								{#each [
									...gridState.weapons.mainhand.map((s, idx) => ({ slotType: 'mainhand', slotIndex: idx, slot: s, label: 'Mainhand' })),
									...gridState.weapons.basic.map((s, idx) => ({ slotType: 'basic', slotIndex: idx, slot: s, label: `Basic ${idx + 1}` })),
									...gridState.weapons.extra.map((s, idx) => ({ slotType: 'extra', slotIndex: idx, slot: s, label: `Extra ${idx + 1}` }))
								] as entry}
									{@const key = `${entry.slotType}-${entry.slotIndex}`}
									{@const weapon = weaponPool.find(w => w.id === entry.slot?.id)}
									{#if entry.slot && weapon}
										<div class="border border-base-200 rounded-lg p-2.5 bg-base-200/20 text-xs">
											<div class="flex items-center justify-between gap-2 mb-2 font-bold">
												<span class="truncate">{entry.label} - {weapon.name}</span>
												<span class="badge badge-xs badge-neutral shrink-0">{weapon.series}</span>
											</div>
											{#if virtualUpgrades[key]}
												<div class="space-y-2">
													<div class="grid grid-cols-2 gap-2">
														<div>
															<label class="block text-[9px] uppercase font-bold text-base-content/50 mb-0.5" for="sim-{key}-stars">Stars</label>
															<select id="sim-{key}-stars" bind:value={virtualUpgrades[key].targetStars} class="select select-bordered select-xs w-full">
																<option value={0}>0★</option>
																<option value={1}>1★</option>
																<option value={2}>2★</option>
																<option value={3}>3★</option>
																<option value={4}>4★</option>
																<option value={5}>5★</option>
															</select>
														</div>
														<div>
															<label class="block text-[9px] uppercase font-bold text-base-content/50 mb-0.5" for="sim-{key}-trans">Trans. Lvl</label>
															<select id="sim-{key}-trans" bind:value={virtualUpgrades[key].targetTransLevel} disabled={weapon.series !== 'Dark Opus'} class="select select-bordered select-xs w-full">
																<option value={0}>Lvl 0</option>
																<option value={1}>Lvl 1</option>
																<option value={2}>Lvl 2</option>
																<option value={3}>Lvl 3</option>
																<option value={4}>Lvl 4</option>
																<option value={5}>Lvl 5</option>
															</select>
														</div>
													</div>
													{#if weapon.series === 'Dark Opus'}
														<div class="grid grid-cols-2 gap-2">
															<div>
																<label class="block text-[9px] uppercase font-bold text-base-content/50 mb-0.5" for="sim-{key}-key2">Key 2</label>
																<input id="sim-{key}-key2" bind:value={virtualUpgrades[key].keySkill2} class="input input-bordered input-xs w-full" placeholder="e.g. Skill Cap" />
															</div>
															<div>
																<label class="block text-[9px] uppercase font-bold text-base-content/50 mb-0.5" for="sim-{key}-key3">Key 3</label>
																<input id="sim-{key}-key3" bind:value={virtualUpgrades[key].keySkill3} class="input input-bordered input-xs w-full" placeholder="e.g. Stamina" />
															</div>
														</div>
													{/if}
													<label class="label cursor-pointer gap-2 py-0 justify-start mt-1">
														<input type="checkbox" bind:checked={virtualUpgrades[key].bindCopy} class="checkbox checkbox-xs checkbox-primary" aria-label={`Virtually bind copy for ${entry.label}`} />
														<span class="label-text text-[11px] font-semibold">Bind Copy (Mock Copy)</span>
													</label>
												</div>
											{/if}
										</div>
									{/if}
								{/each}

								<!-- Slotted Summons modifiers -->
								{#each [
									...gridState.summons.main.map((s, idx) => ({ slotType: 'main', slotIndex: idx, slot: s, label: 'Main' })),
									...gridState.summons.friend.map((s, idx) => ({ slotType: 'friend', slotIndex: idx, slot: s, label: 'Friend' })),
									...gridState.summons.sub.map((s, idx) => ({ slotType: 'sub', slotIndex: idx, slot: s, label: `Sub ${idx + 1}` })),
									...gridState.summons.sub_aura.map((s, idx) => ({ slotType: 'sub_aura', slotIndex: idx, slot: s, label: `Sub Aura ${idx + 1}` }))
								] as entry}
									{@const key = `${entry.slotType}-${entry.slotIndex}`}
									{@const summon = summonPool.find(s => s.id === entry.slot?.id)}
									{#if entry.slot && summon}
										<div class="border border-base-200 rounded-lg p-2.5 bg-base-200/20 text-xs">
											<div class="flex items-center justify-between gap-2 mb-2 font-bold">
												<span class="truncate">{entry.label} - {summon.name}</span>
												<span class="badge badge-xs badge-neutral shrink-0">{summon.series}</span>
											</div>
											{#if virtualUpgrades[key]}
												<div class="space-y-2">
													<div class="grid grid-cols-2 gap-2">
														<div>
															<label class="block text-[9px] uppercase font-bold text-base-content/50 mb-0.5" for="sim-{key}-stars">Stars</label>
															<select id="sim-{key}-stars" bind:value={virtualUpgrades[key].targetStars} class="select select-bordered select-xs w-full">
																<option value={0}>0★</option>
																<option value={1}>1★</option>
																<option value={2}>2★</option>
																<option value={3}>3★</option>
																<option value={4}>4★</option>
																<option value={5}>5★</option>
															</select>
														</div>
														<div>
															<label class="block text-[9px] uppercase font-bold text-base-content/50 mb-0.5" for="sim-{key}-trans">Trans. Lvl</label>
															<select id="sim-{key}-trans" bind:value={virtualUpgrades[key].targetTransLevel} class="select select-bordered select-xs w-full">
																<option value={0}>Lvl 0</option>
																<option value={1}>Lvl 1</option>
																<option value={2}>Lvl 2</option>
																<option value={3}>Lvl 3</option>
																<option value={4}>Lvl 4</option>
																<option value={5}>Lvl 5</option>
															</select>
														</div>
													</div>
													<label class="label cursor-pointer gap-2 py-0 justify-start mt-1">
														<input type="checkbox" bind:checked={virtualUpgrades[key].bindCopy} class="checkbox checkbox-xs checkbox-primary" aria-label={`Virtually bind copy for ${entry.label}`} />
														<span class="label-text text-[11px] font-semibold">Bind Copy (Mock Copy)</span>
													</label>
												</div>
											{/if}
										</div>
									{/if}
								{/each}
							</div>
						</div>
					</div>
				{/if}
			</div>
		</div>
	{/if}

	{#if loading}
		<div class="grid grid-cols-1 gap-6 xl:grid-cols-2" aria-label="Loading grid builder">
			{#each Array(2) as _, index (index)}
				<div class="card bg-base-100 border border-base-200 shadow-sm">
					<div class="card-body gap-4 p-4 sm:p-6">
						<div class="skeleton h-6 w-28"></div>
						<div class="grid gap-3 sm:grid-cols-2">
							<div class="skeleton h-16"></div>
							<div class="skeleton h-16"></div>
							<div class="skeleton h-16"></div>
							<div class="skeleton h-16"></div>
						</div>
					</div>
				</div>
			{/each}
		</div>
	{:else if error}
		<div class="alert alert-error items-start shadow-sm" role="alert">
			<div>
				<p class="font-bold">Grid data could not load.</p>
				<p class="text-sm">{error}</p>
			</div>
			<div class="flex gap-2">
				<button class="btn btn-outline btn-sm" on:click={() => loadData(element, selectedGridId)}>Retry</button>
				<a class="btn btn-ghost btn-sm" href="/grids">All grids</a>
			</div>
		</div>
	{:else if !currentGrid}
		<EmptyState
			title="No {element} grid selected."
			description="Create a grid before assigning weapon and summon slots."
		>
			<button slot="action" class="btn btn-primary btn-sm mt-2 min-h-10 font-bold" on:click={createGrid}>Create {element} grid</button>
		</EmptyState>
	{:else}
		<div class="card bg-base-100 border border-base-200 shadow-sm">
			<div class="card-body p-3 sm:p-5">
				<div class="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
					<div>
						<h2 class="text-base font-bold text-base-content">Weapon Summary</h2>
						<p class="text-xs text-base-content/60">Click a slot to jump to its detailed editor.</p>
					</div>
					<span class="badge badge-outline border-base-300 bg-base-100">{totalWeaponCount}/13 filled</span>
				</div>
				<div class="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3" aria-label={`${element} weapon summary`}>
					{#each visualWeaponSlots as item (item.label)}
						<button
							type="button"
							on:click={() => focusWeaponSlot(item.slotType, item.slotIndex)}
							class={visualWeaponSlotClass(item.slotType)}
							aria-label={`Jump to ${item.label} weapon slot, ${selectedWeaponLabel(item.slot)}`}
						>
							<span class="badge badge-sm {item.slotType === 'mainhand' ? 'badge-primary' : item.slotType === 'extra' ? 'badge-secondary' : 'badge-neutral'}">{item.label}</span>
							{#if item.slotType === 'mainhand'}
								<span class="mt-1 block text-[11px] font-bold uppercase tracking-wide text-primary">MC mainhand slot</span>
							{/if}
							<span class="mt-2 block truncate text-xs font-semibold">{selectedWeaponLabel(item.slot)}</span>
							<span class="mt-1 block line-clamp-2 text-[11px] leading-4 text-base-content/65">{selectedWeaponCopySummary(item.slot)}</span>
						</button>
					{/each}
				</div>
			</div>
		</div>

		<div class="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:gap-8 items-start">
			<!-- Weapons Section -->
			<div class="card bg-base-100 border border-base-200 shadow-sm">
				<div class="card-body p-3 sm:p-6">
					<div class="mb-4 border-b border-base-200 pb-3">
						<div class="flex items-center justify-between gap-3 text-base-content">
							<h2 class="text-lg font-bold">Weapons</h2>
							<span class="text-sm font-semibold text-base-content/60">{totalWeaponCount}/13 filled</span>
						</div>
						<p class="mt-1 text-xs text-base-content/60">Picker lists current-element weapon copies first. Use Clear, Copy, and Swap for faster grid edits.</p>
					</div>
					<div class="space-y-6">
						<div>
							<label for="weapon-mainhand" class="mb-1 flex items-center justify-between gap-3 text-sm font-bold text-base-content/80">
								<span>Mainhand</span>
								<span class="text-xs font-semibold text-base-content/60">{weaponCounts.mainhand}/1</span>
							</label>
							<div class={slotWrapperClass(gridState.weapons.mainhand[0], 'mainhand')}>
								<div class="mb-2 flex items-center justify-between gap-2">
									<p class="truncate text-xs font-medium text-base-content/70">{selectedWeaponLabel(gridState.weapons.mainhand[0])}</p>
									<button class="btn btn-ghost btn-xs min-h-8" disabled={!gridState.weapons.mainhand[0]} on:click={() => clearWeaponSlot('mainhand', 0)}>Clear</button>
								</div>
								<SearchableSelect
									id="weapon-mainhand"
									value={selectedWeaponValue(gridState.weapons.mainhand[0])}
									options={weaponSelectOptions}
									placeholder="Pick mainhand..."
									searchPlaceholder="Search name, element, stars..."
									clearable
									ariaLabel="Mainhand weapon"
									onSelect={(selected) => handleSelectionValue(selected, 'weapon', 'mainhand', 0)}
								/>
								{#if showsStructuredKeys(gridState.weapons.mainhand[0])}
									<div class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
										<input bind:value={gridState.weapons.mainhand[0]!.keySkill2} on:change={() => updateWeaponKey('mainhand', 0)} class="input input-bordered input-xs w-full" placeholder="Opus: Cap Up key" aria-label="Mainhand key skill 2" />
										<input bind:value={gridState.weapons.mainhand[0]!.keySkill3} on:change={() => updateWeaponKey('mainhand', 0)} class="input input-bordered input-xs w-full" placeholder="Opus: Blessing key" aria-label="Mainhand key skill 3" />
									</div>
								{/if}
							</div>
						</div>
						<div>
							<p class="mb-2 flex items-center justify-between gap-3 text-sm font-bold text-base-content/80">
								<span>Basic Slots</span>
								<span class="text-xs font-semibold text-base-content/60">{weaponCounts.basic}/9</span>
							</p>
							<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
								{#each Array(9) as _, i (i)}
									{@const slot = gridState.weapons.basic[i]}
									{@const isDuplicate = Boolean(slot?.id && duplicateWeaponIds.has(slot.id))}
									<div class={slotWrapperClass(gridState.weapons.basic[i], 'basic')}>
										<div class="mb-2 flex items-start justify-between gap-2">
											<div class="min-w-0">
												<label for="weapon-basic-{i}" class="block text-xs font-bold text-base-content/70">Basic {i + 1}</label>
												<p class="truncate text-[11px] text-base-content/55">{selectedWeaponLabel(slot)}</p>
												{#if isDuplicate}
													<p class="mt-1 text-[11px] font-semibold text-error">Duplicate in Highlander pool</p>
												{/if}
											</div>
											<span class="badge badge-xs {slot ? 'badge-neutral' : 'badge-ghost'}">{slot ? `${slot.stars}★` : 'Empty'}</span>
										</div>
										<SearchableSelect
											id="weapon-basic-{i}"
											value={selectedWeaponValue(slot)}
											options={weaponSelectOptions}
											placeholder="Pick weapon copy..."
											searchPlaceholder="Search name, element, stars..."
											clearable
											ariaLabel={`Basic weapon slot ${i + 1}`}
											onSelect={(selected) => handleSelectionValue(selected, 'weapon', 'basic', i)}
										/>
										{#if showsStructuredKeys(slot)}
											<div class="mt-2 grid grid-cols-1 gap-2">
												<input bind:value={slot!.keySkill2} on:change={() => updateWeaponKey('basic', i)} class="input input-bordered input-xs w-full" placeholder="Opus: Cap Up key" aria-label={`Basic weapon slot ${i + 1} key skill 2`} />
												<input bind:value={slot!.keySkill3} on:change={() => updateWeaponKey('basic', i)} class="input input-bordered input-xs w-full" placeholder="Opus: Blessing key" aria-label={`Basic weapon slot ${i + 1} key skill 3`} />
											</div>
										{/if}
										<div class="mt-2 grid grid-cols-4 gap-1">
											<button class="btn btn-ghost btn-xs min-h-8" disabled={!slot} on:click={() => clearWeaponSlot('basic', i)}>Clear</button>
											<button class="btn btn-ghost btn-xs min-h-8" disabled={!slot || nextEmptyIndex(gridState.weapons.basic, i) === -1} on:click={() => copyWeaponToNextEmpty('basic', i)}>Copy</button>
											<button class="btn btn-ghost btn-xs min-h-8" disabled={i === 0} on:click={() => swapWeaponSlot('basic', i, -1)}>Up</button>
											<button class="btn btn-ghost btn-xs min-h-8" disabled={i === gridState.weapons.basic.length - 1} on:click={() => swapWeaponSlot('basic', i, 1)}>Down</button>
										</div>
									</div>
								{/each}
							</div>
						</div>
						<div class="pt-4 border-t border-base-200">
							<p class="mb-2 flex items-center justify-between gap-3 text-sm font-bold text-base-content/80">
								<span>Extra Slots</span>
								<span class="text-xs font-semibold text-base-content/60">{weaponCounts.extra}/3</span>
							</p>
							<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
								{#each Array(3) as _, i (i)}
									{@const slot = gridState.weapons.extra[i]}
									{@const isDuplicate = Boolean(slot?.id && duplicateWeaponIds.has(slot.id))}
									<div class={slotWrapperClass(slot, 'extra')}>
										<div class="mb-2 flex items-start justify-between gap-2">
											<div class="min-w-0">
												<label for="weapon-extra-{i}" class="block text-xs font-bold text-base-content/70">Extra {i + 1}</label>
												<p class="truncate text-[11px] text-base-content/55">{selectedWeaponLabel(slot)}</p>
												{#if isDuplicate}
													<p class="mt-1 text-[11px] font-semibold text-error">Duplicate in Highlander pool</p>
												{/if}
											</div>
											<span class="badge badge-xs {slot ? 'badge-neutral' : 'badge-ghost'}">{slot ? `${slot.stars}★` : 'Empty'}</span>
										</div>
										<SearchableSelect
											id="weapon-extra-{i}"
											value={selectedWeaponValue(slot)}
											options={weaponSelectOptions}
											placeholder="Pick extra weapon..."
											searchPlaceholder="Search name, element, stars..."
											clearable
											ariaLabel={`Extra weapon slot ${i + 1}`}
											onSelect={(selected) => handleSelectionValue(selected, 'weapon', 'extra', i)}
										/>
										{#if showsStructuredKeys(slot)}
											<div class="mt-2 grid grid-cols-1 gap-2">
												<input bind:value={slot!.keySkill2} on:change={() => updateWeaponKey('extra', i)} class="input input-bordered input-xs w-full" placeholder="Opus: Cap Up key" aria-label={`Extra weapon slot ${i + 1} key skill 2`} />
												<input bind:value={slot!.keySkill3} on:change={() => updateWeaponKey('extra', i)} class="input input-bordered input-xs w-full" placeholder="Opus: Blessing key" aria-label={`Extra weapon slot ${i + 1} key skill 3`} />
											</div>
										{/if}
										<div class="mt-2 grid grid-cols-4 gap-1">
											<button class="btn btn-ghost btn-xs min-h-8" disabled={!slot} on:click={() => clearWeaponSlot('extra', i)}>Clear</button>
											<button class="btn btn-ghost btn-xs min-h-8" disabled={!slot || nextEmptyIndex(gridState.weapons.extra, i) === -1} on:click={() => copyWeaponToNextEmpty('extra', i)}>Copy</button>
											<button class="btn btn-ghost btn-xs min-h-8" disabled={i === 0} on:click={() => swapWeaponSlot('extra', i, -1)}>Up</button>
											<button class="btn btn-ghost btn-xs min-h-8" disabled={i === gridState.weapons.extra.length - 1} on:click={() => swapWeaponSlot('extra', i, 1)}>Down</button>
										</div>
									</div>
								{/each}
							</div>
						</div>
					</div>
				</div>
			</div>

			<!-- Summons Section -->
			<div class="card bg-base-100 border border-base-200 shadow-sm">
				<div class="card-body p-3 sm:p-6">
					<div class="mb-4 border-b border-base-200 pb-3">
						<div class="flex items-center justify-between gap-3 text-base-content">
							<h2 class="text-lg font-bold">Summons</h2>
							<span class="text-sm font-semibold text-base-content/60">{totalSummonCount}/8 filled</span>
						</div>
						<p class="mt-1 text-xs text-base-content/60">Main/Friend are single slots. Sub and Aura slots support quick clear, copy, and adjacent swap.</p>
					</div>
					<div class="space-y-6">
						<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
							<div>
								<label for="summon-main" class="mb-1 flex items-center justify-between gap-3 text-sm font-bold text-base-content/80">
									<span>Main</span>
									<span class="text-xs font-semibold text-base-content/60">{summonCounts.main}/1</span>
								</label>
								<div class={slotWrapperClass(gridState.summons.main[0], 'main')}>
									<div class="mb-2 flex items-center justify-between gap-2">
										<p class="truncate text-xs font-medium text-base-content/70">{selectedSummonLabel(gridState.summons.main[0])}</p>
										<button class="btn btn-ghost btn-xs min-h-8" disabled={!gridState.summons.main[0]} on:click={() => clearSummonSlot('main', 0)}>Clear</button>
									</div>
									<SearchableSelect
										id="summon-main"
										value={selectedSummonValue(gridState.summons.main[0])}
										options={summonSelectOptions}
										placeholder="Pick main summon..."
										searchPlaceholder="Search name, element, stars..."
										clearable
										ariaLabel="Main summon"
										onSelect={(selected) => handleSelectionValue(selected, 'summon', 'main', 0)}
									/>
								</div>
							</div>
							<div>
								<label for="summon-friend" class="mb-1 flex items-center justify-between gap-3 text-sm font-bold text-base-content/80">
									<span>Friend</span>
									<span class="text-xs font-semibold text-base-content/60">{summonCounts.friend}/1</span>
								</label>
								<div class={slotWrapperClass(gridState.summons.friend[0], 'friend')}>
									<div class="mb-2 flex items-center justify-between gap-2">
										<p class="truncate text-xs font-medium text-base-content/70">{selectedSummonLabel(gridState.summons.friend[0])}</p>
										<button class="btn btn-ghost btn-xs min-h-8" disabled={!gridState.summons.friend[0]} on:click={() => clearSummonSlot('friend', 0)}>Clear</button>
									</div>
									<SearchableSelect
										id="summon-friend"
										value={selectedSummonValue(gridState.summons.friend[0])}
										options={summonSelectOptions}
										placeholder="Pick friend summon..."
										searchPlaceholder="Search name, element, stars..."
										clearable
										ariaLabel="Friend summon"
										onSelect={(selected) => handleSelectionValue(selected, 'summon', 'friend', 0)}
									/>
								</div>
							</div>
						</div>
					<div>
						<p class="mb-2 flex items-center justify-between gap-3 text-sm font-bold text-base-content/80">
							<span>Sub Slots</span>
							<span class="text-xs font-semibold text-base-content/60">{summonCounts.sub}/4</span>
						</p>
						<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
							{#each Array(4) as _, i (i)}
								{@const slot = gridState.summons.sub[i]}
								<div class={slotWrapperClass(slot, 'sub')}>
									<div class="mb-2 flex items-start justify-between gap-2">
										<div class="min-w-0">
											<label for="summon-sub-{i}" class="block text-xs font-bold text-base-content/70">Sub {i + 1}</label>
											<p class="truncate text-[11px] text-base-content/55">{selectedSummonLabel(slot)}</p>
										</div>
										<span class="badge badge-xs {slot ? 'badge-neutral' : 'badge-ghost'}">{slot ? `${slot.stars}★` : 'Empty'}</span>
									</div>
									<SearchableSelect
										id="summon-sub-{i}"
										value={selectedSummonValue(slot)}
										options={summonSelectOptions}
										placeholder="Pick sub summon..."
										searchPlaceholder="Search name, element, stars..."
										clearable
										ariaLabel={`Sub summon slot ${i + 1}`}
										onSelect={(selected) => handleSelectionValue(selected, 'summon', 'sub', i)}
									/>
									<div class="mt-2 grid grid-cols-4 gap-1">
										<button class="btn btn-ghost btn-xs min-h-8" disabled={!slot} on:click={() => clearSummonSlot('sub', i)}>Clear</button>
										<button class="btn btn-ghost btn-xs min-h-8" disabled={!slot || nextEmptyIndex(gridState.summons.sub, i) === -1} on:click={() => copySummonToNextEmpty('sub', i)}>Copy</button>
										<button class="btn btn-ghost btn-xs min-h-8" disabled={i === 0} on:click={() => swapSummonSlot('sub', i, -1)}>Up</button>
										<button class="btn btn-ghost btn-xs min-h-8" disabled={i === gridState.summons.sub.length - 1} on:click={() => swapSummonSlot('sub', i, 1)}>Down</button>
									</div>
								</div>
							{/each}
						</div>
					</div>
					<div class="pt-4 border-t border-base-200">
						<p class="mb-2 flex items-center justify-between gap-3 text-sm font-bold text-base-content/80">
							<span>Sub Aura</span>
							<span class="text-xs font-semibold text-base-content/60">{summonCounts.subAura}/2</span>
						</p>
						<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
							{#each Array(2) as _, i (i)}
								{@const slot = gridState.summons.sub_aura[i]}
								<div class={slotWrapperClass(slot, 'sub_aura')}>
									<div class="mb-2 flex items-start justify-between gap-2">
										<div class="min-w-0">
											<label for="summon-aura-{i}" class="block text-xs font-bold text-base-content/70">Aura {i + 1}</label>
											<p class="truncate text-[11px] text-base-content/55">{selectedSummonLabel(slot)}</p>
										</div>
										<span class="badge badge-xs {slot ? 'badge-neutral' : 'badge-ghost'}">{slot ? `${slot.stars}★` : 'Empty'}</span>
									</div>
									<SearchableSelect
										id="summon-aura-{i}"
										value={selectedSummonValue(slot)}
										options={summonSelectOptions}
										placeholder="Pick aura summon..."
										searchPlaceholder="Search name, element, stars..."
										clearable
										ariaLabel={`Sub aura slot ${i + 1}`}
										onSelect={(selected) => handleSelectionValue(selected, 'summon', 'sub_aura', i)}
									/>
									<div class="mt-2 grid grid-cols-4 gap-1">
										<button class="btn btn-ghost btn-xs min-h-8" disabled={!slot} on:click={() => clearSummonSlot('sub_aura', i)}>Clear</button>
										<button class="btn btn-ghost btn-xs min-h-8" disabled={!slot || nextEmptyIndex(gridState.summons.sub_aura, i) === -1} on:click={() => copySummonToNextEmpty('sub_aura', i)}>Copy</button>
										<button class="btn btn-ghost btn-xs min-h-8" disabled={i === 0} on:click={() => swapSummonSlot('sub_aura', i, -1)}>Up</button>
										<button class="btn btn-ghost btn-xs min-h-8" disabled={i === gridState.summons.sub_aura.length - 1} on:click={() => swapSummonSlot('sub_aura', i, 1)}>Down</button>
									</div>
								</div>
							{/each}
						</div>
					</div>
				</div>
			</div>
		</div>
		</div>
	{/if}
</div>
