<svelte:options runes={false} />

<script lang="ts">
	import { apiFetch } from '$lib/api';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import MutationStatus from '$lib/components/MutationStatus.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';

	const RESET_CONFIRMATION = 'RESET TO CLEAN SLATE';
	const SEED_CONFIRMATION = 'CREATE SIMPLE ACCOUNT';

	let mutationStatus: 'idle' | 'saving' | 'success' | 'error' = 'idle';
	let mutationMessage = '';
	let statusTimer: ReturnType<typeof setTimeout> | null = null;

	let resetPhrase = '';
	let resetChecked = false;
	let resetting = false;

	let seedPhrase = '';
	let seedChecked = false;
	let seeding = false;

	$: canReset = resetChecked && resetPhrase === RESET_CONFIRMATION && !resetting && !seeding;
	$: canSeed = seedChecked && seedPhrase === SEED_CONFIRMATION && !resetting && !seeding;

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

	async function handleReset() {
		if (!canReset) return;
		resetting = true;
		setMutationStatus('saving', 'Resetting account to clean slate...');

		try {
			await apiFetch('/api/setup/clear-account', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ confirmation: resetPhrase })
			});
			setMutationStatus('success', 'Account data cleared.');
			resetPhrase = '';
			resetChecked = false;
		} catch (err: any) {
			setMutationStatus('error', err.message || 'Failed to reset account.');
		} finally {
			resetting = false;
		}
	}

	async function handleSeed() {
		if (!canSeed) return;
		seeding = true;
		setMutationStatus('saving', 'Initializing starter account...');

		try {
			await apiFetch('/api/setup/create-simple-account', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ confirmation: seedPhrase })
			});
			setMutationStatus('success', 'Starter account initialized.');
			seedPhrase = '';
			seedChecked = false;
		} catch (err: any) {
			setMutationStatus('error', err.message || 'Failed to initialize starter account.');
		} finally {
			seeding = false;
		}
	}
</script>

<svelte:head>
	<title>Setup | Mikhagbf</title>
	<meta
		name="description"
		content="Initialize or reset your GBF roster account."
	/>
</svelte:head>

<div class="max-w-7xl space-y-6">
	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Setup' }]} />

	<PageHeader
		title="Account Setup"
		category="Destructive User Utilities"
		description="Account-scoped reset and starter utilities for first-time setup, local QA, or intentionally starting over."
	/>

	<MutationStatus state={mutationStatus} message={mutationMessage} />

	<section class="alert alert-warning items-start text-sm">
		<div>
			<p class="font-bold">Export a backup first if this account contains data you may want to recover.</p>
			<p>
				These utilities are destructive and scoped to your account. They do not delete the shared character, weapon, or summon registry, but they can replace your ownership, copy, grid, team, task, and progression state.
			</p>
			<a href="/backup" class="btn btn-warning btn-sm mt-3 min-h-10">Open Backup Tools</a>
		</div>
	</section>

	<section class="grid gap-6 lg:grid-cols-2">
		<!-- Section 1: Reset to Clean Slate -->
		<div class="card border border-error/30 bg-base-100 shadow-sm">
			<div class="card-body gap-4 p-5">
				<div>
					<h2 class="card-title text-lg text-error">Reset to Clean Slate</h2>
					<p class="mt-1 text-sm leading-relaxed text-base-content/70">
						Permanently wipes your ownership, copy-state, grids, teams, recurring task state, profile, and progression data. The shared character, weapon, and summon registry is preserved so you can re-sync and rebuild. This cannot be undone from the app.
					</p>
				</div>

				<label class="form-control">
					<span class="label pb-1 text-sm font-semibold">Confirmation phrase</span>
					<input
						type="text"
						class="input input-bordered min-h-11 font-mono text-sm"
						placeholder={RESET_CONFIRMATION}
						bind:value={resetPhrase}
						disabled={resetting || seeding}
					/>
				</label>

				<label class="flex min-h-11 items-start gap-3 rounded-md border border-error/20 bg-error/5 p-3 text-sm cursor-pointer">
					<input
						type="checkbox"
						class="checkbox checkbox-error mt-0.5"
						bind:checked={resetChecked}
						disabled={resetting || seeding}
					/>
					<span class="text-error-content font-medium">
						I understand this permanently deletes my account-managed roster, copy, grid, team, task, and progression data.
					</span>
				</label>

				<button type="button" class="btn btn-error min-h-11 w-full" on:click={handleReset} disabled={!canReset}>
					{resetting ? 'Resetting...' : 'Reset Account'}
				</button>
			</div>
		</div>

		<!-- Section 2: Create Simple Account -->
		<div class="card border border-warning/30 bg-base-100 shadow-sm">
			<div class="card-body gap-4 p-5">
				<div>
					<h2 class="card-title text-lg text-warning">Create Simple Account</h2>
					<p class="mt-1 text-sm leading-relaxed text-base-content/70">
						First clears your current account-managed data, then initializes a clean Rank 120 Wind Omega starter setup. Use this when you want a realistic mid-game baseline for testing, onboarding, or starting fresh.
					</p>
				</div>

				<label class="form-control">
					<span class="label pb-1 text-sm font-semibold">Confirmation phrase</span>
					<input
						type="text"
						class="input input-bordered min-h-11 font-mono text-sm"
						placeholder={SEED_CONFIRMATION}
						bind:value={seedPhrase}
						disabled={resetting || seeding}
					/>
				</label>

				<label class="flex min-h-11 items-start gap-3 rounded-md border border-warning/20 bg-warning/5 p-3 text-sm cursor-pointer">
					<input
						type="checkbox"
						class="checkbox checkbox-warning mt-0.5"
						bind:checked={seedChecked}
						disabled={resetting || seeding}
					/>
					<span class="text-warning-content font-medium">
						I understand this clears my current account state before creating the Rank 120 Wind Omega starter account.
					</span>
				</label>

				<button type="button" class="btn btn-warning min-h-11 w-full" on:click={handleSeed} disabled={!canSeed}>
					{seeding ? 'Initializing...' : 'Initialize Starter Account'}
				</button>
			</div>
		</div>
	</section>

	{#if mutationStatus === 'success'}
		<section class="mt-12 flex justify-center border-t border-base-200 pt-8 pb-4">
			<div class="flex flex-wrap justify-center gap-3 text-sm">
				<a href="/" class="btn btn-primary btn-sm min-h-10">Return to Dashboard</a>
				<a href="/sync-tool" class="btn btn-outline btn-sm min-h-10">Open Sync Tool</a>
				<a href="/export" class="btn btn-outline btn-sm min-h-10">Open Export</a>
			</div>
		</section>
	{/if}
</div>
