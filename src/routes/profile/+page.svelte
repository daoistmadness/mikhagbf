<script lang="ts">
	import type { PageData } from './$types';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import MutationStatus from '$lib/components/MutationStatus.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';

	let { data }: { data: PageData } = $props();

	// svelte-ignore state_referenced_locally
	let lastSaved = $state({
		...data.profile,
		uniteTier: data.uniteTier,
		eternals: data.eternals.reduce((acc: any, x: any) => {
			acc[x.name] = { ...x };
			return acc;
		}, {} as Record<string, any>),
		evokers: data.evokers.reduce((acc: any, x: any) => {
			acc[x.name] = { ...x };
			return acc;
		}, {} as Record<string, any>),
		sandboxZones: data.sandboxZones.reduce((acc: any, x: any) => {
			acc[x.name] = { ...x };
			return acc;
		}, {} as Record<string, any>),
		proudQuests: data.proudQuests.reduce((acc: any, x: any) => {
			acc[x.name] = { ...x };
			return acc;
		}, {} as Record<string, any>)
	});
	// svelte-ignore state_referenced_locally
	let rank = $state(data.profile.rank);
	// svelte-ignore state_referenced_locally
	let default_mc_class = $state(data.profile.default_mc_class);
	// svelte-ignore state_referenced_locally
	let master_level = $state(data.profile.master_level);
	// svelte-ignore state_referenced_locally
	let hard_mode_unlocked = $state(data.profile.hard_mode_unlocked);
	// svelte-ignore state_referenced_locally
	let notes = $state(data.profile.notes);
	// svelte-ignore state_referenced_locally
	let unite_tier = $state(data.uniteTier);
	// svelte-ignore state_referenced_locally
	let eternalsList = $state(data.eternals);
	// svelte-ignore state_referenced_locally
	let evokersList = $state(data.evokers);
	// svelte-ignore state_referenced_locally
	let sandboxZonesList = $state(data.sandboxZones);
	// svelte-ignore state_referenced_locally
	let proudQuestsList = $state(data.proudQuests);
	// svelte-ignore state_referenced_locally
	let publicExportStatus = $state(data.publicExportStatus);

	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | null = null;

	let mutationStatus = $state<'idle' | 'saving' | 'success' | 'error'>('idle');
	let mutationMessage = $state('');
	let statusTimer: ReturnType<typeof setTimeout> | null = null;

	function setMutationStatus(next: typeof mutationStatus, message = '') {
		mutationStatus = next;
		mutationMessage = message;
		if (statusTimer) clearTimeout(statusTimer);
		if (next === 'success') {
			statusTimer = setTimeout(() => {
				mutationStatus = 'idle';
				mutationMessage = '';
			}, 3000);
		}
	}

	async function saveField(field: string, value: unknown) {
		if (value === (lastSaved as any)[field]) return; // skip if unchanged

		setMutationStatus('saving', `Saving ${field.replace(/_/g, ' ')}...`);
		try {
			const res = await fetch('/api/profile', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ [field]: value })
			});

			if (!res.ok) {
				const body = await res.json().catch(() => ({})) as { error?: string };
				throw new Error(body.error || `HTTP Error ${res.status}`);
			}

			const updated = await res.json() as any;
			lastSaved = { ...lastSaved, ...updated };
			setMutationStatus('success', 'Profile auto-saved.');
		} catch (err: any) {
			setMutationStatus('error', err.message || 'Failed to auto-save.');
		}
	}

	// Note: Auto-save blur and change handlers must extract values directly from the DOM event 
	// (e.g., e.currentTarget.value) rather than relying on Svelte's asynchronous bound variables 
	// (rank, default_mc_class, etc.). This ensures that in fast test environments (such as Playwright), 
	// the latest user input is saved immediately without race conditions. Do NOT "simplify" this.
	async function handleBlur(field: string, value: any) {
		let processedValue = value;
		if (field === 'rank' || field === 'master_level') {
			if (value === '' || value === null || value === undefined) {
				processedValue = null;
			} else {
				processedValue = Number(value);
				if (Number.isNaN(processedValue)) {
					processedValue = null;
				}
			}
		} else if (typeof value === 'string' && value.trim() === '') {
			processedValue = null;
		}

		if (field === 'rank') rank = processedValue;
		if (field === 'master_level') master_level = processedValue;
		if (field === 'default_mc_class') default_mc_class = processedValue;
		if (field === 'notes') notes = processedValue;

		await saveField(field, processedValue);
	}

	async function handleCheckboxChange(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		hard_mode_unlocked = target.checked;
		await saveField('hard_mode_unlocked', target.checked);
	}

	async function saveTier(value: string) {
		const tier = value === '' ? null : value;
		if (tier === lastSaved.uniteTier) return;

		setMutationStatus('saving', 'Saving Unite & Fight tier...');
		try {
			const res = await fetch('/api/unite-and-fight', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ tier })
			});

			if (!res.ok) {
				const body = await res.json().catch(() => ({})) as { error?: string };
				throw new Error(body.error || `HTTP Error ${res.status}`);
			}

			const updated = await res.json() as any;
			lastSaved.uniteTier = updated.tier;
			unite_tier = updated.tier;
			setMutationStatus('success', 'Unite & Fight tier saved.');
		} catch (err: any) {
			setMutationStatus('error', err.message || 'Failed to save tier.');
		}
	}

	async function saveToEndpoint(type: 'eternals' | 'evokers' | 'sandbox-zones' | 'proud-quests', characterName: string, field: string, value: unknown) {
		const cache = (lastSaved as any)[type === 'sandbox-zones' ? 'sandboxZones' : type === 'proud-quests' ? 'proudQuests' : type][characterName];
		if (cache[field] === value) return; // skip if unchanged

		setMutationStatus('saving', `Saving ${characterName} ${field.replace(/_/g, ' ')}...`);
		try {
			const res = await fetch(`/api/${type}/${encodeURIComponent(characterName)}`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ [field]: value })
			});

			if (!res.ok) {
				const body = await res.json().catch(() => ({})) as { error?: string };
				throw new Error(body.error || `HTTP Error ${res.status}`);
			}

			const json = await res.json() as any;
			// apiOk wraps responses in { data: ... }; unwrap if present.
			const updated = json.data ?? json;

			if (type === 'eternals') {
				(lastSaved as any).eternals[characterName] = { ...updated };
				const idx = eternalsList.findIndex((x: any) => x.name === characterName);
				if (idx !== -1) eternalsList[idx] = { ...updated };
			} else if (type === 'evokers') {
				(lastSaved as any).evokers[characterName] = { ...updated };
				const idx = evokersList.findIndex((x: any) => x.name === characterName);
				if (idx !== -1) evokersList[idx] = { ...updated };
			} else if (type === 'sandbox-zones') {
				(lastSaved as any).sandboxZones[characterName] = { ...updated };
				const idx = sandboxZonesList.findIndex((x: any) => x.name === characterName);
				if (idx !== -1) sandboxZonesList[idx] = { ...updated };
			} else {
				(lastSaved as any).proudQuests[characterName] = { ...updated };
				const idx = proudQuestsList.findIndex((x: any) => x.name === characterName);
				if (idx !== -1) proudQuestsList[idx] = { ...updated };
			}

			setMutationStatus('success', 'Progression auto-saved.');
		} catch (err: any) {
			setMutationStatus('error', err.message || 'Failed to auto-save.');
		}
	}

	async function handleNumberBlur(type: 'eternals' | 'evokers', characterName: string, field: string, value: string, min: number, max: number) {
		let num = parseInt(value, 10);
		if (isNaN(num) || num < min || num > max) {
			num = min;
		}
		
		if (type === 'eternals') {
			const char = eternalsList.find((x: any) => x.name === characterName);
			if (char) (char as any)[field] = num;
		} else {
			const char = evokersList.find((x: any) => x.name === characterName);
			if (char) (char as any)[field] = num;
		}

		await saveToEndpoint(type, characterName, field, num);
	}

	function formatNumber(value: number | null | undefined) {
		return Number(value ?? 0).toLocaleString();
	}

	function copyToClipboard(text: string) {
		navigator.clipboard.writeText(text).then(() => {
			copied = true;
			if (copyTimer) clearTimeout(copyTimer);
			copyTimer = setTimeout(() => {
				copied = false;
			}, 2000);
		});
	}

	async function enablePublicExport() {
		setMutationStatus('saving', 'Enabling public export...');
		try {
			const res = await fetch('/api/settings/public-export/enable', { method: 'POST' });
			if (!res.ok) throw new Error('Failed to enable public export.');
			publicExportStatus = await res.json() as any;
			setMutationStatus('success', 'Public export enabled.');
		} catch (err: any) {
			setMutationStatus('error', err.message);
		}
	}

	async function disablePublicExport() {
		setMutationStatus('saving', 'Disabling public export...');
		try {
			const res = await fetch('/api/settings/public-export/disable', { method: 'POST' });
			if (!res.ok) throw new Error('Failed to disable public export.');
			publicExportStatus = await res.json() as any;
			setMutationStatus('success', 'Public export disabled.');
		} catch (err: any) {
			setMutationStatus('error', err.message);
		}
	}

	async function regeneratePublicExport() {
		if (!confirm('Are you sure you want to regenerate your public link? Your old link will immediately stop working.')) return;
		setMutationStatus('saving', 'Regenerating public export slug...');
		try {
			const res = await fetch('/api/settings/public-export/regenerate', { method: 'POST' });
			if (!res.ok) throw new Error('Failed to regenerate public export slug.');
			publicExportStatus = await res.json() as any;
			setMutationStatus('success', 'Public export slug regenerated.');
		} catch (err: any) {
			setMutationStatus('error', err.message);
		}
	}
</script>

<svelte:head>
	<title>Profile & Account Settings | GBF Roster Manager</title>
	<meta name="description" content="Manage your Granblue Fantasy rank, class details, active session, and review derived roster statistics for AI advice." />
</svelte:head>

<div class="max-w-5xl space-y-6">
	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Profile & Account' }]} />

	<PageHeader
		title="Profile & Account Settings"
		category="Settings"
		description="Configure your player rank, default Main Character class, and notes. Manage your active session, public sharing configurations, and access full backup or setup utilities. Edits are saved automatically as you work. These details feed directly into your AI export to provide contextual progression advice."
	/>

	<MutationStatus state={mutationStatus} message={mutationMessage} />

	<!-- Warning Alert block: Authentication Model Explanation -->
	<div role="alert" class="alert alert-warning items-start p-5 text-sm leading-relaxed border border-warning/20 bg-warning/5 shadow-sm rounded-xl">
		<svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 shrink-0 stroke-current text-warning mt-0.5" fill="none" viewBox="0 0 24 24">
			<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
		</svg>
		<div>
			<h3 class="font-extrabold text-warning-content text-base">Token + PIN Security Notice</h3>
			<p class="mt-1 text-base-content/85">
				This application enforces a strict zero-PII storage policy. Your account is identified solely by a 
				<strong class="font-semibold text-warning-content">20-digit recovery token</strong> and a 
				<strong class="font-semibold text-warning-content">numeric PIN</strong>.
			</p>
			<ul class="list-disc pl-5 mt-2 space-y-1 text-base-content/80">
				<li>Your login token was displayed once during account creation.</li>
				<li><strong class="font-bold text-error">Lost tokens cannot be recovered.</strong> There is no email registration or recovery system.</li>
				<li>Always store your token securely in a password manager or write it down in a safe place.</li>
			</ul>
		</div>
	</div>

	<div class="grid gap-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
		<!-- Left Column: Profile Details & Progression -->
		<div class="space-y-6">
			<!-- Section 1: Account Details (Editable) -->
			<div class="card border border-base-200 bg-base-100 shadow-sm">
				<div class="card-body gap-5 p-5">
					<h2 class="card-title text-base font-bold">Edit Account Details</h2>
					<p class="text-xs text-base-content/60">Changes are automatically saved to the database on field blur or toggle change.</p>

					<div class="grid gap-4 sm:grid-cols-2">
						<div class="form-control w-full">
							<label for="profile-rank" class="label pb-1">
								<span class="label-text font-semibold text-sm">Rank</span>
							</label>
							<input
								id="profile-rank"
								type="number"
								min="1"
								class="input input-bordered min-h-11 w-full"
								placeholder="e.g. 300"
								bind:value={rank}
								onblur={(e) => handleBlur('rank', e.currentTarget.value)}
							/>
						</div>

						<div class="form-control w-full">
							<label for="profile-master-level" class="label pb-1">
								<span class="label-text font-semibold text-sm">Master Level</span>
							</label>
							<input
								id="profile-master-level"
								type="number"
								min="0"
								max="30"
								class="input input-bordered min-h-11 w-full"
								placeholder="e.g. 30"
								bind:value={master_level}
								onblur={(e) => handleBlur('master_level', e.currentTarget.value)}
							/>
						</div>
					</div>

					<div class="form-control w-full">
						<label for="profile-class" class="label pb-1">
							<span class="label-text font-semibold text-sm">Default MC Class</span>
						</label>
						<input
							id="profile-class"
							type="text"
							maxlength="64"
							class="input input-bordered min-h-11 w-full"
							placeholder="e.g. Lumberjack, Relic Buster, Kengo"
							bind:value={default_mc_class}
							onblur={(e) => handleBlur('default_mc_class', e.currentTarget.value)}
						/>
					</div>

					<div class="form-control rounded-box border border-base-200 bg-base-200/20 p-4">
						<label class="label cursor-pointer justify-start gap-3 p-0">
							<input
								id="profile-hard-mode"
								type="checkbox"
								checked={hard_mode_unlocked}
								class="toggle toggle-primary toggle-sm"
								onchange={handleCheckboxChange}
							/>
							<span class="label-text font-bold text-sm text-base-content">Hard Mode Unlocked</span>
						</label>
						<p class="mt-2 text-xs leading-normal text-base-content/60">
							Enable this to signify you have unlocked skips or pro-skips for daily hard host raids.
						</p>
					</div>

					<div class="form-control w-full">
						<label for="profile-notes" class="label pb-1">
							<span class="label-text font-semibold text-sm">Notes</span>
						</label>
						<textarea
							id="profile-notes"
							maxlength="500"
							class="textarea textarea-bordered min-h-[6rem] leading-normal w-full"
							placeholder="e.g. Main account progression focus, whale-adjacent, or specific constraints..."
							bind:value={notes}
							onblur={(e) => handleBlur('notes', e.currentTarget.value)}
						></textarea>
					</div>

					<div class="form-control w-full">
						<label for="profile-unite-tier" class="label pb-1">
							<span class="label-text font-semibold text-sm">Unite & Fight Tier</span>
						</label>
						<select
							id="profile-unite-tier"
							class="select select-bordered min-h-11 w-full"
							bind:value={unite_tier}
							onchange={(e) => saveTier(e.currentTarget.value)}
						>
							<option value="">— (not set)</option>
							<option value="Tier 1">Tier 1</option>
							<option value="Tier 2">Tier 2</option>
							<option value="Tier 3">Tier 3</option>
							<option value="Tier 4">Tier 4</option>
							<option value="Nightmare">Nightmare</option>
						</select>
					</div>
				</div>
			</div>

			<!-- Section 1B: Eternals Progression (Collapsible) -->
			<details class="collapse collapse-arrow border border-base-200 bg-base-100 shadow-sm">
				<summary class="collapse-title text-sm font-semibold">Eternals Progression</summary>
				<div class="collapse-content overflow-x-auto p-4 pt-0">
					<table class="table table-sm w-full">
						<thead>
							<tr>
								<th class="w-1/4">Name</th>
								<th class="w-1/12 text-center">Obtained</th>
								<th class="w-1/6 text-center">Uncap</th>
								<th class="w-1/12 text-center">Domain Wpn</th>
								<th class="w-1/12 text-center">Domain FLB</th>
								<th class="w-1/4">Transcendence</th>
							</tr>
						</thead>
						<tbody>
							{#each eternalsList as eternal (eternal.name)}
								<tr class="hover">
									<td class="font-semibold text-xs py-2">{eternal.name}</td>
									<td class="text-center py-2">
										<label class="sr-only" for="eternal-obtained-{eternal.name}">Obtained status for {eternal.name}</label>
										<input
											id="eternal-obtained-{eternal.name}"
											type="checkbox"
											checked={eternal.obtained}
											class="checkbox checkbox-primary checkbox-xs"
											onchange={(e) => saveToEndpoint('eternals', eternal.name, 'obtained', e.currentTarget.checked)}
										/>
									</td>
									<td class="text-center py-2">
										<label class="sr-only" for="eternal-uncap-{eternal.name}">Uncap stage for {eternal.name}</label>
										<input
											id="eternal-uncap-{eternal.name}"
											type="number"
											min="0"
											max="5"
											value={eternal.uncap_stage}
											class="input input-bordered input-xs w-14 text-center"
											onblur={(e) => handleNumberBlur('eternals', eternal.name, 'uncap_stage', e.currentTarget.value, 0, 5)}
										/>
									</td>
									<td class="text-center py-2">
										<label class="sr-only" for="eternal-weapon-{eternal.name}">Domain weapon status for {eternal.name}</label>
										<input
											id="eternal-weapon-{eternal.name}"
											type="checkbox"
											checked={eternal.domain_weapon}
											class="checkbox checkbox-secondary checkbox-xs"
											onchange={(e) => saveToEndpoint('eternals', eternal.name, 'domain_weapon', e.currentTarget.checked)}
										/>
									</td>
									<td class="text-center py-2">
										<label class="sr-only" for="eternal-flb-{eternal.name}">Domain weapon FLB status for {eternal.name}</label>
										<input
											id="eternal-flb-{eternal.name}"
											type="checkbox"
											checked={eternal.domain_weapon_flb}
											class="checkbox checkbox-accent checkbox-xs"
											onchange={(e) => saveToEndpoint('eternals', eternal.name, 'domain_weapon_flb', e.currentTarget.checked)}
										/>
									</td>
									<td class="py-2">
										<label class="sr-only" for="eternal-trans-{eternal.name}">Transcendence stage for {eternal.name}</label>
										<select
											id="eternal-trans-{eternal.name}"
											class="select select-bordered select-xs w-full"
											value={eternal.transcendence_stage}
											onchange={(e) => saveToEndpoint('eternals', eternal.name, 'transcendence_stage', Number(e.currentTarget.value))}
										>
											<option value="0">— (none)</option>
											<option value="515">110 (515)</option>
											<option value="520">120 (520)</option>
											<option value="525">130 (525)</option>
											<option value="530">140 (530)</option>
											<option value="535">150 (535)</option>
										</select>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</details>

			<!-- Section 1C: Evokers Progression (Collapsible) -->
			<details class="collapse collapse-arrow border border-base-200 bg-base-100 shadow-sm">
				<summary class="collapse-title text-sm font-semibold">Evokers Progression</summary>
				<div class="collapse-content overflow-x-auto p-4 pt-0">
					<table class="table table-sm w-full">
						<thead>
							<tr>
								<th class="w-1/3">Name</th>
								<th class="w-1/12 text-center">Obtained</th>
								<th class="w-1/6 text-center">Uncap</th>
								<th class="w-1/12 text-center">Domain Summon</th>
								<th class="w-1/3 text-center">Providence Keys</th>
							</tr>
						</thead>
						<tbody>
							{#each evokersList as evoker (evoker.name)}
								<tr class="hover">
									<td class="font-semibold text-xs py-2">{evoker.name}</td>
									<td class="text-center py-2">
										<label class="sr-only" for="evoker-obtained-{evoker.name}">Obtained status for {evoker.name}</label>
										<input
											id="evoker-obtained-{evoker.name}"
											type="checkbox"
											checked={evoker.obtained}
											class="checkbox checkbox-primary checkbox-xs"
											onchange={(e) => saveToEndpoint('evokers', evoker.name, 'obtained', e.currentTarget.checked)}
										/>
									</td>
									<td class="text-center py-2">
										<label class="sr-only" for="evoker-uncap-{evoker.name}">Uncap stage for {evoker.name}</label>
										<input
											id="evoker-uncap-{evoker.name}"
											type="number"
											min="0"
											max="5"
											value={evoker.uncap_stage}
											class="input input-bordered input-xs w-14 text-center"
											onblur={(e) => handleNumberBlur('evokers', evoker.name, 'uncap_stage', e.currentTarget.value, 0, 5)}
										/>
									</td>
									<td class="text-center py-2">
										<label class="sr-only" for="evoker-summon-{evoker.name}">Domain summon status for {evoker.name}</label>
										<input
											id="evoker-summon-{evoker.name}"
											type="checkbox"
											checked={evoker.domain_summon}
											class="checkbox checkbox-secondary checkbox-xs"
											onchange={(e) => saveToEndpoint('evokers', evoker.name, 'domain_summon', e.currentTarget.checked)}
										/>
									</td>
									<td class="text-center py-2">
										<label class="sr-only" for="evoker-key-{evoker.name}">Providence keys slotted for {evoker.name}</label>
										<input
											id="evoker-key-{evoker.name}"
											type="number"
											min="0"
											max="3"
											value={evoker.providence_key_stage}
											class="input input-bordered input-xs w-14 text-center"
											onblur={(e) => handleNumberBlur('evokers', evoker.name, 'providence_key_stage', e.currentTarget.value, 0, 3)}
										/>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</details>

			<!-- Section 1D: Replicard Sandbox Zones (Collapsible) -->
			<details class="collapse collapse-arrow border border-base-200 bg-base-100 shadow-sm">
				<summary class="collapse-title text-sm font-semibold">Replicard Sandbox Zones</summary>
				<div class="collapse-content overflow-x-auto p-4 pt-0">
					<table class="table table-sm w-full">
						<thead>
							<tr>
								<th class="w-1/3">Zone</th>
								<th class="w-1/6 text-center">Element</th>
								<th class="w-1/6 text-center">Unlocked</th>
								<th class="w-1/6 text-center">Boss Cleared</th>
								<th class="w-1/6 text-center">Host Mats</th>
							</tr>
						</thead>
						<tbody>
							{#each sandboxZonesList as zone (zone.name)}
								<tr class="hover">
									<td class="font-semibold text-xs py-2">{zone.name}</td>
									<td class="text-center py-2">
										<span class="badge badge-sm badge-outline">{zone.element ?? '—'}</span>
									</td>
									<td class="text-center py-2">
										<label class="sr-only" for="sandbox-unlocked-{zone.name}">Unlocked status for {zone.name}</label>
										<input
											id="sandbox-unlocked-{zone.name}"
											type="checkbox"
											checked={zone.unlocked}
											class="checkbox checkbox-primary checkbox-xs"
											onchange={(e) => saveToEndpoint('sandbox-zones', zone.name, 'unlocked', e.currentTarget.checked)}
										/>
									</td>
									<td class="text-center py-2">
										<label class="sr-only" for="sandbox-boss-{zone.name}">Boss cleared status for {zone.name}</label>
										<input
											id="sandbox-boss-{zone.name}"
											type="checkbox"
											checked={zone.boss_cleared}
											class="checkbox checkbox-secondary checkbox-xs"
											onchange={(e) => saveToEndpoint('sandbox-zones', zone.name, 'boss_cleared', e.currentTarget.checked)}
										/>
									</td>
									<td class="text-center py-2">
										<label class="sr-only" for="sandbox-mats-{zone.name}">Host materials farmed for {zone.name}</label>
										<input
											id="sandbox-mats-{zone.name}"
											type="checkbox"
											checked={zone.host_materials_farmed}
											class="checkbox checkbox-accent checkbox-xs"
											onchange={(e) => saveToEndpoint('sandbox-zones', zone.name, 'host_materials_farmed', e.currentTarget.checked)}
										/>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</details>

			<!-- Section 1E: Proud Mode Quests (Collapsible) -->
			<details class="collapse collapse-arrow border border-base-200 bg-base-100 shadow-sm">
				<summary class="collapse-title text-sm font-semibold">Proud Mode Quests</summary>
				<div class="collapse-content overflow-x-auto p-4 pt-0">
					<table class="table table-sm w-full">
						<thead>
							<tr>
								<th>Island</th>
								<th class="w-1/6 text-center">Cleared</th>
							</tr>
						</thead>
						<tbody>
							{#each proudQuestsList as quest (quest.name)}
								<tr class="hover">
									<td class="font-semibold text-xs py-2">{quest.name}</td>
									<td class="text-center py-2">
										<label class="sr-only" for="proud-cleared-{quest.name}">Cleared status for {quest.name}</label>
										<input
											id="proud-cleared-{quest.name}"
											type="checkbox"
											checked={quest.cleared}
											class="checkbox checkbox-primary checkbox-xs"
											onchange={(e) => saveToEndpoint('proud-quests', quest.name, 'cleared', e.currentTarget.checked)}
										/>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</details>
		</div>

		<!-- Right Column: Account settings, Sharing & Snapshot -->
		<div class="space-y-6">
			<!-- Section 2A: Active Session & Logout -->
			<div class="card border border-base-200 bg-base-100 shadow-sm">
				<div class="card-body gap-4 p-5">
					<div class="flex items-start justify-between">
						<div>
							<h2 class="card-title text-base font-bold">Active Session</h2>
							<p class="text-xs text-base-content/60 leading-normal mt-0.5">
								Manage your current browser session.
							</p>
						</div>
						<span class="text-xl shrink-0" aria-hidden="true">🔑</span>
					</div>

					<div class="rounded-lg bg-base-200/50 border border-base-300/40 p-3 mt-1">
						<p class="text-[10px] font-bold uppercase tracking-wider text-base-content/40">Logged in as</p>
						<p class="text-xs font-mono text-base-content/85 truncate mt-0.5">{data.user ? data.user.id : '(Unknown)'}</p>
					</div>

					<div class="mt-2 border-t border-base-200/60 pt-4 flex flex-col gap-2.5">
						<form method="POST" action="/logout" class="w-full">
							<button type="submit" class="btn btn-error btn-sm w-full min-h-10">
								🚪 Log out of browser
							</button>
						</form>
						<p class="text-[11px] text-base-content/65 text-center leading-relaxed">
							Log out of this browser. Your roster data remains securely saved.
						</p>
					</div>
				</div>
			</div>

			<!-- Section 2B: Public Export Link -->
			<div class="card border border-base-200 bg-base-100 shadow-sm">
				<div class="card-body gap-4 p-5">
					<div class="flex items-start justify-between">
						<div>
							<h2 class="card-title text-base font-bold">Public Export Link</h2>
							<p class="text-xs text-base-content/60 leading-normal mt-1">
								Share a read-only snapshot of your roster with external tools or friends.
							</p>
						</div>
						<div class="badge {publicExportStatus.enabled ? 'badge-success text-success-content' : 'badge-ghost'} font-semibold border-none">
							{publicExportStatus.enabled ? 'Enabled' : 'Disabled'}
						</div>
					</div>

					{#if publicExportStatus.enabled && publicExportStatus.url}
						<div class="form-control mt-2">
							<label for="public-export-url" class="label pb-1">
								<span class="label-text font-semibold text-xs text-base-content/70">Your Shareable URL</span>
							</label>
							<div class="flex gap-2">
								<input
									id="public-export-url"
									type="text"
									readonly
									value={publicExportStatus.url}
									class="input input-bordered input-sm w-full font-mono text-xs bg-base-200/50"
								/>
								<button class="btn btn-primary btn-sm px-4" onclick={() => copyToClipboard(publicExportStatus.url!)}>
									{copied ? 'Copied!' : 'Copy'}
								</button>
							</div>
						</div>
					{/if}

					<div class="flex items-center gap-3 mt-4">
						{#if publicExportStatus.enabled}
							<button class="btn btn-outline btn-error btn-sm" onclick={disablePublicExport}>Disable Link</button>
							<button class="btn btn-outline btn-sm" onclick={regeneratePublicExport}>Regenerate Slug</button>
						{:else}
							<button class="btn btn-primary btn-sm" onclick={enablePublicExport}>Enable Public Export</button>
						{/if}
					</div>
				</div>
			</div>

			<!-- Section 2C: System Utilities -->
			<div class="card border border-base-200 bg-base-100 shadow-sm">
				<div class="card-body gap-4 p-5">
					<div class="flex items-start justify-between">
						<div>
							<h2 class="card-title text-base font-bold">System Utilities</h2>
							<p class="text-xs text-base-content/60 leading-normal mt-0.5">
								Export backups or reset account data.
							</p>
						</div>
						<span class="text-xl shrink-0" aria-hidden="true">🛠️</span>
					</div>

					<p class="text-xs text-base-content/70 leading-relaxed">
						Perform localized database backups, restore complete account snapshots, or wipe current progression slates.
					</p>

					<div class="grid gap-2 grid-cols-2 mt-2">
						<a href="/backup" class="btn btn-outline btn-sm min-h-10">
							💾 Backup Tools
						</a>
						<a href="/setup" class="btn btn-outline btn-sm min-h-10">
							🛠️ Setup Tools
						</a>
					</div>
				</div>
			</div>

			<!-- Section 2D: Roster Snapshot (Read-Only) -->
			<div class="card border border-base-200 bg-base-100 shadow-sm">
				<div class="card-body gap-4 p-5">
					<h2 class="card-title text-base font-bold">Roster Snapshot</h2>
					<p class="text-xs text-base-content/60 leading-normal">
						Derived progression metrics automatically exported to your AI roster JSON.
					</p>

					<div class="divide-y divide-base-200">
						<div class="flex items-center justify-between py-2.5">
							<span class="text-sm font-medium text-base-content/70">Owned characters</span>
							<span class="font-bold text-base-content tabular-nums">{formatNumber(data.derived.total_owned_characters)}</span>
						</div>
						<div class="flex items-center justify-between py-2.5">
							<span class="text-sm font-medium text-base-content/70">Owned weapons</span>
							<span class="font-bold text-base-content tabular-nums">{formatNumber(data.derived.total_owned_weapons)}</span>
						</div>
						<div class="flex items-center justify-between py-2.5">
							<span class="text-sm font-medium text-base-content/70">Owned summons</span>
							<span class="font-bold text-base-content tabular-nums">{formatNumber(data.derived.total_owned_summons)}</span>
						</div>
						<div class="flex items-center justify-between py-2.5">
							<span class="text-sm font-medium text-base-content/70">Grids configured</span>
							<span class="font-bold text-base-content tabular-nums">{formatNumber(data.derived.grids_configured)}</span>
						</div>
						<div class="flex items-center justify-between py-2.5">
							<span class="text-sm font-medium text-base-content/70">Grids empty</span>
							<span class="font-bold text-base-content tabular-nums">{formatNumber(data.derived.grids_empty)}</span>
						</div>
						<div class="flex items-center justify-between py-2.5">
							<span class="text-sm font-medium text-base-content/70">Teams complete</span>
							<span class="font-bold text-base-content tabular-nums">{formatNumber(data.derived.teams_complete)}</span>
						</div>
						<div class="flex items-center justify-between py-2.5">
							<span class="text-sm font-medium text-base-content/70">Teams incomplete</span>
							<span class="font-bold text-base-content tabular-nums">{formatNumber(data.derived.teams_incomplete)}</span>
						</div>
					</div>

					<div class="rounded-lg bg-base-200/55 p-3 text-[11px] leading-relaxed text-base-content/65 border border-base-200">
						<strong>Notice:</strong> Counts reflect your roster at last page load. These metrics do not live-update as you edit the settings form.
					</div>
				</div>
			</div>
		</div>
	</div>
</div>
