<svelte:options runes={false} />

<script lang="ts">
	import { invalidate } from '$app/navigation';
	import { page } from '$app/stores';
	import type { PageData } from './$types';
	import { apiFetch } from '$lib/api';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import ElementSwitcher from '$lib/components/ElementSwitcher.svelte';
	import MutationStatus from '$lib/components/MutationStatus.svelte';
	import SearchableSelect, { type SearchableSelectOption } from '$lib/components/SearchableSelect.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';

	export let data: PageData;

	const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'];
	const teamTypes = ['FA', 'Manual', 'Burst', 'OTK'];
	const slotRoles = ['Standard', 'Sacrifice', 'Swap Target'];

	type Character = { id: number; name: string; element: string; version: string; isOwned: boolean };
	type GridSummary = { id: number; name: string; element: string; category: string; highlanderReady: boolean; teamCount: number };
	type TeamCharacter = { slotIndex: number; isEssential: boolean; slotRole?: string; character: Character };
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
	let loading = false;
	let actionError: string | null = null;
	let saving = false;
	let showCreate = false;

	$: if (data) {
		teams = (data.teams || []) as Team[];
		characters = (data.characters || []) as Character[];
		grids = (data.grids || []) as GridSummary[];
		actionError = data.error || null;
	}
	let mutationState: 'idle' | 'saving' | 'success' | 'error' = 'idle';
	let mutationMessage = '';
	let mutationTimer: ReturnType<typeof setTimeout> | null = null;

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
			slots: Array.from({ length: 5 }, (_, slotIndex) => ({ slotIndex, characterId: null as number | null, isEssential: false, slotRole: 'Standard' }))
		};
	}

	$: filteredTeams = teams.filter((team) => team.element === activeElement);
	$: gridsByElement = Object.fromEntries(elements.map((element) => [element, grids.filter((grid) => grid.element === element)]));
	$: activeGrids = gridsByElement[form.element] ?? [];
	$: activeGrid = activeGrids.find((grid) => grid.id === form.gridId) ?? null;
	$: characterSelectOptions = characters
		.filter((character) => character.isOwned)
		.sort((a, b) => (a.element === b.element ? a.name.localeCompare(b.name) : a.element.localeCompare(b.element)))
		.map((character) => ({
			value: character.id,
			label: character.name,
			description: `${character.element} · ${character.version} · Owned`
		})) as SearchableSelectOption[];
	$: activeGridSelectOptions = activeGrids
		.map((grid) => ({
			value: grid.id,
			label: grid.name,
			description: `${grid.category || 'No category'} · ${grid.highlanderReady ? 'Highlander ready' : 'Standard'} · ${grid.teamCount} teams`
		})) as SearchableSelectOption[];

	function teamStatus(team: Team) {
		if (!team.grid) {
			return { label: 'Missing grid', className: 'badge-error' };
		}

		if (!team.mcClass.trim()) {
			return { label: 'Missing MC class', className: 'badge-warning' };
		}

		if ((team.mcSkills ?? []).filter(Boolean).length === 0) {
			return { label: 'Missing MC skill', className: 'badge-warning' };
		}

		if ((team.characters ?? []).length === 0) {
			return { label: 'Missing characters', className: 'badge-neutral' };
		}

		return { label: 'Complete', className: 'badge-success' };
	}

	function assignedCharacterName(team: Team, index: number) {
		return slotCharacter(team, index)?.character.name ?? 'Empty';
	}

	function teamCharacterSummary(team: Team, indexes: number[]) {
		const names = indexes
			.map((index) => slotCharacter(team, index)?.character.name)
			.filter(Boolean) as string[];
		return names.length > 0 ? names.join(', ') : 'Empty';
	}

	function setupSummaryItems(team: Team) {
		return [
			{ label: 'MC', value: team.mcClass?.trim() || 'Missing' },
			{ label: 'Grid', value: team.grid?.name ?? 'Missing' },
			{ label: 'Front', value: teamCharacterSummary(team, [0, 1, 2]) },
			{ label: 'Back', value: teamCharacterSummary(team, [3, 4]) },
			{ label: 'Mainhand', value: team.mainhandNote?.trim() || 'Not set' }
		];
	}

	$: urlElement = $page.url.searchParams.get('element');
	$: urlTeamId = Number($page.url.searchParams.get('team_id'));

	$: if (urlElement && elements.includes(urlElement)) {
		if (activeElement !== urlElement) {
			activeElement = urlElement;
			if (!showCreate) form = emptyForm(urlElement);
		}
	} else if (urlElement) {
		if (typeof window !== 'undefined') {
			setActiveElement('Earth', true);
		} else {
			activeElement = 'Earth';
		}
	}

	$: if (urlTeamId && urlTeamId > 0 && teams.length > 0) {
		const team = teams.find((item) => item.id === urlTeamId);
		if (team && form.id !== team.id) {
			activeElement = team.element;
			editTeam(team);
		}
	}

	async function loadData() {
		loading = true;
		actionError = null;
		try {
			await invalidate('app:teams');
			if (data.error) {
				throw new Error(data.error);
			}
		} catch (err: any) {
			actionError = err.message || 'Failed to load teams';
		} finally {
			loading = false;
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

	function setActiveElement(element: string, syncUrl = true) {
		if (!elements.includes(element)) {
			return;
		}
		activeElement = element;
		if (!showCreate) form = emptyForm(element);
		if (syncUrl) syncElementUrl(element);
	}

	function syncElementUrl(element: string) {
		const url = new URL(window.location.href);
		url.searchParams.set('element', element);
		url.searchParams.delete('team_id');
		window.history.replaceState(window.history.state, '', `${url.pathname}?${url.searchParams.toString()}`);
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
				isEssential: slot.isEssential,
				slotRole: slot.slotRole ?? 'Standard'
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
		setMutationState('saving', 'Saving team.');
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
			setMutationState('success', 'Team saved.');
		} catch (err: any) {
			actionError = err.message || 'Failed to save team';
			setMutationState('error', actionError ?? 'Failed to save team');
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
</script>

<svelte:head>
	<title>Teams Builder | GBF Roster Manager</title>
	<meta name="description" content="Build named frontline/backline teams, select Main Character classes, attach weapon grids, and check readiness." />
</svelte:head>

<div class="space-y-6">

	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Teams' }]} />
	<PageHeader title="Teams" description="Element-locked grid links with flexible tactical character slots.">
		<button slot="actions" on:click={() => startCreate()} class="btn btn-primary min-h-11 sm:w-auto">
			New Team
		</button>
	</PageHeader>

	<ElementSwitcher active={activeElement as 'Fire' | 'Water' | 'Earth' | 'Wind' | 'Light' | 'Dark'} onChange={(element) => setActiveElement(element)} />
	<MutationStatus state={mutationState} message={mutationMessage} />

	{#if actionError}
		<div class="alert alert-error items-start text-sm shadow-sm" role="alert">
			<div>
				<p class="font-bold">Teams could not update.</p>
				<p>{actionError}</p>
			</div>
			<button class="btn btn-outline btn-sm" on:click={loadData}>Retry</button>
		</div>
	{/if}

	{#if showCreate}
		<div class="card bg-base-100 border border-base-200 shadow-sm">
			<div class="card-body p-4 sm:p-5">
				<div class="grid grid-cols-1 gap-4 lg:grid-cols-4">
					<div>
						<label for="team-name" class="block text-xs text-base-content/60 mb-1">Name</label>
						<input id="team-name" bind:value={form.name} class="input input-bordered input-sm w-full" />
					</div>
					<div>
						<label for="team-element" class="block text-xs text-base-content/60 mb-1">Element</label>
						<select id="team-element" value={form.element} on:change={handleFormElementChange} class="select select-bordered select-sm w-full">
							{#each elements as element (element)}<option value={element}>{element}</option>{/each}
						</select>
					</div>
					<div>
						<label for="team-type" class="block text-xs text-base-content/60 mb-1">Type</label>
						<select id="team-type" bind:value={form.type} class="select select-bordered select-sm w-full">
							{#each teamTypes as type (type)}<option value={type}>{type}</option>{/each}
						</select>
					</div>
					<div>
						<label for="team-grid" class="block text-xs text-base-content/60 mb-1">Linked Grid</label>
						<SearchableSelect
							id="team-grid"
							bind:value={form.gridId}
							options={activeGridSelectOptions}
							placeholder="No grid"
							searchPlaceholder="Search grids..."
							clearable
							ariaLabel="Linked grid"
						/>
					</div>
				</div>

				<div class="grid grid-cols-1 gap-4 lg:grid-cols-5 mt-4">
					<div>
						<label for="team-mc-class" class="block text-xs text-base-content/60 mb-1">MC Class</label>
						<input id="team-mc-class" bind:value={form.mcClass} placeholder="Manadiver" class="input input-bordered input-sm w-full" />
					</div>
					{#each [0, 1, 2, 3] as index (index)}
						<div>
							<label for="team-skill-{index}" class="block text-xs text-base-content/60 mb-1">Skill {index + 1}{index === 3 ? ' (Optional)' : ''}</label>
							<input id="team-skill-{index}" bind:value={form.mcSkills[index]} class="input input-bordered input-sm w-full" />
						</div>
					{/each}
				</div>

				<div class="grid grid-cols-1 gap-4 lg:grid-cols-2 mt-4">
					<div>
						<label for="team-mc-notes" class="block text-xs text-base-content/60 mb-1">MC Notes / Manatura</label>
						<input id="team-mc-notes" bind:value={form.mcNotes} placeholder="e.g. Leviathan Minimo" class="input input-bordered input-sm w-full" />
					</div>
					<div>
						<label for="team-mainhand" class="block text-xs text-base-content/60 mb-1">Mainhand Note</label>
						<input id="team-mainhand" bind:value={form.mainhandNote} placeholder="e.g. Hraesvelgr" class="input input-bordered input-sm w-full" />
					</div>
				</div>

				<div class="mt-5 grid grid-cols-1 gap-3 xl:grid-cols-5">
					{#each form.slots as slot, index (slot.slotIndex)}
						<div class="border rounded-lg p-3 {index <= 2 ? 'bg-primary/10 border-primary/30' : 'bg-base-200/60 border-base-300'}">
							<div class="flex justify-between items-center mb-2">
								<span class="text-xs font-bold {index <= 2 ? 'text-primary' : 'text-base-content/70'}">{slotLabel(index)}</span>
								<label class="flex items-center gap-1 text-xs text-base-content/60 cursor-pointer">
									<input type="checkbox" bind:checked={slot.isEssential} class="checkbox checkbox-primary checkbox-xs" aria-label={`Mark ${slotLabel(index)} as essential`} />
									Essential
								</label>
							</div>
							<SearchableSelect
								id={`team-slot-${index}`}
								bind:value={slot.characterId}
								options={characterSelectOptions}
								placeholder="Empty"
								searchPlaceholder="Search characters..."
								clearable
								ariaLabel={`Team slot ${slotLabel(index)}`}
							/>
							<label for="team-slot-role-{index}" class="mt-2 block text-xs text-base-content/60">Role</label>
							<select id="team-slot-role-{index}" bind:value={slot.slotRole} class="select select-bordered select-xs mt-1 w-full">
								{#each slotRoles as role (role)}
									<option value={role}>{role}</option>
								{/each}
							</select>
						</div>
					{/each}
				</div>

				<div class="mt-4">
					<label for="team-notes" class="block text-xs text-base-content/60 mb-1">Notes</label>
					<textarea id="team-notes" bind:value={form.notes} rows="3" class="textarea textarea-bordered textarea-sm w-full"></textarea>
				</div>

				<div class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					{#if activeGrid}
						<a href="/grids/{form.element}?grid_id={activeGrid.id}" class="link link-primary text-sm font-medium">Edit {activeGrid.name}</a>
					{:else}
						<a href="/grids" class="link link-primary text-sm font-medium">Create a {form.element} grid</a>
					{/if}
					<div class="grid grid-cols-2 gap-2 sm:flex">
						<button on:click={() => showCreate = false} class="btn btn-outline btn-sm min-h-11">Cancel</button>
						<button on:click={saveTeam} disabled={saving} class="btn btn-primary btn-sm min-h-11 min-w-[100px]">
							{saving ? 'Saving...' : 'Save Team'}
						</button>
					</div>
				</div>
			</div>
		</div>
	{/if}

	{#if loading}
		<div class="space-y-3" aria-label="Loading teams">
			{#each Array(3) as _, index (index)}
				<div class="card bg-base-100 border border-base-200 shadow-sm">
					<div class="card-body gap-3 p-4">
						<div class="skeleton h-5 w-40"></div>
						<div class="skeleton h-3 w-56"></div>
						<div class="flex gap-2">
							<div class="skeleton h-6 w-20"></div>
							<div class="skeleton h-6 w-24"></div>
						</div>
					</div>
				</div>
			{/each}
		</div>
	{:else if filteredTeams.length === 0}
		{#if teams.length === 0}
			<EmptyState title="No teams created yet." description="Create teams after you have at least one grid and owned characters. Teams make exports much more useful for planning.">
				<div slot="action" class="flex flex-wrap justify-center gap-3 mt-2">
					<button class="btn btn-primary btn-sm min-h-10" on:click={() => startCreate(activeElement)}>Create team</button>
					<a href="/grids" class="btn btn-outline btn-sm min-h-10">Open Grids</a>
				</div>
			</EmptyState>
		{:else}
			<EmptyState title={`No ${activeElement} teams yet.`} description="Start one to link roster, MC setup, and grid state.">
				<div slot="action" class="flex flex-wrap justify-center gap-3 mt-2">
					<button class="btn btn-primary btn-sm min-h-10" on:click={() => startCreate(activeElement)}>Create team</button>
					<a href="/grids" class="btn btn-outline btn-sm min-h-10">Open Grids</a>
				</div>
			</EmptyState>
		{/if}
	{:else}
		<div class="space-y-3">
			{#each filteredTeams as team (team.id)}
				<div class="card bg-base-100 border border-base-200 shadow-sm overflow-hidden">
					<button class="min-h-14 w-full p-4 text-left transition-colors hover:bg-base-200/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" on:click={() => toggle(team.id)} aria-expanded={expandedIds.includes(team.id)} aria-controls={`team-details-${team.id}`} aria-label={`${expandedIds.includes(team.id) ? 'Collapse' : 'Expand'} ${team.name} team details`}>
						<div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
							<div class="flex min-w-0 items-start gap-3">
								<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 transition-transform mt-0.5 shrink-0 {expandedIds.includes(team.id) ? 'rotate-90' : ''}" aria-hidden="true">
									<path fill-rule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clip-rule="evenodd" />
								</svg>
								<div class="min-w-0">
									<h2 class="font-bold text-base-content">{team.name}</h2>
									<p class="text-xs text-base-content/70">{team.mcClass || 'No MC class'} {team.grid ? `• ${team.grid.name}${team.grid.category ? ` (${team.grid.category})` : ''}` : '• No linked grid'}</p>
									<div class="mt-3 flex flex-wrap gap-1.5">
										{#each setupSummaryItems(team) as item (item.label)}
											<span class="badge badge-outline max-w-full border-base-300 bg-base-100 text-xs font-medium">
												<span class="font-bold">{item.label}:</span>
												<span class="ml-1 max-w-44 truncate">{item.value}</span>
											</span>
										{/each}
										{#if teamStatus(team).label !== 'Complete'}
											<span class="badge badge-warning text-xs font-bold">Incomplete setup</span>
										{/if}
									</div>
								</div>
							</div>
							<div class="flex flex-wrap items-center gap-2">
								<span class="badge font-bold {teamStatus(team).className}">
									{teamStatus(team).label}
								</span>
								<span class="badge badge-info font-bold">{team.type}</span>
								<span class="badge font-bold {team.grid?.highlanderReady ? 'badge-success' : 'badge-neutral'}">
									{team.grid?.highlanderReady ? 'Highlander Ready' : 'Not Highlander'}
								</span>
							</div>
						</div>
					</button>

					{#if expandedIds.includes(team.id)}
						<div id={`team-details-${team.id}`} class="border-t border-base-200 p-4 space-y-4">
							<div class="grid grid-cols-1 gap-3 lg:grid-cols-5">
								{#each [0, 1, 2, 3, 4] as index (index)}
									{@const assigned = slotCharacter(team, index)}
									<div class="border rounded-lg p-3 {index <= 2 ? 'bg-primary/10 border-primary/30' : 'bg-base-200/60 border-base-300'}">
										<p class="text-xs font-bold mb-1 {index <= 2 ? 'text-primary' : 'text-base-content/70'}">{slotLabel(index)}</p>
										<p class="text-sm font-semibold text-base-content">{assignedCharacterName(team, index)}</p>
										{#if assigned}
											<p class="text-xs text-base-content/70">{assigned.character.element}{assigned.isEssential ? ' • Essential' : ''}{assigned.slotRole && assigned.slotRole !== 'Standard' ? ` • ${assigned.slotRole}` : ''}</p>
										{/if}
									</div>
								{/each}
							</div>
							<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
								{#if team.grid}
									<a href="/grids/{team.element}?grid_id={team.grid.id}" class="text-sm text-primary font-medium hover:opacity-80">Edit {team.grid.name}</a>
								{:else}
									<span class="text-sm text-error font-medium">No linked grid</span>
								{/if}
								<div class="grid grid-cols-2 gap-2 sm:flex">
									<button on:click={() => editTeam(team)} class="btn btn-outline btn-sm min-h-11">Edit</button>
									<button on:click={() => deleteTeam(team)} class="btn btn-outline btn-error btn-sm min-h-11">Delete</button>
								</div>
							</div>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>
