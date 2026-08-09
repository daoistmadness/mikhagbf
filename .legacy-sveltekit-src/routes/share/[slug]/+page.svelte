<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const title = $derived(data.share.metaTitle);
	const description = $derived(data.share.metaDescription);
	const structuredData = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'ProfilePage',
			name: title,
			description,
			url: data.share.canonicalUrl
		}).replace(/</g, '\\u003c')
	);

	let shareStatus = $state('');
	let rawStatus = $state('');
	let rawBusy = $state(false);
	let shareTimer: ReturnType<typeof setTimeout> | null = null;
	let rawTimer: ReturnType<typeof setTimeout> | null = null;

	function setShareStatus(message: string) {
		shareStatus = message;
		if (shareTimer) clearTimeout(shareTimer);
		shareTimer = setTimeout(() => {
			shareStatus = '';
		}, 2000);
	}

	function setRawStatus(message: string) {
		rawStatus = message;
		if (rawTimer) clearTimeout(rawTimer);
		rawTimer = setTimeout(() => {
			rawStatus = '';
		}, 2500);
	}

	async function loadRawExportText() {
		if (!data.share.rawExportUrl) {
			throw new Error('Raw export is unavailable.');
		}

		const response = await fetch(data.share.rawExportUrl, { headers: { Accept: 'application/json' } });
		if (!response.ok) {
			throw new Error(`Failed to load raw export (${response.status}).`);
		}

		return await response.text();
	}

	async function copyShareLink() {
		if (!data.share.url) return;
		try {
			await navigator.clipboard.writeText(data.share.url);
			setShareStatus('Public profile link copied.');
		} catch {
			setShareStatus('Failed to copy public profile link.');
		}
	}

	async function copyRawJson() {
		rawBusy = true;
		try {
			const text = await loadRawExportText();
			await navigator.clipboard.writeText(text);
			setRawStatus('Raw export JSON copied.');
		} catch (error) {
			setRawStatus(error instanceof Error ? error.message : 'Failed to copy raw export.');
		} finally {
			rawBusy = false;
		}
	}

	async function downloadRawJson() {
		rawBusy = true;
		try {
			const text = await loadRawExportText();
			const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
			const url = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = url;
			link.download = 'gbf_profile.json';
			link.click();
			URL.revokeObjectURL(url);
			setRawStatus('Raw export download started.');
		} catch (error) {
			setRawStatus(error instanceof Error ? error.message : 'Failed to download raw export.');
		} finally {
			rawBusy = false;
		}
	}
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={data.share.canonicalUrl} />
	<meta name="robots" content="index, follow" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Mikhagbf" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={data.share.canonicalUrl} />
	<meta property="og:image" content={data.share.ogImageUrl} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="Mikhagbf - GBF Roster & Grid Manager" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={data.share.ogImageUrl} />
	{@html `<script type="application/ld+json">${structuredData}</script>`}
</svelte:head>

<div class="mx-auto max-w-6xl space-y-6 py-6 px-4 sm:py-8 text-base-content">
	<section class="card border border-base-300 bg-base-100 shadow-sm">
		<div class="card-body gap-4 p-5 sm:p-6">
				<div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
					<div class="min-w-0 space-y-2">
						<div class="flex flex-wrap items-center gap-2">
							<h1 class="text-3xl font-bold tracking-tight">Shared GBF Profile</h1>
						<span class="badge badge-outline">Read only</span>
						{#if data.share.enabled}
							<span class="badge badge-success badge-outline">Public share enabled</span>
						{/if}
					</div>
					<p class="text-sm text-base-content/70">
						A read-only GBF roster profile shared from Mikhagbf Roster Manager.
					</p>
					<p class="text-sm text-base-content/70">
						Use this page to view account progress, roster counts, and selected setup summaries without needing to log in.
					</p>
					</div>

				<div class="flex shrink-0 flex-col gap-2 sm:items-end">
					{#if data.share.url}
						<a href={data.share.url} class="btn btn-primary w-full sm:w-auto">Open public profile</a>
						<button type="button" class="btn btn-outline w-full sm:w-auto" onclick={copyShareLink}>Copy public profile link</button>
					{/if}
				</div>
			</div>

			{#if shareStatus}
				<div class="alert alert-info border-base-300 bg-base-200/50">
					<span class="text-sm text-base-content">{shareStatus}</span>
				</div>
			{/if}

			{#if data.share.url}
				<div class="alert alert-info border-base-300 bg-base-200/50">
					<div class="space-y-1">
						<p class="font-semibold text-base-content">Read-only profile context</p>
						<p class="text-sm text-base-content/70">
							The profile is public and view-only. Raw AI-ready JSON remains available separately for external tools.
						</p>
					</div>
				</div>
			{/if}
		</div>
	</section>

	<section class="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
		<div class="card border border-base-300 bg-base-100 shadow-sm">
			<div class="card-body gap-4 p-5 sm:p-6">
				<div class="flex items-center justify-between gap-3">
					<div>
						<h2 class="card-title text-lg">Profile basics</h2>
						<p class="text-sm text-base-content/70">Core account details intended for public display.</p>
					</div>
					<span class="badge badge-outline">Public</span>
				</div>

				<div class="stats stats-vertical gap-2 bg-base-100 shadow-sm sm:stats-horizontal">
					<div class="stat">
						<div class="stat-title">Rank</div>
						<div class="stat-value text-2xl">{data.profile.rank ?? '—'}</div>
					</div>
					<div class="stat">
						<div class="stat-title">Master Level</div>
						<div class="stat-value text-2xl">{data.profile.masterLevel ?? '—'}</div>
					</div>
					<div class="stat">
						<div class="stat-title">Default MC Class</div>
						<div class="stat-value text-lg break-words">{data.profile.defaultMcClass ?? 'Not set'}</div>
					</div>
					<div class="stat">
						<div class="stat-title">Hard Mode</div>
						<div class="stat-value text-lg">{data.profile.hardModeUnlocked ? 'Unlocked' : 'Locked'}</div>
					</div>
					<div class="stat">
						<div class="stat-title">Unite &amp; Fight</div>
						<div class="stat-value text-lg">{data.profile.uniteTier ?? 'Unranked'}</div>
					</div>
				</div>
			</div>
		</div>

		<div class="card border border-base-300 bg-base-100 shadow-sm">
			<div class="card-body gap-4 p-5 sm:p-6">
				<div>
					<h2 class="card-title text-lg">Roster summary</h2>
					<p class="text-sm text-base-content/70">High-level counts from the shared roster snapshot.</p>
				</div>

				<div class="stats stats-vertical bg-base-100 shadow-sm sm:stats-horizontal">
					<div class="stat">
						<div class="stat-title">Characters owned</div>
						<div class="stat-value text-2xl">{data.summary.ownedCharacters}</div>
					</div>
					<div class="stat">
						<div class="stat-title">Weapons tracked</div>
						<div class="stat-value text-2xl">{data.summary.weaponsTracked}</div>
					</div>
					<div class="stat">
						<div class="stat-title">Summons tracked</div>
						<div class="stat-value text-2xl">{data.summary.summonsTracked}</div>
					</div>
				</div>

				<div class="grid gap-3 sm:grid-cols-3">
					<div class="rounded-box border border-base-300 bg-base-200 p-3">
						<p class="text-xs uppercase tracking-wide text-base-content/60">Grids</p>
						<p class="mt-1 text-2xl font-bold">{data.summary.gridsConfigured}</p>
					</div>
					<div class="rounded-box border border-base-300 bg-base-200 p-3">
						<p class="text-xs uppercase tracking-wide text-base-content/60">Teams complete</p>
						<p class="mt-1 text-2xl font-bold">{data.summary.teamsComplete}</p>
					</div>
					<div class="rounded-box border border-base-300 bg-base-200 p-3">
						<p class="text-xs uppercase tracking-wide text-base-content/60">Teams incomplete</p>
						<p class="mt-1 text-2xl font-bold">{data.summary.teamsIncomplete}</p>
					</div>
				</div>
			</div>
		</div>
	</section>

	<section class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
		<div class="card border border-base-300 bg-base-100 shadow-sm">
			<div class="card-body gap-3 p-5">
				<div class="flex items-center justify-between gap-2">
					<h2 class="card-title text-base">Eternals</h2>
					<span class="badge badge-outline">{data.progression.eternals.obtained} / {data.progression.eternals.total}</span>
				</div>
				<p class="text-sm text-base-content/70">Progress toward the full Eternal roster.</p>
			</div>
		</div>
		<div class="card border border-base-300 bg-base-100 shadow-sm">
			<div class="card-body gap-3 p-5">
				<div class="flex items-center justify-between gap-2">
					<h2 class="card-title text-base">Evokers</h2>
					<span class="badge badge-outline">{data.progression.evokers.obtained} / {data.progression.evokers.total}</span>
				</div>
				<p class="text-sm text-base-content/70">Summon-related progression and recruitment status.</p>
			</div>
		</div>
		<div class="card border border-base-300 bg-base-100 shadow-sm">
			<div class="card-body gap-3 p-5">
				<div class="flex items-center justify-between gap-2">
					<h2 class="card-title text-base">Sandbox</h2>
					<span class="badge badge-outline">{data.progression.sandbox.unlocked} / {data.progression.sandbox.total}</span>
				</div>
				<p class="text-sm text-base-content/70">Replicard zones unlocked and cleared.</p>
			</div>
		</div>
		<div class="card border border-base-300 bg-base-100 shadow-sm">
			<div class="card-body gap-3 p-5">
				<div class="flex items-center justify-between gap-2">
					<h2 class="card-title text-base">Proud quests</h2>
					<span class="badge badge-outline">{data.progression.proudQuests.cleared} / {data.progression.proudQuests.total}</span>
				</div>
				<p class="text-sm text-base-content/70">High-difficulty quest clears tracked in the account.</p>
			</div>
		</div>
	</section>

	<section class="grid gap-4 xl:grid-cols-2">
		<div class="card border border-base-300 bg-base-100 shadow-sm">
			<div class="card-body gap-4 p-5 sm:p-6">
				<div>
					<h2 class="card-title text-lg">Featured grids</h2>
					<p class="text-sm text-base-content/70">A small selection of saved element setups.</p>
				</div>

				{#if data.featuredGrids.length > 0}
					<div class="grid gap-3 sm:grid-cols-2">
						{#each data.featuredGrids as grid (grid.id)}
							<div class="rounded-box border border-base-300 bg-base-200 p-4">
								<div class="flex flex-wrap items-center gap-2">
									<span class="badge badge-primary badge-outline">{grid.element}</span>
									<span class="badge badge-ghost">{grid.category}</span>
									{#if grid.highlanderReady}
										<span class="badge badge-success badge-outline">Highlander ready</span>
									{:else if grid.highlanderEnabled}
										<span class="badge badge-warning badge-outline">Highlander on</span>
									{/if}
								</div>
								<p class="mt-3 text-base font-semibold text-base-content">{grid.name}</p>
								<p class="mt-1 text-sm text-base-content/70">
									{grid.weaponSlots} weapon slots, {grid.summonSlots} summon slots.
								</p>
							</div>
						{/each}
					</div>
				{:else}
					<div class="alert alert-info border-base-300">
						<span class="text-sm">No saved grids are public yet.</span>
					</div>
				{/if}
			</div>
		</div>

		<div class="card border border-base-300 bg-base-100 shadow-sm">
			<div class="card-body gap-4 p-5 sm:p-6">
				<div>
					<h2 class="card-title text-lg">Created teams</h2>
					<p class="text-sm text-base-content/70">Team setups and linked grids visible on the public profile.</p>
				</div>

				{#if data.featuredTeams.length > 0}
					<div class="grid gap-3 sm:grid-cols-2">
						{#each data.featuredTeams as team (team.id)}
							<div class="rounded-box border border-base-300 bg-base-200 p-4">
								<div class="flex flex-wrap items-center gap-2">
									<span class="badge badge-primary badge-outline">{team.element}</span>
									{#if team.isComplete}
										<span class="badge badge-success badge-outline">Complete</span>
									{:else}
										<span class="badge badge-warning badge-outline">Incomplete</span>
									{/if}
								</div>
								<p class="mt-3 text-base font-semibold text-base-content">{team.name}</p>
								<p class="mt-1 text-sm text-base-content/70">
									{team.characterCount} characters
									{#if team.linkedGridName}
										· linked to {team.linkedGridName}
									{/if}
								</p>
								{#if !team.isComplete && team.missingSetup.length > 0}
									<p class="mt-2 text-xs text-base-content/60">
										Missing: {team.missingSetup.join(', ')}
									</p>
								{/if}
							</div>
						{/each}
					</div>
				{:else}
					<div class="alert alert-info border-base-300">
						<span class="text-sm">No teams have been shared yet.</span>
					</div>
				{/if}
			</div>
		</div>
	</section>

	<section class="card border border-base-300 bg-base-100 shadow-sm">
		<div class="card-body gap-4 p-5 sm:p-6">
			<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h2 class="card-title text-lg">Need the AI-ready export?</h2>
					<p class="text-sm text-base-content/70">
						The public profile is designed for viewing. Use the raw export only when you want to paste the roster into an external analysis tool.
					</p>
				</div>
				<span class="badge badge-outline">Raw JSON</span>
			</div>

			<div class="flex flex-col gap-2 sm:flex-row">
				{#if data.share.rawExportUrl}
					<a href={data.share.rawExportUrl} class="btn btn-primary w-full sm:w-auto">View raw export</a>
					<button type="button" class="btn btn-outline w-full sm:w-auto" disabled={rawBusy} onclick={copyRawJson}>Copy JSON</button>
					<button type="button" class="btn btn-outline w-full sm:w-auto" disabled={rawBusy} onclick={downloadRawJson}>Download JSON</button>
				{/if}
			</div>

			{#if rawStatus}
				<div class="alert alert-info border-base-300">
					<span class="text-sm">{rawStatus}</span>
				</div>
			{/if}
		</div>
	</section>
</div>
