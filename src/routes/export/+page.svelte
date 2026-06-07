<script lang="ts">
	import { onMount } from 'svelte';
	import type { PageData } from './$types';
	import { apiFetch } from '$lib/api';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import {
		buildFullPrompt,
		getQuestionPlaceholder,
		type PromptIntent,
		type PromptModel
	} from '$lib/prompt-builder';

	export let data: PageData;

	const exportScopes = [
		{ value: 'full', label: 'Full account export', needsElement: false, description: 'Best for a complete AI roster review. Largest payload.' },
		{ value: 'owned-characters', label: 'Owned characters only', needsElement: false, description: 'Best for normal roster checks and collection gaps.' },
		{ value: 'characters', label: 'Characters by element', needsElement: true, description: 'Best for reviewing one element at a time.' },
		{ value: 'team', label: 'Team by element', needsElement: true, description: 'Best for reviewing a saved team setup.' },
		{ value: 'element', label: 'Element package', needsElement: true, description: 'Best for deeper AI analysis of one element. Includes roster, grid, team, weapons, and summons for that element.' }
	] as const;
	const exportElements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;
	type ExportScope = typeof exportScopes[number]['value'];
	type ExportElement = typeof exportElements[number];

	const promptIntents: Array<{ value: PromptIntent; label: string }> = [
		{ value: 'analyze', label: 'Analyze my account' },
		{ value: 'build-fa-team', label: 'Build a Full Auto team' },
		{ value: 'improve-team', label: 'Improve this team' },
		{ value: 'review-grid', label: 'Review this grid' },
		{ value: 'next-upgrades', label: 'Recommend next upgrades' },
		{ value: 'custom', label: 'Custom question' }
	];

	const promptModels: Array<{ value: PromptModel; label: string; description: string }> = [
		{ value: 'openai', label: 'OpenAI', description: 'Structured prompt format for JSON-grounded reasoning.' },
		{ value: 'gemini', label: 'Gemini', description: 'Broad analysis format with explicit field citations.' },
		{ value: 'claude', label: 'Claude', description: 'XML-style prompt format for careful long-form analysis.' },
		{ value: 'grok', label: 'Grok', description: 'Direct second-opinion format with confirmed-data separation.' },
		{ value: 'universal', label: 'Universal', description: 'Portable markdown format for any model.' }
	];

	let lastExport: string | null = null;
	let downloading = false;
	let downloadError: string | null = null;
	let exportScope: ExportScope = 'full';
	let exportElement: ExportElement = 'Fire';
	let includeUnowned = false;
	let includeCharacterDetails = false;
	let promptOptimized = false;
	let excludeUnownedCharacters = false;
	let copied = false;
	let copyTimeout: ReturnType<typeof setTimeout>;
	let actionStatus: { tone: 'success' | 'info' | 'error'; message: string } | null = null;
	let actionStatusTimeout: ReturnType<typeof setTimeout> | null = null;
	let promptIntent: PromptIntent = 'analyze';
	let promptModel: PromptModel = 'openai';
	let promptQuestion = '';
	let copiedPrompt = false;
	let promptCopyTimeout: ReturnType<typeof setTimeout>;
	let previousExportParams = '';
	let exportParamSignature = '';

	$: selectedScope = exportScopes.find((scope) => scope.value === exportScope) ?? exportScopes[0];
	$: isElementSpecificIntent = promptIntent === 'build-fa-team' || promptIntent === 'improve-team' || promptIntent === 'review-grid' || promptIntent === 'next-upgrades';
	$: shouldShowElementSelector = selectedScope.needsElement || isElementSpecificIntent;
	$: selectedElementLabel = shouldShowElementSelector ? exportElement : '';
	$: scopeLabel = getScopeLabel(exportScope, exportElement);
	$: exportWarning = getExportWarning(exportScope);
	$: exportParamSignature = JSON.stringify({ exportScope, exportElement, includeUnowned, includeCharacterDetails, promptOptimized, excludeUnownedCharacters });

	$: {
		if (exportParamSignature !== previousExportParams) {
			previousExportParams = exportParamSignature;
			exportJson = null;
		}
	}

	let showPreview = false;
	let exportJson: string | null = null;
	let loadingPreview = false;
	let previewError: string | null = null;

	$: parsedPayload = exportJson ? (() => {
		try {
			return JSON.parse(exportJson);
		} catch {
			return null;
		}
	})() : null;

	$: payloadStats = parsedPayload ? {
		type: parsedPayload.meta?.export_type || '',
		schema: parsedPayload.meta?.schema_version || '2.2.0',
		time: parsedPayload.meta?.generated_at ? new Date(parsedPayload.meta.generated_at).toLocaleString() : '',
		sizeKb: exportJson ? (exportJson.length / 1024).toFixed(1) : '0.0',
		charCount: parsedPayload.summary?.payload_stats?.characters ??
			parsedPayload.summary?.total_owned_characters ??
			parsedPayload.summary?.total_characters ??
			(parsedPayload.characters ? (Array.isArray(parsedPayload.characters) ? parsedPayload.characters.length : Object.values(parsedPayload.characters).flat().length) : 0),
		ownedCharCount: parsedPayload.summary?.payload_stats?.owned_characters ??
			parsedPayload.summary?.total_owned_characters ??
			parsedPayload.summary?.owned_characters ?? 0,
		weaponsCount: parsedPayload.summary?.payload_stats?.weapons_exported ??
			parsedPayload.referenced_weapons?.length ?? 0,
		summonsCount: parsedPayload.summary?.payload_stats?.summons_exported ??
			parsedPayload.referenced_summons?.length ?? 0,
		hasTeam: Boolean(parsedPayload.team || parsedPayload.teams),
		hasGrid: Boolean(parsedPayload.grid || parsedPayload.grids),
		totalOwnedWeapons: parsedPayload.summary?.payload_stats?.total_owned_weapons ?? 0,
		allCharactersLevelZero: parsedPayload.summary?.payload_stats?.all_characters_level_zero ?? false,
		defaultMcClassConfigured: parsedPayload.summary?.payload_stats?.default_mc_class_configured ?? false,
		promptOptimized: parsedPayload.summary?.payload_stats?.prompt_optimized ?? false,
		userRank: parsedPayload.profile?.rank ?? 0,
		unownedCharactersExcluded: parsedPayload.summary?.payload_stats?.unowned_characters_excluded ?? false
	} : null;

	$: questionPlaceholder = getQuestionPlaceholder(promptIntent, selectedElementLabel, shouldShowElementSelector);
	$: promptWarnings = getPromptWarnings(promptIntent, exportScope, selectedElementLabel);
	$: selectedPromptModel = promptModels.find((model) => model.value === promptModel) ?? promptModels[0];
	$: builtPrompt = exportJson ? buildFullPrompt(exportJson, {
		model: promptModel,
		intent: promptIntent,
		scope: scopeLabel,
		element: selectedElementLabel,
		userQuestion: promptQuestion,
		promptOptimized,
		includeUnownedCharacters: !excludeUnownedCharacters
	}) : '';
	$: builtPromptPreview = exportJson ? buildFullPrompt(`// [... Roster JSON Payload: ${payloadStats?.sizeKb || '0'} KB - Click "Copy prompt" to copy full text ...]`, {
		model: promptModel,
		intent: promptIntent,
		scope: scopeLabel,
		element: selectedElementLabel,
		userQuestion: promptQuestion,
		promptOptimized,
		includeUnownedCharacters: !excludeUnownedCharacters
	}) : '';

	onMount(() => {
		lastExport = localStorage.getItem('gbf_last_export');
	});

	function setActionStatus(tone: 'success' | 'info' | 'error', message: string) {
		actionStatus = { tone, message };
		if (actionStatusTimeout) clearTimeout(actionStatusTimeout);
		if (tone !== 'error') {
			actionStatusTimeout = setTimeout(() => {
				actionStatus = null;
			}, 3500);
		}
	}

	function getScopeLabel(scope: ExportScope, element: ExportElement) {
		switch (scope) {
			case 'full':
				return 'Full account export (all characters, weapons, summons, grids)';
			case 'owned-characters':
				return 'Owned characters only';
			case 'characters':
				return `${element} characters only`;
			case 'team':
				return `${element} team composition`;
			case 'element':
				return `${element} full package (characters, grid, summons)`;
		}
	}

	function getExportWarning(scope: ExportScope) {
		if (scope === 'full') {
			return 'Full export can create a very large prompt. For one-element questions, Element Package is usually better.';
		}
		return '';
	}

	function getPromptWarnings(intent: PromptIntent, scope: ExportScope, element: string) {
		const warnings: string[] = [];
		if (intent === 'build-fa-team' && scope !== 'element') {
			warnings.push('Element Package scope is better for team building.');
		}
		if (intent === 'review-grid' && scope !== 'element') {
			warnings.push('Element Package scope is recommended for grid review.');
		}
		if (intent === 'improve-team' && scope !== 'team') {
			warnings.push('Team by Element scope is recommended for team improvement.');
		}
		if (scope === 'full') {
			warnings.push('Full export can create a very large prompt. For one-element questions, Element Package is usually better.');
		}
		if ((intent === 'build-fa-team' || intent === 'improve-team' || intent === 'review-grid' || intent === 'next-upgrades') && !element) {
			warnings.push('Select an element above first.');
		}
		return warnings;
	}

	function normalizeJson(text: string) {
		try {
			return JSON.stringify(JSON.parse(text), null, 2);
		} catch {
			return text.trim();
		}
	}

	async function downloadRoster() {
		downloading = true;
		downloadError = null;
		setActionStatus('info', 'Generating export JSON and starting the download...');
		
		try {
			const params = new URLSearchParams({ scope: exportScope });
			if (exportScope !== 'full' && selectedScope.needsElement) {
				params.set('element', exportElement);
			}
			if (includeUnowned && (exportScope === 'full' || exportScope === 'element')) {
				params.set('include_unowned', 'true');
			}
			if (excludeUnownedCharacters && exportScope !== 'owned-characters') {
				params.set('include_unowned_characters', 'false');
			}
			if (includeCharacterDetails && exportScope !== 'team') {
				params.set('include_character_details', 'true');
			}
			if (promptOptimized) {
				params.set('prompt_optimized', 'true');
			}
			const res = await fetch(`/api/export/roster?${params.toString()}`);
			if (!res.ok) {
				const data = await res.json().catch(() => ({})) as { error?: unknown };
				throw new Error(typeof data.error === 'string' ? data.error : `HTTP Error ${res.status}`);
			}
			
			const text = await res.text();
			exportJson = normalizeJson(text);
			const blob = new Blob([text], { type: 'application/json' });
			const url = window.URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = 'gbf_roster.json';
			document.body.appendChild(a);
			a.click();
			window.URL.revokeObjectURL(url);
			document.body.removeChild(a);

			const timestamp = new Date().toLocaleString();
			localStorage.setItem('gbf_last_export', timestamp);
			lastExport = timestamp;
			setActionStatus('success', 'Download started. The export JSON preview is ready below.');
		} catch (err: any) {
			downloadError = err.message || 'Failed to download roster JSON';
			setActionStatus('error', downloadError ?? 'Failed to download roster JSON');
		} finally {
			downloading = false;
		}
	}

	async function togglePreview() {
		showPreview = !showPreview;
		
		if (showPreview && !exportJson) {
			loadingPreview = true;
			previewError = null;
			try {
				const params = new URLSearchParams({ scope: exportScope });
				if (exportScope !== 'full' && selectedScope.needsElement) {
					params.set('element', exportElement);
				}
				if (includeUnowned && (exportScope === 'full' || exportScope === 'element')) {
					params.set('include_unowned', 'true');
				}
				if (excludeUnownedCharacters && exportScope !== 'owned-characters') {
					params.set('include_unowned_characters', 'false');
				}
				if (includeCharacterDetails && exportScope !== 'team') {
					params.set('include_character_details', 'true');
				}
				if (promptOptimized) {
					params.set('prompt_optimized', 'true');
				}
				const data = await apiFetch<any>(`/api/export/roster?${params.toString()}`);
				exportJson = JSON.stringify(data, null, 2);
			} catch (err: any) {
				previewError = err.message || 'Failed to fetch preview data';
				showPreview = false;
			} finally {
				loadingPreview = false;
			}
		}
	}

	async function copyToClipboard() {
		if (!exportJson) return;
		try {
			await navigator.clipboard.writeText(exportJson);
			copied = true;
			setActionStatus('success', 'Export JSON copied to clipboard.');
			if (copyTimeout) clearTimeout(copyTimeout);
			copyTimeout = setTimeout(() => { copied = false; }, 2000);
		} catch (err) {
			console.error('Clipboard copy failed', err);
			setActionStatus('error', 'Could not copy the export JSON to clipboard.');
		}
	}

	async function copyPromptToClipboard() {
		if (!builtPrompt) return;
		try {
			await navigator.clipboard.writeText(builtPrompt);
			copiedPrompt = true;
			setActionStatus('success', 'Prompt copied to clipboard.');
			if (promptCopyTimeout) clearTimeout(promptCopyTimeout);
			promptCopyTimeout = setTimeout(() => { copiedPrompt = false; }, 2000);
		} catch (err) {
			console.error('Prompt copy failed', err);
			setActionStatus('error', 'Could not copy the prompt to clipboard.');
		}
	}
</script>

<svelte:head>
	<title>Export | Mikhagbf</title>
	<meta
		name="description"
		content="Export your roster JSON for external AI analysis."
	/>
</svelte:head>

<div class="mx-auto max-w-5xl space-y-6 text-base-content">

	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Export' }]} />

	<PageHeader
		title="Structured roster export"
		category="Export"
		description="Export structured roster data for external AI analysis. Backup and restore live on a separate page."
	>
		<span slot="metadata" class="flex flex-wrap gap-2">
			<span class="badge badge-info badge-sm">External analysis</span>
			<span class="badge badge-primary badge-sm">Schema 2.2.0</span>
		</span>
	</PageHeader>

	<div class="card border border-base-200 bg-base-100 shadow-sm">
		<div class="card-body gap-4 p-4 sm:p-5">
			<div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
				<div class="min-w-0">
					<h2 class="card-title text-lg font-bold">Export readiness</h2>
					<p class="text-sm leading-relaxed text-base-content/70">
						This export is optimized for external AI analysis, not database restore. Use Backup Tools when you need a portable snapshot.
					</p>
				</div>
				<a href="/backup" class="btn btn-outline btn-sm min-h-10 w-full sm:w-auto">Open Backup Tools</a>
			</div>

			<div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
				<div class="rounded-box border border-base-200 bg-base-200/20 p-4 min-w-0">
					<div class="flex items-start justify-between gap-3">
						<div class="min-w-0">
							<p class="font-semibold text-base-content">Registry synced</p>
							<p class="mt-1 text-xs leading-relaxed text-base-content/60">The shared character, weapon, and summon catalogs are available for export.</p>
						</div>
						<span class="badge {data.exportReadiness.registry_synced ? 'badge-success text-success-content' : 'badge-ghost'} badge-sm border-none">
							{data.exportReadiness.registry_synced ? 'Ready' : 'Pending'}
						</span>
					</div>
				</div>

				<div class="rounded-box border border-base-200 bg-base-200/20 p-4 min-w-0">
					<div class="flex items-start justify-between gap-3">
						<div class="min-w-0">
							<p class="font-semibold text-base-content">Owned characters marked</p>
							<p class="mt-1 text-xs leading-relaxed text-base-content/60">Shows which units are actually yours so recommendations stay grounded.</p>
						</div>
						<span class="badge {data.exportReadiness.owned_characters_marked ? 'badge-success text-success-content' : 'badge-ghost'} badge-sm border-none">
							{data.exportReadiness.owned_characters_marked ? 'Ready' : 'Pending'}
						</span>
					</div>
				</div>

				<div class="rounded-box border border-base-200 bg-base-200/20 p-4 min-w-0">
					<div class="flex items-start justify-between gap-3">
						<div class="min-w-0">
							<p class="font-semibold text-base-content">Weapon and summon copies</p>
							<p class="mt-1 text-xs leading-relaxed text-base-content/60">Copy counts keep grid, upgrade, and farming advice accurate.</p>
						</div>
						<span class="badge {data.exportReadiness.weapon_summon_copies_added ? 'badge-success text-success-content' : 'badge-ghost'} badge-sm border-none">
							{data.exportReadiness.weapon_summon_copies_added ? 'Ready' : 'Pending'}
						</span>
					</div>
				</div>

				<div class="rounded-box border border-base-200 bg-base-200/20 p-4 min-w-0">
					<div class="flex items-start justify-between gap-3">
						<div class="min-w-0">
							<p class="font-semibold text-base-content">Grids created</p>
							<p class="mt-1 text-xs leading-relaxed text-base-content/60">Grids give the export a concrete weapon and summon setup to analyze.</p>
						</div>
						<span class="badge {data.exportReadiness.grids_created ? 'badge-success text-success-content' : 'badge-ghost'} badge-sm border-none">
							{data.exportReadiness.grids_created ? 'Ready' : 'Pending'}
						</span>
					</div>
				</div>

				<div class="rounded-box border border-base-200 bg-base-200/20 p-4 min-w-0">
					<div class="flex items-start justify-between gap-3">
						<div class="min-w-0">
							<p class="font-semibold text-base-content">Teams created</p>
							<p class="mt-1 text-xs leading-relaxed text-base-content/60">Teams make the export easier to review when you want tactical feedback.</p>
						</div>
						<span class="badge {data.exportReadiness.teams_created ? 'badge-success text-success-content' : 'badge-ghost'} badge-sm border-none">
							{data.exportReadiness.teams_created ? 'Ready' : 'Pending'}
						</span>
					</div>
				</div>

				<div class="rounded-box border border-base-200 bg-base-200/20 p-4 min-w-0">
					<div class="flex items-start justify-between gap-3">
						<div class="min-w-0">
							<p class="font-semibold text-base-content">Public sharing</p>
							<p class="mt-1 text-xs leading-relaxed text-base-content/60">Enable a read-only public profile from Account when you want a reusable share target.</p>
						</div>
						<span class="badge {data.publicExportStatus.enabled ? 'badge-success text-success-content' : 'badge-ghost'} badge-sm border-none">
							{data.publicExportStatus.enabled ? 'Enabled' : 'Disabled'}
						</span>
					</div>
					<a href="/profile" class="btn btn-outline btn-sm mt-3 min-h-10 w-full">Open public profile</a>
				</div>
			</div>
		</div>
	</div>

	<div class="card border border-base-200 bg-base-100 shadow-sm">
		<div class="card-body gap-4 p-4 sm:p-5">
			<div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
				<div class="min-w-0">
					<h2 class="card-title text-lg font-bold">Schema 2.2.0 QoL signals</h2>
					<p class="text-sm leading-relaxed text-base-content/70">
						Exports now include roster-editing context that helps external AI distinguish raw ownership from player intent, readiness, and copy quality.
					</p>
				</div>
				<span class="badge badge-primary badge-outline w-fit shrink-0">AI-readable context</span>
			</div>

			<div class="grid gap-3 md:grid-cols-3">
				<div class="rounded-box border border-base-200 bg-base-200/20 p-4">
					<p class="font-semibold text-base-content">Characters</p>
					<p class="mt-1 text-xs leading-relaxed text-base-content/70">
						Level, awakening type/level, EMP notes, ring/earring notes, role tags, and favorites describe readiness and your intended roles.
					</p>
				</div>
				<div class="rounded-box border border-base-200 bg-base-200/20 p-4">
					<p class="font-semibold text-base-content">Weapon copies</p>
					<p class="mt-1 text-xs leading-relaxed text-base-content/70">
						Skill level, plus marks, AX skills, and favorites are copy-specific signals for grid quality and upgrade priority.
					</p>
				</div>
				<div class="rounded-box border border-base-200 bg-base-200/20 p-4">
					<p class="font-semibold text-base-content">Summon copies</p>
					<p class="mt-1 text-xs leading-relaxed text-base-content/70">
						Plus marks, sub-aura relevance, and favorites help AI separate useful utility summons from ordinary inventory.
					</p>
				</div>
			</div>

			<p class="text-xs leading-relaxed text-base-content/60">
				Favorites, notes, and role tags are user-authored context. They should guide recommendations, but they are not a substitute for verified game mechanics.
			</p>
		</div>
	</div>

	<div class="steps steps-horizontal w-full min-w-0 overflow-x-auto rounded-box bg-base-100 p-2 text-[10px] shadow-sm sm:p-4 sm:text-xs">
		<div class="step step-primary">Scope</div>
		<div class="step {exportJson ? 'step-primary' : ''}">Payload</div>
		<div class="step {exportJson ? 'step-primary' : ''}">Prompt</div>
		<div class="step {exportJson && copiedPrompt ? 'step-primary' : ''}">Finish</div>
	</div>

	{#if actionStatus}
		<div
			class="alert {actionStatus.tone === 'success' ? 'alert-success' : actionStatus.tone === 'info' ? 'alert-info' : 'alert-error'} items-start shadow-sm"
			role={actionStatus.tone === 'error' ? 'alert' : 'status'}
			aria-live="polite"
		>
			<div class="min-w-0">
				<p class="font-semibold text-base-content">{actionStatus.message}</p>
			</div>
		</div>
	{/if}

	{#if payloadStats}
		{#if (payloadStats.totalOwnedWeapons < 60 && payloadStats.userRank >= 150) || payloadStats.allCharactersLevelZero}
			<div class="alert alert-warning items-start shadow-sm gap-3" role="status" aria-live="polite">
				<svg class="h-5 w-5 shrink-0 stroke-current" fill="none" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
				</svg>
				<div class="min-w-0">
					<p class="font-bold">Export configuration issues detected</p>
					<ul class="list-disc list-inside mt-1 text-xs space-y-1">
						{#if payloadStats.totalOwnedWeapons < 60 && payloadStats.userRank >= 150}
							<li>
								<strong>Low Density Weapon Data:</strong> Your account is Rank {payloadStats.userRank}, but the export has only {payloadStats.totalOwnedWeapons} owned weapons. Downstream AI models might lack the necessary weapons data to suggest optimal grid improvements. Run a sync or mark your weapons as owned first.
							</li>
						{/if}
						{#if payloadStats.allCharactersLevelZero}
							<li>
								<strong>Unbuilt Character Data:</strong> All characters in this export are at Level 0. Downstream AI models might assume none of your units are built or ready. Use the sync tool to import character levels from the wiki or update them.
							</li>
						{/if}
					</ul>
				</div>
			</div>
		{/if}
	{/if}

	<div class="grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
		<div class="space-y-6">
			<div class="card bg-base-100 border border-base-200 shadow-sm">
				<div class="card-body gap-5 p-4 sm:p-6">
					<div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
						<div>
							<h2 class="card-title text-lg font-bold">Configure Export Scope</h2>
							<p class="text-sm text-base-content/70">Select the roster slices needed for external AI analysis. This export is separate from database backup.</p>
						</div>
						{#if exportWarning}
							<span class="badge badge-warning badge-outline w-fit shrink-0">Large payload warning</span>
						{/if}
					</div>

					<div class="space-y-3">
						<p class="text-sm font-semibold text-base-content/85">Export Scope</p>
						<div class="grid gap-3 sm:grid-cols-1 md:grid-cols-2">
							{#each exportScopes as scope}
								<button
									type="button"
									on:click={() => { exportScope = scope.value; }}
									class="card text-left border p-4 transition-all hover:border-primary/50 hover:bg-base-200/40 focus:outline-none focus:ring-2 focus:ring-primary {exportScope === scope.value ? 'border-primary bg-primary/5 shadow-sm' : 'border-base-200 bg-base-100'}"
								>
									<div class="flex items-start justify-between gap-2">
										<div class="font-bold text-sm break-words">{scope.label}</div>
										{#if exportScope === scope.value}
											<span class="badge badge-primary badge-sm shrink-0">Active</span>
										{/if}
									</div>
									<p class="mt-2 text-xs leading-normal text-base-content/70">{scope.description}</p>
								</button>
							{/each}
						</div>
					</div>

					{#if shouldShowElementSelector}
						<div class="space-y-3 border-t border-base-200 pt-4">
							<p class="text-sm font-semibold text-base-content/85">Filter by Element</p>
							<div class="flex flex-wrap gap-2">
								{#each exportElements as element}
									<button
										type="button"
										on:click={() => { exportElement = element; }}
										class="btn btn-sm min-h-10 px-4 {exportElement === element ? 'btn-primary' : 'btn-outline border-base-300 hover:border-primary/50'}"
									>
										{#if exportElement === element}
											<span class="h-2 w-2 rounded-full bg-primary-content mr-1"></span>
										{/if}
										{element}
									</button>
								{/each}
							</div>
							<p class="text-[11px] text-base-content/60">
								{selectedScope.needsElement
									? 'This export scope only pulls data for the selected element, significantly optimizing context size.'
									: 'This prompt intent needs an element even when the selected export scope is broader.'}
							</p>
						</div>
					{/if}

					{#if exportScope === 'full' || exportScope === 'element'}
						<div class="space-y-3 border-t border-base-200 pt-4">
							<div class="form-control rounded-box border border-base-200 bg-base-200/20 p-3">
								<label class="label cursor-pointer justify-start gap-3 p-0">
									<input type="checkbox" bind:checked={includeUnowned} class="toggle toggle-primary toggle-sm" />
									<span class="label-text font-bold text-sm text-base-content">Include unowned items in registry</span>
								</label>
								<div class="mt-2 text-xs leading-normal text-base-content/70">
									{#if includeUnowned}
										<span class="font-semibold text-base-content">Include unowned registry:</span> useful when asking what to farm or spark next, but it creates a larger payload.
									{:else}
										<span class="font-semibold text-base-content">Owned-only export:</span> best for normal AI roster review and collection checks.
									{/if}
								</div>
							</div>
						</div>
					{/if}

					{#if exportScope === 'full' || exportScope === 'element' || exportScope === 'characters' || exportScope === 'owned-characters'}
						<div class="space-y-3 border-t border-base-200 pt-4">
							<div class="form-control rounded-box border border-base-200 bg-base-200/20 p-3">
								<label class="label cursor-pointer justify-start gap-3 p-0 {exportScope === 'owned-characters' ? 'opacity-50 cursor-not-allowed' : ''}">
									<input
										type="checkbox"
										bind:checked={excludeUnownedCharacters}
										disabled={exportScope === 'owned-characters'}
										class="toggle toggle-primary toggle-sm"
									/>
									<span class="label-text font-bold text-sm text-base-content">Exclude unowned characters (recommended for AI prompts)</span>
								</label>
								<div class="mt-2 text-xs leading-normal text-base-content/70">
									{#if exportScope === 'owned-characters'}
										This scope already returns owned characters only.
									{:else}
										Reduces export size from ~247 KB to ~63 KB by omitting the 757-character unowned registry. Owned characters are always included.
									{/if}
								</div>
							</div>
						</div>
					{/if}

					{#if exportScope !== 'team'}
						<div class="space-y-3 border-t border-base-200 pt-4">
							<div class="form-control rounded-box border border-base-200 bg-base-200/20 p-3">
								<label class="label cursor-pointer justify-start gap-3 p-0">
									<input type="checkbox" bind:checked={includeCharacterDetails} class="toggle toggle-secondary toggle-sm" />
									<span class="label-text font-bold text-sm text-base-content">Include detailed character wiki data</span>
								</label>
								<p class="mt-2 text-xs leading-normal text-base-content/70">
									Adding character details includes wiki skill data when available. Useful for deeper analysis, but it increases export size.
								</p>
							</div>
						</div>
					{/if}

					<div class="space-y-3 border-t border-base-200 pt-4">
						<div class="form-control rounded-box border border-base-200 bg-base-200/20 p-3">
							<label class="label cursor-pointer justify-start gap-3 p-0">
								<input type="checkbox" bind:checked={promptOptimized} class="toggle toggle-accent toggle-sm" />
								<span class="label-text font-bold text-sm text-base-content">Prompt-optimized JSON</span>
							</label>
							<p class="mt-2 text-xs leading-normal text-base-content/70">
								Omit empty optional character fields from unowned rows while keeping owned units and grid data explicit.
							</p>
						</div>
					</div>

					{#if exportWarning}
						<div class="rounded-box bg-warning/10 border border-warning/20 p-3 text-xs text-warning">
							<strong>Large Payload Notice:</strong> {exportWarning}
						</div>
					{/if}

					<div class="flex flex-col gap-2 border-t border-base-200 pt-4">
						<button on:click={downloadRoster} disabled={downloading} class="btn btn-primary min-h-11 w-full sm:w-auto">
							{#if downloading}
								<span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
								Downloading...
							{:else}
								<svg class="h-4 w-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
								</svg>
								Generate and download JSON
							{/if}
						</button>
						{#if downloadError}
							<div class="alert alert-error items-start text-sm shadow-sm mt-2" role="alert">
								<div>
									<p class="font-bold">Export could not be generated.</p>
									<p>{downloadError}</p>
								</div>
								<button class="btn btn-outline btn-sm shrink-0" on:click={downloadRoster}>Retry</button>
							</div>
						{/if}
						{#if lastExport}
							<p class="text-xs text-base-content/60 mt-1">Last exported: {lastExport}</p>
						{/if}
					</div>
				</div>
			</div>

			{#if payloadStats}
				<div class="card border border-base-200 bg-base-100 shadow-sm transition-all animate-fade-in">
					<div class="card-body p-4 sm:p-6 gap-4">
						<h3 class="font-bold text-sm sm:text-base flex items-center gap-2 text-success">
							<svg class="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
								<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
							</svg>
							Roster JSON Generated Successfully!
						</h3>
						
						<div class="grid grid-cols-2 gap-3 md:grid-cols-4">
							<div class="bg-base-200/50 rounded-box p-3 text-center border border-base-200">
								<div class="text-[9px] uppercase font-bold text-base-content/50 tracking-wider">Payload Size</div>
								<div class="text-lg font-extrabold text-primary mt-1">{payloadStats.sizeKb} KB</div>
								<div class="text-[9px] text-base-content/60 mt-1">Optimized</div>
							</div>

							<div class="bg-base-200/50 rounded-box p-3 text-center border border-base-200">
								<div class="text-[9px] uppercase font-bold text-base-content/50 tracking-wider">Characters</div>
								<div class="text-lg font-extrabold text-primary mt-1">
									{#if payloadStats.ownedCharCount > 0}
										{payloadStats.ownedCharCount} <span class="text-[10px] font-normal text-base-content/75">own</span>
									{:else}
										{payloadStats.charCount}
									{/if}
								</div>
								<div class="text-[9px] text-base-content/60 mt-1">Roster units</div>
							</div>

							<div class="bg-base-200/50 rounded-box p-3 text-center border border-base-200">
								<div class="text-[9px] uppercase font-bold text-base-content/50 tracking-wider">Weapons</div>
								<div class="text-lg font-extrabold text-primary mt-1">{payloadStats.weaponsCount}</div>
								<div class="text-[9px] text-base-content/60 mt-1">Registry/Grid</div>
							</div>

							<div class="bg-base-200/50 rounded-box p-3 text-center border border-base-200">
								<div class="text-[9px] uppercase font-bold text-base-content/50 tracking-wider">Summons</div>
								<div class="text-lg font-extrabold text-primary mt-1">{payloadStats.summonsCount}</div>
								<div class="text-[9px] text-base-content/60 mt-1">Registry/Grid</div>
							</div>
						</div>
						
						<div class="flex flex-wrap items-center gap-2 text-[11px] text-base-content/60 border-t border-base-200 pt-3">
							<span><strong>Scope:</strong> <span class="badge badge-ghost badge-xs font-semibold uppercase">{payloadStats.type}</span></span>
							<span>•</span>
							<span><strong>Schema:</strong> v{payloadStats.schema}</span>
							<span>•</span>
							<span><strong>Generated:</strong> {payloadStats.time}</span>
							{#if payloadStats.unownedCharactersExcluded}
								<span>•</span>
								<span class="badge badge-success badge-xs font-semibold text-success-content">Unowned registry excluded — optimized for AI</span>
							{:else if exportScope !== 'owned-characters' && exportScope !== 'team'}
								<span>•</span>
								<span class="text-base-content/50">Includes full character registry (757 unowned)</span>
							{/if}
						</div>
					</div>
				</div>
			{/if}

			<div class="card border border-base-200 bg-base-100 shadow-sm">
				<div class="card-body p-4 sm:p-5 gap-3">
					<h3 class="card-title text-sm uppercase tracking-wider text-base-content/50 font-bold">Roster Analyst AI Setup</h3>
					<div class="space-y-2 text-xs leading-relaxed text-base-content/80">
						<p>
							Use this workflow to consult advanced AI models optimized for structured roster analysis about your inventory.
						</p>
						<ul class="list-disc list-inside space-y-1 text-base-content/75">
							<li><strong>Step 1:</strong> Select a scope (e.g. <em>Element Package</em> for element team building).</li>
							<li><strong>Step 2:</strong> Generate the JSON payload.</li>
							<li><strong>Step 3:</strong> Choose your question intent (e.g. <em>Build a Full Auto team</em>).</li>
							<li><strong>Step 4:</strong> Copy the fully structured prompt and paste it into your chosen model.</li>
						</ul>
						<div class="alert alert-info py-2 px-3 text-[11px] rounded-lg mt-2 font-medium">
							<strong>Pro-tip:</strong> The exported JSON strictly adheres to the <code>AGENTS.md</code> standard prompt so your AI can parse it natively without errors.
						</div>
					</div>
				</div>
			</div>

			<div class="collapse collapse-arrow border border-base-200 bg-base-100 shadow-sm">
				<input type="checkbox" aria-label="Toggle export scope reference" />
				<div class="collapse-title text-lg font-bold">Scope reference</div>
				<div class="collapse-content">
					<div class="grid gap-3 sm:grid-cols-2">
						{#each exportScopes as scope}
							<div class="rounded-box border border-base-200 bg-base-200/20 p-3">
								<p class="text-sm font-bold text-base-content">{scope.label}</p>
								<p class="mt-1 text-xs leading-normal text-base-content/70">{scope.description}</p>
							</div>
						{/each}
					</div>
				</div>
			</div>
		</div>

		<div class="space-y-6">
			<div class="card bg-base-100 border border-base-200 shadow-sm">
				<div class="card-body gap-4 p-4 sm:p-6">
					<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
						<div class="min-w-0">
							<h2 class="card-title text-lg font-bold">Prompt Template Builder</h2>
							<p class="text-xs text-base-content/70">Inject your roster payload directly into a specialized prompt template.</p>
						</div>
						{#if exportJson}
							<div class="flex flex-col items-start gap-2 sm:items-end">
								<button type="button" on:click={copyPromptToClipboard} aria-label="Copy generated prompt to clipboard" class="btn {copiedPrompt ? 'btn-success text-success-content' : 'btn-primary'} btn-sm h-11 w-full font-bold sm:w-auto">
									{#if copiedPrompt}
										<svg class="h-4 w-4 mr-1 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
											<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
										</svg>
										Copied prompt!
									{:else}
										<svg class="h-4 w-4 mr-1 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
											<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m-5 4h5m-5 4h5m-5 4h5"></path>
										</svg>
										Copy prompt
									{/if}
								</button>
								{#if copiedPrompt}
									<p class="text-xs font-semibold text-success">Prompt copied to clipboard.</p>
								{/if}
							</div>
						{/if}
					</div>

					{#if exportJson}
						<div class="space-y-5">
							<div class="space-y-2">
								<p class="text-sm font-medium text-base-content/80">Intent</p>
								<div class="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
									{#each promptIntents as intent}
										<button
											type="button"
											on:click={() => { promptIntent = intent.value; }}
											aria-pressed={promptIntent === intent.value}
											class="btn btn-sm min-h-10 justify-start sm:justify-center {promptIntent === intent.value ? 'btn-neutral' : 'btn-ghost border border-base-300'}"
										>
											{intent.label}
										</button>
									{/each}
								</div>
							</div>

							<div class="space-y-2">
								<p class="text-[10px] font-bold uppercase tracking-wider text-base-content/40 px-1">Optimized for</p>
								<div class="flex w-full flex-wrap gap-1 rounded-lg border border-base-200 bg-base-200/50 p-1">
									{#each promptModels as model}
										<button
											type="button"
											on:click={() => { promptModel = model.value; }}
											aria-pressed={promptModel === model.value}
											class="btn btn-sm min-h-10 flex-1 basis-28 {promptModel === model.value ? 'btn-primary' : 'btn-ghost'}"
										>
											{model.label}
										</button>
									{/each}
								</div>
								<p class="px-1 text-xs text-base-content/60">{selectedPromptModel.description}</p>
							</div>

							{#if promptWarnings.length > 0}
								<div class="alert alert-warning shadow-sm" role="status" aria-live="polite">
									<ul class="list-inside list-disc space-y-1">
										{#each promptWarnings as warning}
											<li>{warning}</li>
										{/each}
									</ul>
								</div>
							{/if}

							<div class="space-y-2">
								<label class="block text-sm font-medium text-base-content/80" for="prompt-question">Your question</label>
								<textarea
									id="prompt-question"
									bind:value={promptQuestion}
									rows="4"
									class="textarea textarea-bordered min-h-28 w-full text-sm"
									placeholder={questionPlaceholder}
									aria-describedby="prompt-question-help"
								></textarea>
								<p id="prompt-question-help" class="text-xs text-base-content/60">Describe the specific roster, team, or grid question you want the exported payload to answer.</p>
							</div>

							<div class="space-y-2">
								<div class="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
									<p class="text-sm font-medium text-base-content/80">Prompt preview</p>
									<p class="text-xs text-base-content/60">{scopeLabel}</p>
								</div>
								<textarea
									readonly
									aria-label="Generated prompt preview"
									class="h-[320px] w-full rounded-lg border-none bg-base-300 p-3 font-mono text-xs text-base-content shadow-inner focus:outline-none focus:ring-2 focus:ring-primary sm:h-[420px] sm:p-4 sm:text-sm"
									value={builtPromptPreview}
								></textarea>
							</div>
						</div>
					{:else}
						<div class="rounded-box border border-base-300 bg-base-200/20 p-5 text-sm text-base-content/70">
						<div class="alert alert-info items-start gap-3 bg-info/5 border-info/20">
							<div class="space-y-1">
								<p class="font-semibold text-base-content">Your export is not ready yet</p>
								<p>
									Sync the registry and add owned roster data before exporting. Empty exports are valid, but they are less useful for AI analysis. Use Backup Tools if you need a database snapshot instead.
								</p>
							</div>
							<div class="flex flex-wrap gap-2">
								<a href="/sync-tool" class="btn btn-primary btn-sm min-h-10">Open Sync Tool</a>
								<a href="/" class="btn btn-outline btn-sm min-h-10">Go to Dashboard</a>
							</div>
						</div>
							<button class="btn btn-primary btn-sm mt-3 min-h-10 w-full sm:w-auto" on:click={downloadRoster} disabled={downloading}>
								{downloading ? 'Generating...' : 'Generate export JSON'}
							</button>
						</div>
					{/if}
				</div>
			</div>

			<div class="card bg-base-100 border border-base-200 shadow-sm">
				<div class="card-body gap-4 p-4 sm:p-6">
						<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
							<div class="min-w-0">
								<h2 class="card-title text-lg font-bold">JSON Preview</h2>
								<p class="text-sm text-base-content/70">Inspect the raw payload structure before copying.</p>
							</div>
							<div class="grid grid-cols-2 gap-2 sm:flex">
								{#if showPreview && exportJson}
									<div class="flex flex-col items-stretch gap-2 sm:items-end">
										<button on:click={copyToClipboard} aria-label="Copy export JSON to clipboard" class="btn {copied ? 'btn-success text-success-content' : 'btn-outline'} btn-sm h-11 flex-1 font-bold">
											{#if copied}
												<svg class="h-4 w-4 mr-1 shrink-0 inline-flex items-center justify-center" fill="none" stroke="currentColor" viewBox="0 0 24 24">
													<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
												</svg>
												Copied!
											{:else}
												Copy JSON
											{/if}
										</button>
										{#if copied}
											<p class="text-xs font-semibold text-success">Export JSON copied to clipboard.</p>
										{/if}
									</div>
								{/if}
								<button on:click={togglePreview} aria-expanded={showPreview} aria-controls="json-preview-textarea" class="btn btn-neutral btn-sm h-11 flex-1 font-bold">
									{showPreview ? 'Hide' : 'Preview'}
								</button>
							</div>
						</div>

					{#if previewError}
						<div class="alert alert-error items-start text-sm shadow-sm" role="alert">
							<div>
								<p class="font-bold">Preview could not load.</p>
								<p>{previewError}</p>
							</div>
							<button class="btn btn-outline btn-sm" on:click={togglePreview}>Retry preview</button>
						</div>
					{/if}

					{#if showPreview}
						<div class="overflow-x-auto">
							{#if loadingPreview}
								<div class="space-y-3 py-2" aria-label="Loading export preview">
									<div class="flex items-center gap-2 text-sm text-base-content/60">
										<span class="loading loading-spinner loading-sm"></span>
										<span>Loading preview...</span>
									</div>
									<div class="skeleton h-44 w-full"></div>
								</div>
							{:else if exportJson}
								<textarea
									id="json-preview-textarea"
									readonly
									aria-label="Export JSON preview"
									class="h-[320px] w-full rounded-lg border-none bg-base-300 p-3 font-mono text-xs text-base-content shadow-inner focus:outline-none focus:ring-2 focus:ring-primary sm:h-[400px] sm:p-4 sm:text-sm"
									value={exportJson}
								></textarea>
							{/if}
						</div>
					{:else}
						<div class="rounded-box border border-dashed border-base-300 bg-base-200/20 px-4 py-5 text-sm text-base-content/70">
							<p class="font-semibold text-base-content">JSON preview is hidden.</p>
							<p class="mt-1">Preview the payload before copying it into an AI session.</p>
							<button class="btn btn-outline btn-sm mt-3 min-h-10" on:click={togglePreview}>Preview JSON</button>
						</div>
					{/if}
				</div>
			</div>
		</div>
	</div>
</div>
