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

	// Derived completion counts for badges
	const eternalsObtained = $derived(eternalsList.filter((x: any) => x.obtained).length);
	const evokersObtained = $derived(evokersList.filter((x: any) => x.obtained).length);
	const sandboxUnlocked = $derived(sandboxZonesList.filter((x: any) => x.unlocked).length);
	const proudCleared = $derived(proudQuestsList.filter((x: any) => x.cleared).length);

	const isRosterEmpty = $derived(
		(data.derived.total_owned_characters ?? 0) === 0 &&
		(data.derived.total_owned_weapons ?? 0) === 0 &&
		(data.derived.total_owned_summons ?? 0) === 0
	);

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
		setMutationStatus('saving', 'Enabling public profile...');
		try {
			const res = await fetch('/api/settings/public-export/enable', { method: 'POST' });
			if (!res.ok) throw new Error('Failed to enable public profile.');
			publicExportStatus = await res.json() as any;
			setMutationStatus('success', 'Public profile enabled.');
		} catch (err: any) {
			setMutationStatus('error', err.message);
		}
	}

	async function disablePublicExport() {
		setMutationStatus('saving', 'Disabling public profile...');
		try {
			const res = await fetch('/api/settings/public-export/disable', { method: 'POST' });
			if (!res.ok) throw new Error('Failed to disable public profile.');
			publicExportStatus = await res.json() as any;
			setMutationStatus('success', 'Public profile disabled.');
		} catch (err: any) {
			setMutationStatus('error', err.message);
		}
	}

	async function regeneratePublicExport() {
		if (!confirm('Are you sure you want to regenerate your public profile link? Your old link will immediately stop working.')) return;
		setMutationStatus('saving', 'Regenerating public profile link...');
		try {
			const res = await fetch('/api/settings/public-export/regenerate', { method: 'POST' });
			if (!res.ok) throw new Error('Failed to regenerate public profile link.');
			publicExportStatus = await res.json() as any;
			setMutationStatus('success', 'Public profile link regenerated.');
		} catch (err: any) {
			setMutationStatus('error', err.message);
		}
	}
</script>

<svelte:head>
	<title>Account | Mikhagbf Roster Manager</title>
	<meta name="description" content="Manage your player profile, account session, public sharing, backups, and GBF progression settings." />
</svelte:head>

<div class="max-w-5xl space-y-6">
	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Account' }]} />

	<PageHeader
		title="Account"
		category="Settings"
		description="Manage your player profile, sharing, backup, and session."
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

	<div class="grid gap-6 md:grid-cols-2">
		<!-- Card 1: Player Profile -->
		<div class="card border border-base-200 bg-base-100 shadow-sm">
			<div class="card-body gap-5 p-5">
				<div class="flex items-center justify-between">
					<h2 class="card-title text-base font-bold">Player Profile</h2>
					<span class="text-xl shrink-0" aria-hidden="true">👤</span>
				</div>
				<p class="text-xs text-base-content/60">Profile details feed directly into your AI export. Saved automatically on blur.</p>

				<div class="grid gap-4 sm:grid-cols-2">
					<div class="form-control w-full">
						<label for="profile-rank" class="label pb-1">
							<span class="label-text font-semibold text-xs">Rank</span>
						</label>
						<input
							id="profile-rank"
							type="number"
							min="1"
							class="input input-bordered input-sm min-h-10 w-full"
							placeholder="e.g. 300"
							bind:value={rank}
							onblur={(e) => handleBlur('rank', e.currentTarget.value)}
						/>
					</div>

					<div class="form-control w-full">
						<label for="profile-master-level" class="label pb-1">
							<span class="label-text font-semibold text-xs">Master Level</span>
						</label>
						<input
							id="profile-master-level"
							type="number"
							min="0"
							max="30"
							class="input input-bordered input-sm min-h-10 w-full"
							placeholder="e.g. 30"
							bind:value={master_level}
							onblur={(e) => handleBlur('master_level', e.currentTarget.value)}
						/>
					</div>
				</div>

				<div class="form-control w-full">
					<label for="profile-class" class="label pb-1">
						<span class="label-text font-semibold text-xs">Default MC Class</span>
					</label>
					<input
						id="profile-class"
						type="text"
						maxlength="64"
						class="input input-bordered input-sm min-h-10 w-full"
						placeholder="e.g. Lumberjack, Relic Buster, Kengo"
						bind:value={default_mc_class}
						onblur={(e) => handleBlur('default_mc_class', e.currentTarget.value)}
					/>
				</div>

				<div class="form-control rounded-lg border border-base-200 bg-base-200/20 p-3">
					<label class="label cursor-pointer justify-start gap-3 p-0">
						<input
							id="profile-hard-mode"
							type="checkbox"
							checked={hard_mode_unlocked}
							class="toggle toggle-primary toggle-xs"
							onchange={handleCheckboxChange}
						/>
						<span class="label-text font-bold text-xs text-base-content">Hard Mode Unlocked</span>
					</label>
					<p class="mt-1 text-[10px] leading-tight text-base-content/60">
						Signify you have unlocked skips or pro-skips for daily hard host raids.
					</p>
				</div>

				<div class="form-control w-full">
					<label for="profile-unite-tier" class="label pb-1">
						<span class="label-text font-semibold text-xs">Unite & Fight Tier</span>
					</label>
					<select
						id="profile-unite-tier"
						class="select select-bordered select-sm min-h-10 w-full"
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

				<div class="form-control w-full">
					<label for="profile-notes" class="label pb-1">
						<span class="label-text font-semibold text-xs">Notes</span>
					</label>
					<textarea
						id="profile-notes"
						maxlength="500"
						class="textarea textarea-bordered min-h-[5rem] text-sm leading-normal w-full"
						placeholder="e.g. Main account progression focus, whale-adjacent..."
						bind:value={notes}
						onblur={(e) => handleBlur('notes', e.currentTarget.value)}
					></textarea>
				</div>
			</div>
		</div>

		<div class="space-y-6">
			<!-- Card 2: Session -->
			<div class="card border border-base-200 bg-base-100 shadow-sm">
				<div class="card-body gap-4 p-5">
					<div class="flex items-start justify-between">
						<div>
							<h2 class="card-title text-base font-bold">Session</h2>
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

					<div class="mt-2 border-t border-base-200/60 pt-4">
						<form method="POST" action="/logout" class="w-full">
							<button type="submit" class="btn btn-error btn-outline btn-sm w-full min-h-10">
								Log out of browser
							</button>
						</form>
						<p class="mt-2 text-[11px] text-base-content/65 text-center leading-relaxed">
							Logout clears your browser session. Your roster data remains securely saved.
						</p>
					</div>
				</div>
			</div>

			<!-- Card 3: Share Roster -->
			<div class="card border border-base-200 bg-base-100 shadow-sm">
				<div class="card-body gap-4 p-5">
					<div class="flex items-start justify-between">
						<div>
							<h2 class="card-title text-base font-bold">Share Roster</h2>
							<p class="text-xs text-base-content/60 leading-normal mt-1">
								Create a read-only public profile that shows your roster counts, progression, and selected setup summaries. Raw AI export access remains available separately.
							</p>
						</div>
						<div class="badge {publicExportStatus.enabled ? 'badge-success text-success-content' : 'badge-ghost'} badge-sm font-semibold border-none">
							{publicExportStatus.enabled ? 'Enabled' : 'Disabled'}
						</div>
					</div>
					<p class="text-[11px] leading-relaxed text-base-content/65">
						Disabled links still keep their slug, but only enabled links resolve publicly.
					</p>

					{#if publicExportStatus.enabled && publicExportStatus.url}
						<div class="form-control mt-2">
							<label for="public-export-url" class="label pb-1">
								<span class="label-text font-semibold text-[10px] uppercase tracking-wider text-base-content/50">Public profile URL</span>
							</label>
							<input
								id="public-export-url"
								type="text"
								readonly
								value={publicExportStatus.url}
								class="input input-bordered input-xs min-h-9 w-full font-mono text-xs bg-base-200/50"
							/>
						</div>

						<div class="flex flex-col gap-2 sm:flex-row">
							<a href={publicExportStatus.url} class="btn btn-primary btn-xs min-h-9 w-full px-4 sm:w-auto">
								Open public profile
							</a>
							<button class="btn btn-outline btn-xs min-h-9 w-full px-4 sm:w-auto" onclick={() => copyToClipboard(publicExportStatus.url!)}>
								{copied ? 'Copied!' : 'Copy public profile link'}
							</button>
						</div>
						<a href={`${publicExportStatus.url}/json`} class="btn btn-ghost btn-xs min-h-9 w-full sm:w-auto">
							View raw export
						</a>
					{/if}

					<div class="mt-4 flex flex-col gap-2 sm:flex-row">
						{#if publicExportStatus.enabled}
							<button class="btn btn-outline btn-warning btn-xs min-h-9 w-full sm:flex-1" onclick={disablePublicExport}>Disable sharing</button>
							<button class="btn btn-outline btn-xs min-h-9 w-full sm:flex-1" onclick={regeneratePublicExport}>Regenerate link</button>
						{:else}
							<button class="btn btn-primary btn-sm min-h-10 w-full" onclick={enablePublicExport}>Enable public profile</button>
						{/if}
					</div>
				</div>
			</div>

			<!-- Card 4: Data Management -->
			<div class="card border border-base-200 bg-base-100 shadow-sm">
				<div class="card-body gap-4 p-5">
					<div class="flex items-start justify-between">
						<div>
							<h2 class="card-title text-base font-bold">Data Management</h2>
							<p class="text-xs text-base-content/60 leading-normal mt-0.5">
								Export backups or reset account data.
							</p>
						</div>
						<span class="text-xl shrink-0" aria-hidden="true">🛠️</span>
					</div>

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
		</div>
	</div>

	<!-- Progression Section -->
	<div class="space-y-4 pt-4">
		<div class="flex items-center gap-3">
			<h2 class="text-lg font-bold">Progression Data</h2>
			<div class="h-px flex-1 bg-base-200"></div>
		</div>

		<div class="space-y-3">
			<details class="collapse collapse-arrow border border-base-200 bg-base-100 shadow-sm">
				<summary class="collapse-title text-sm font-semibold flex items-center justify-between pr-12">
					<span>Eternals Progression</span>
					<div class="badge badge-sm badge-outline font-normal ml-auto mr-2">{eternalsObtained} / 12</div>
				</summary>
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

			<details class="collapse collapse-arrow border border-base-200 bg-base-100 shadow-sm">
				<summary class="collapse-title text-sm font-semibold flex items-center justify-between pr-12">
					<span>Evokers Progression</span>
					<div class="badge badge-sm badge-outline font-normal ml-auto mr-2">{evokersObtained} / 10</div>
				</summary>
				<div class="collapse-content overflow-x-auto p-4 pt-0">
					<table class="table table-sm w-full">
						<thead>
							<tr>
								<th class="w-1/3">Name</th>
								<th class="w-1/12 text-center">Obtained</th>
								<th class="w-1/6 text-center">Uncap</th>
								<th class="w-1/12 text-center">Summon</th>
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

			<details class="collapse collapse-arrow border border-base-200 bg-base-100 shadow-sm">
				<summary class="collapse-title text-sm font-semibold flex items-center justify-between pr-12">
					<span>Replicard Sandbox Zones</span>
					<div class="badge badge-sm badge-outline font-normal ml-auto mr-2">{sandboxUnlocked} / 6</div>
				</summary>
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

			<details class="collapse collapse-arrow border border-base-200 bg-base-100 shadow-sm">
				<summary class="collapse-title text-sm font-semibold flex items-center justify-between pr-12">
					<span>Proud Mode Quests</span>
					<div class="badge badge-sm badge-outline font-normal ml-auto mr-2">{proudCleared} / 6</div>
				</summary>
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
	</div>

	<!-- Roster Snapshot -->
	<div class="card border border-base-200 bg-base-100 shadow-sm">
		<div class="card-body gap-4 p-5">
			<div class="flex items-center justify-between">
				<h2 class="card-title text-base font-bold">Roster Snapshot</h2>
				<span class="text-xs text-base-content/50 font-normal">Derived metrics for AI advice</span>
			</div>

			{#if isRosterEmpty}
				<div class="bg-base-200/40 rounded-xl p-8 text-center border border-dashed border-base-300">
					<div class="text-4xl mb-3" aria-hidden="true">📭</div>
					<h3 class="text-lg font-bold">Your roster is currently empty</h3>
					<p class="text-sm text-base-content/70 mt-2 max-w-sm mx-auto">
						Start by syncing your data from the GBF Wiki to unlock full AI analysis and progression tracking.
					</p>
					<div class="mt-6">
						<a href="/sync-tool" class="btn btn-primary btn-sm px-6">Go to Sync Tool</a>
					</div>
				</div>
			{:else}
				<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
					<div class="p-3 bg-base-200/30 rounded-lg border border-base-200">
						<p class="text-[10px] font-bold uppercase tracking-wider text-base-content/50">Characters</p>
						<p class="text-2xl font-black tabular-nums mt-1">{formatNumber(data.derived.total_owned_characters)}</p>
					</div>
					<div class="p-3 bg-base-200/30 rounded-lg border border-base-200">
						<p class="text-[10px] font-bold uppercase tracking-wider text-base-content/50">Weapons</p>
						<p class="text-2xl font-black tabular-nums mt-1">{formatNumber(data.derived.total_owned_weapons)}</p>
					</div>
					<div class="p-3 bg-base-200/30 rounded-lg border border-base-200">
						<p class="text-[10px] font-bold uppercase tracking-wider text-base-content/50">Summons</p>
						<p class="text-2xl font-black tabular-nums mt-1">{formatNumber(data.derived.total_owned_summons)}</p>
					</div>
					<div class="p-3 bg-base-200/30 rounded-lg border border-base-200">
						<p class="text-[10px] font-bold uppercase tracking-wider text-base-content/50">Complete Teams</p>
						<p class="text-2xl font-black tabular-nums mt-1">{formatNumber(data.derived.teams_complete)}</p>
					</div>
				</div>

				<div class="grid gap-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 mt-2">
					<div class="text-[11px] flex items-center gap-2">
						<span class="text-base-content/50">Grids Configured:</span>
						<span class="font-bold">{formatNumber(data.derived.grids_configured)}</span>
					</div>
					<div class="text-[11px] flex items-center gap-2">
						<span class="text-base-content/50">Grids Empty:</span>
						<span class="font-bold">{formatNumber(data.derived.grids_empty)}</span>
					</div>
					<div class="text-[11px] flex items-center gap-2">
						<span class="text-base-content/50">Teams Incomplete:</span>
						<span class="font-bold">{formatNumber(data.derived.teams_incomplete)}</span>
					</div>
				</div>
			{/if}

			<div class="rounded-lg bg-base-200/55 p-3 text-[11px] leading-relaxed text-base-content/65 border border-base-200 mt-2">
				<strong>Notice:</strong> Snapshot metrics are calculated at last page load and do not live-update as you edit progression tables.
			</div>
		</div>
	</div>
</div>
