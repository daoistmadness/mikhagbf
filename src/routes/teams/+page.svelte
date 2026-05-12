<script lang="ts">
	import { onMount } from 'svelte';
	import { apiFetch } from '$lib/api';

	const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'];
	const teamTypes = ['FA', 'Manual', 'Burst', 'OTK'];

	type Character = { id: number; name: string; element: string; version: string; isOwned: boolean };
	type GridSummary = { id: number; name: string; element: string; category: string; highlanderReady: boolean; teamCount: number };
	type TeamCharacter = { slotIndex: number; isEssential: boolean; character: Character };
	type Team = {
		id: number;
		name: string;
		element: string;
		type: string;
		mcClass: string;
		mcSkills: string[];
		mcNotes: string;
		mainhandNote: string;
		gridId: number | null;
		notes: string;
		grid: { id: number; name: string; element: string; category: string; highlanderReady: boolean } | null;
		characters: TeamCharacter[];
	};

	let teams: Team[] = [];
	let characters: Character[] = [];
	let grids: GridSummary[] = [];
	let activeElement = 'Earth';
	let expandedIds: number[] = [];
	let loading = true;
	let actionError: string | null = null;
	let saving = false;
	let showCreate = false;

	let form = emptyForm('Earth');

	function emptyForm(element: string) {
		return {
			id: null as number | null,
			name: `${element} FA`,
			element,
			type: 'FA',
			mcClass: '',
			mcSkills: ['', '', '', ''],
			mcNotes: '',
			mainhandNote: '',
			gridId: null as number | null,
			notes: '',
			slots: Array.from({ length: 5 }, (_, slotIndex) => ({ slotIndex, characterId: null as number | null, isEssential: false }))
		};
	}

	$: filteredTeams = teams.filter((team) => team.element === activeElement);
	$: gridsByElement = Object.fromEntries(elements.map((element) => [element, grids.filter((grid) => grid.element === element)]));
	$: characterOptions = characters
		.filter((character) => character.isOwned && (character.element === form.element || character.element === 'Any'))
		.sort((a, b) => (a.element === b.element ? a.name.localeCompare(b.name) : a.element.localeCompare(b.element)));
	$: offElementOptions = characters
		.filter((character) => character.isOwned && character.element !== form.element && character.element !== 'Any')
		.sort((a, b) => a.name.localeCompare(b.name));
	$: activeGrids = gridsByElement[form.element] ?? [];
	$: activeGrid = activeGrids.find((grid) => grid.id === form.gridId) ?? null;

	function teamStatus(team: Team) {
		if (!team.grid) {
			return { label: 'Missing grid', className: 'bg-rose-50 text-rose-700 border-rose-200' };
		}

		if (!team.mcClass.trim()) {
			return { label: 'Missing MC class', className: 'bg-amber-50 text-amber-800 border-amber-200' };
		}

		if ((team.mcSkills ?? []).filter(Boolean).length === 0) {
			return { label: 'Missing MC skill', className: 'bg-orange-50 text-orange-800 border-orange-200' };
		}

		if ((team.characters ?? []).length === 0) {
			return { label: 'Missing characters', className: 'bg-slate-100 text-slate-700 border-slate-200' };
		}

		return { label: 'Complete', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
	}

	onMount(loadData);

	async function loadOwnedCharacters() {
		const collected: Character[] = [];
		let offset = 0;
		let total = 0;
		do {
			const res = await apiFetch<{ data: Character[]; total: number }>('/api/characters?owned=true&limit=100&offset=' + offset);
			collected.push(...(res.data ?? []));
			total = res.total ?? collected.length;
			offset += 100;
		} while (collected.length < total);
		return collected;
	}

	async function loadData() {
		loading = true;
		actionError = null;
		try {
			const [teamRes, charRes, gridRes] = await Promise.all([
				apiFetch<{ data: Team[] }>('/api/teams'),
				loadOwnedCharacters(),
				apiFetch<{ data: GridSummary[] }>('/api/grids')
			]);
			teams = teamRes.data ?? [];
			characters = charRes ?? [];
			grids = gridRes.data ?? [];
			applyRouteParams();
		} catch (err: any) {
			actionError = err.message || 'Failed to load teams';
		} finally {
			loading = false;
		}
	}

	function applyRouteParams() {
		const params = new URLSearchParams(window.location.search);
		const element = params.get('element');
		const teamId = Number(params.get('team_id'));

		if (element && elements.includes(element)) {
			activeElement = element;
			if (!showCreate) form = emptyForm(element);
		}

		if (Number.isInteger(teamId) && teamId > 0) {
			const team = teams.find((item) => item.id === teamId);
			if (team) {
				activeElement = team.element;
				editTeam(team);
			}
		}
	}

	function toggle(id: number) {
		expandedIds = expandedIds.includes(id) ? expandedIds.filter((item) => item !== id) : [...expandedIds, id];
	}

	function startCreate(element = activeElement) {
		form = emptyForm(element);
		form.gridId = gridsByElement[element]?.[0]?.id ?? null;
		showCreate = true;
	}

	function updateFormElement(element: string) {
		form.element = element;
		form.gridId = gridsByElement[element]?.[0]?.id ?? null;
	}

	function handleFormElementChange(event: Event) {
		updateFormElement((event.target as HTMLSelectElement).value);
	}

	function editTeam(team: Team) {
		form = emptyForm(team.element);
		form.id = team.id;
		form.name = team.name;
		form.type = team.type;
		form.mcClass = team.mcClass;
		form.mcSkills = [...(team.mcSkills ?? []), '', '', '', ''].slice(0, 4);
		form.mcNotes = team.mcNotes ?? '';
		form.mainhandNote = team.mainhandNote ?? '';
		form.gridId = team.gridId;
		form.notes = team.notes;
		for (const slot of team.characters) {
			form.slots[slot.slotIndex] = {
				slotIndex: slot.slotIndex,
				characterId: slot.character.id,
				isEssential: slot.isEssential
			};
		}
		showCreate = true;
		if (!expandedIds.includes(team.id)) expandedIds = [...expandedIds, team.id];
	}

	async function saveTeam() {
		if (!form.name.trim()) {
			actionError = 'Team name is required.';
			return;
		}
		if (!form.gridId) {
			actionError = 'Select a grid for this team.';
			return;
		}
		saving = true;
		actionError = null;
		try {
			const payload = {
				id: form.id ?? undefined,
				name: form.name,
				element: form.element,
				type: form.type,
				mc_class: form.mcClass,
				mc_skills: form.mcSkills,
				mc_notes: form.mcNotes,
				mainhand_note: form.mainhandNote,
				grid_id: form.gridId,
				notes: form.notes,
				characters: form.slots
			};
			await apiFetch('/api/teams', {
				method: form.id ? 'PUT' : 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});
			showCreate = false;
			await loadData();
		} catch (err: any) {
			actionError = err.message || 'Failed to save team';
		} finally {
			saving = false;
		}
	}

	async function deleteTeam(team: Team) {
		if (!confirm(`Delete ${team.name}?`)) return;
		try {
			await apiFetch('/api/teams', {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: team.id })
			});
			teams = teams.filter((item) => item.id !== team.id);
		} catch (err: any) {
			actionError = err.message || 'Failed to delete team';
		}
	}

	function slotLabel(index: number) {
		return index <= 2 ? `Front ${index + 1}` : `Back ${index - 2}`;
	}

	function slotCharacter(team: Team, index: number) {
		return team.characters.find((slot) => slot.slotIndex === index);
	}
</script>

<div class="space-y-6">
	<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div class="min-w-0">
			<h1 class="text-2xl font-bold text-slate-900">Teams</h1>
			<p class="text-sm text-slate-500 mt-1">Element-locked grid links with flexible tactical character slots.</p>
		</div>
		<button on:click={() => startCreate()} class="inline-flex min-h-11 items-center justify-center rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 sm:w-auto">
			New Team
		</button>
	</div>

	<div class="flex flex-wrap gap-2 rounded-lg border border-slate-200 bg-white p-2">
		{#each elements as element (element)}
			<button
				on:click={() => { activeElement = element; if (!showCreate) form = emptyForm(element); }}
				class="px-4 py-2 rounded text-sm font-semibold transition-colors {activeElement === element ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}"
			>
				{element}
			</button>
		{/each}
	</div>

	{#if actionError}
		<div class="bg-red-50 text-red-600 p-3 rounded text-sm border border-red-100">{actionError}</div>
	{/if}

	{#if showCreate}
		<div class="bg-white border border-slate-200 rounded-lg p-4 shadow-sm sm:p-5">
			<div class="grid grid-cols-1 gap-4 lg:grid-cols-4">
				<div>
					<label for="team-name" class="block text-xs text-slate-500 mb-1">Name</label>
					<input id="team-name" bind:value={form.name} class="w-full border border-slate-300 rounded px-3 py-2 text-sm" />
				</div>
				<div>
					<label for="team-element" class="block text-xs text-slate-500 mb-1">Element</label>
					<select id="team-element" value={form.element} on:change={handleFormElementChange} class="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white">
						{#each elements as element (element)}<option value={element}>{element}</option>{/each}
					</select>
				</div>
				<div>
					<label for="team-type" class="block text-xs text-slate-500 mb-1">Type</label>
					<select id="team-type" bind:value={form.type} class="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white">
						{#each teamTypes as type (type)}<option value={type}>{type}</option>{/each}
					</select>
				</div>
				<div>
					<label for="team-grid" class="block text-xs text-slate-500 mb-1">Linked Grid</label>
					<select id="team-grid" bind:value={form.gridId} class="w-full border border-slate-300 rounded px-3 py-2 text-sm bg-white">
						<option value={null}>No grid</option>
						{#each activeGrids as grid (grid.id)}
							<option value={grid.id}>{grid.name}{grid.category ? ` (${grid.category})` : ''}</option>
						{/each}
					</select>
				</div>
			</div>

			<div class="grid grid-cols-1 gap-4 lg:grid-cols-5 mt-4">
				<div>
					<label for="team-mc-class" class="block text-xs text-slate-500 mb-1">MC Class</label>
					<input id="team-mc-class" bind:value={form.mcClass} placeholder="Manadiver" class="w-full border border-slate-300 rounded px-3 py-2 text-sm" />
				</div>
				{#each [0, 1, 2, 3] as index (index)}
					<div>
						<label for="team-skill-{index}" class="block text-xs text-slate-500 mb-1">Skill {index + 1}{index === 3 ? ' (Optional)' : ''}</label>
						<input id="team-skill-{index}" bind:value={form.mcSkills[index]} class="w-full border border-slate-300 rounded px-3 py-2 text-sm" />
					</div>
				{/each}
			</div>

			<div class="grid grid-cols-1 gap-4 lg:grid-cols-2 mt-4">
				<div>
					<label for="team-mc-notes" class="block text-xs text-slate-500 mb-1">MC Notes / Manatura</label>
					<input id="team-mc-notes" bind:value={form.mcNotes} placeholder="e.g. Leviathan Minimo" class="w-full border border-slate-300 rounded px-3 py-2 text-sm" />
				</div>
				<div>
					<label for="team-mainhand" class="block text-xs text-slate-500 mb-1">Mainhand Note</label>
					<input id="team-mainhand" bind:value={form.mainhandNote} placeholder="e.g. Hraesvelgr" class="w-full border border-slate-300 rounded px-3 py-2 text-sm" />
				</div>
			</div>

			<div class="mt-5 grid grid-cols-1 gap-3 xl:grid-cols-5">
				{#each form.slots as slot, index (slot.slotIndex)}
					<div class="border border-slate-200 rounded-lg p-3 bg-slate-50">
						<div class="flex justify-between items-center mb-2">
							<span class="text-sm font-bold {index <= 2 ? 'text-blue-700' : 'text-emerald-700'}">{slotLabel(index)}</span>
							<label class="flex items-center gap-1 text-xs text-slate-500">
								<input type="checkbox" bind:checked={slot.isEssential} />
								Essential
							</label>
						</div>
						<select bind:value={slot.characterId} class="w-full border border-slate-300 rounded px-2 py-2 text-sm bg-white">
							<option value={null}>Empty</option>
							<optgroup label={`${form.element} / Any`}>
								{#each characterOptions as character (character.id)}
									<option value={character.id}>{character.name}</option>
								{/each}
							</optgroup>
							<optgroup label="Off-element">
								{#each offElementOptions as character (character.id)}
									<option value={character.id}>{character.name} ({character.element})</option>
								{/each}
							</optgroup>
						</select>
					</div>
				{/each}
			</div>

			<div class="mt-4">
				<label for="team-notes" class="block text-xs text-slate-500 mb-1">Notes</label>
				<textarea id="team-notes" bind:value={form.notes} rows="3" class="w-full border border-slate-300 rounded px-3 py-2 text-sm"></textarea>
			</div>

			<div class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				{#if activeGrid}
					<a href="/grids/{form.element}?grid_id={activeGrid.id}" class="text-sm text-blue-600 font-medium hover:text-blue-800">Edit {activeGrid.name}</a>
				{:else}
					<a href="/grids" class="text-sm text-blue-600 font-medium hover:text-blue-800">Create a {form.element} grid</a>
				{/if}
				<div class="flex flex-col gap-2 sm:flex-row">
					<button on:click={() => showCreate = false} class="inline-flex min-h-11 items-center justify-center rounded border border-slate-300 px-4 py-2 text-sm font-medium">Cancel</button>
					<button on:click={saveTeam} disabled={saving} class="inline-flex min-h-11 items-center justify-center rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
						{saving ? 'Saving...' : 'Save Team'}
					</button>
				</div>
			</div>
		</div>
	{/if}

	{#if loading}
		<p class="text-slate-600">Loading teams...</p>
	{:else if filteredTeams.length === 0}
		<div class="bg-white border border-slate-200 rounded-lg p-8 text-center text-slate-500">
			No {activeElement} teams yet.
		</div>
	{:else}
		<div class="space-y-3">
			{#each filteredTeams as team (team.id)}
				<div class="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
					<button class="w-full text-left p-4 hover:bg-slate-50" on:click={() => toggle(team.id)}>
						<div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
							<div class="flex min-w-0 items-start gap-3">
								<span class="transition-transform {expandedIds.includes(team.id) ? 'rotate-90' : ''}">▶</span>
								<div class="min-w-0">
									<h2 class="font-bold text-slate-900">{team.name}</h2>
									<p class="text-xs text-slate-500">{team.mcClass || 'No MC class'} {team.grid ? `• ${team.grid.name}${team.grid.category ? ` (${team.grid.category})` : ''}` : '• No linked grid'}</p>
								</div>
							</div>
							<div class="flex flex-wrap items-center gap-2">
								<span class="px-2 py-1 rounded text-xs font-bold border {teamStatus(team).className}">
									{teamStatus(team).label}
								</span>
								<span class="px-2 py-1 rounded bg-blue-50 text-blue-700 text-xs font-bold border border-blue-100">{team.type}</span>
								<span class="px-2 py-1 rounded text-xs font-bold border {team.grid?.highlanderReady ? 'bg-green-50 text-green-700 border-green-100' : 'bg-slate-50 text-slate-500 border-slate-200'}">
									{team.grid?.highlanderReady ? 'Highlander Ready' : 'Not Highlander'}
								</span>
							</div>
						</div>
					</button>

					{#if expandedIds.includes(team.id)}
						<div class="border-t border-slate-100 p-4 space-y-4">
							<div class="grid grid-cols-1 gap-3 lg:grid-cols-5">
								{#each [0, 1, 2, 3, 4] as index (index)}
									{@const assigned = slotCharacter(team, index)}
									<div class="border rounded-lg p-3 {index <= 2 ? 'bg-blue-50/40 border-blue-100' : 'bg-emerald-50/40 border-emerald-100'}">
										<p class="text-xs font-bold mb-1 {index <= 2 ? 'text-blue-700' : 'text-emerald-700'}">{slotLabel(index)}</p>
										<p class="text-sm font-semibold text-slate-900">{assigned?.character.name ?? 'Empty'}</p>
										{#if assigned}
											<p class="text-xs text-slate-500">{assigned.character.element}{assigned.isEssential ? ' • Essential' : ''}</p>
										{/if}
									</div>
								{/each}
							</div>
							<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
								{#if team.grid}
									<a href="/grids/{team.element}?grid_id={team.grid.id}" class="text-sm text-blue-600 font-medium hover:text-blue-800">Edit {team.grid.name}</a>
								{:else}
									<span class="text-sm text-red-600 font-medium">No linked grid</span>
								{/if}
								<div class="flex flex-col gap-2 sm:flex-row">
									<button on:click={() => editTeam(team)} class="inline-flex min-h-10 items-center justify-center rounded border border-slate-300 px-3 py-1.5 text-xs font-medium">Edit</button>
									<button on:click={() => deleteTeam(team)} class="inline-flex min-h-10 items-center justify-center rounded border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600">Delete</button>
								</div>
							</div>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>
