<script lang="ts">
	import { onMount } from 'svelte';
	import { apiFetch } from '$lib/api';

	const exportScopes = [
		{ value: 'full', label: 'Full Account Export', needsElement: false, description: 'Best for whole-account planning. Largest payload.' },
		{ value: 'owned-characters', label: 'Owned Characters Only', needsElement: false, description: 'Best for roster checks and collection gaps.' },
		{ value: 'characters', label: 'Characters by Element', needsElement: true, description: 'Best for building a team from one element.' },
		{ value: 'team', label: 'Team by Element', needsElement: true, description: 'Best for reviewing an existing saved team.' },
		{ value: 'element', label: 'Element Package', needsElement: true, description: 'Best for tactical AI advice on one element. Includes roster, team, grid, weapons, and summons for that element.' }
	] as const;
	const exportElements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;
	type ExportScope = typeof exportScopes[number]['value'];
	type ExportElement = typeof exportElements[number];
	type PromptIntent = 'analyze' | 'build-fa-team' | 'improve-team' | 'review-grid' | 'next-upgrades' | 'custom';
	type PromptModel = 'claude' | 'chatgpt' | 'universal';

	const promptIntents: Array<{ value: PromptIntent; label: string }> = [
		{ value: 'analyze', label: 'Analyze my account' },
		{ value: 'build-fa-team', label: 'Build a Full Auto team' },
		{ value: 'improve-team', label: 'Improve this team' },
		{ value: 'review-grid', label: 'Review this grid' },
		{ value: 'next-upgrades', label: 'Recommend next upgrades' },
		{ value: 'custom', label: 'Custom question' }
	];

	const promptModels: Array<{ value: PromptModel; label: string }> = [
		{ value: 'claude', label: 'Claude' },
		{ value: 'chatgpt', label: 'ChatGPT' },
		{ value: 'universal', label: 'Universal' }
	];

	let lastExport: string | null = null;
	let downloading = false;
	let downloadError: string | null = null;
	let exportScope: ExportScope = 'full';
	let exportElement: ExportElement = 'Fire';
	$: selectedScope = exportScopes.find((scope) => scope.value === exportScope) ?? exportScopes[0];
	$: selectedElementLabel = selectedScope.needsElement ? exportElement : '';
	$: scopeLabel = getScopeLabel(exportScope, exportElement);
	$: exportWarning = getExportWarning(exportScope);

	let showPreview = false;
	let exportJson: string | null = null;
	let loadingPreview = false;
	let previewError: string | null = null;

	let copied = false;
	let copyTimeout: ReturnType<typeof setTimeout>;
	let promptIntent: PromptIntent = 'analyze';
	let promptModel: PromptModel = 'claude';
	let promptQuestion = '';
	let copiedPrompt = false;
	let promptCopyTimeout: ReturnType<typeof setTimeout>;

	$: questionPlaceholder = getQuestionPlaceholder(promptIntent, selectedElementLabel, selectedScope.needsElement);
	$: promptWarnings = getPromptWarnings(promptIntent, exportScope, selectedElementLabel);
	$: builtPrompt = exportJson ? buildPromptTemplate(promptModel, exportJson, scopeLabel, selectedElementLabel, promptQuestion, promptIntent) : '';

	onMount(() => {
		lastExport = localStorage.getItem('gbf_last_export');
	});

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

	function getQuestionPlaceholder(intent: PromptIntent, element: string, hasElement: boolean) {
		switch (intent) {
			case 'analyze':
				return 'What are the strengths and weaknesses of my account?';
			case 'build-fa-team':
				return `Build my best ${element || '[element]'} Full Auto team using only owned units.${hasElement ? '' : ' (select an element above first)'}`;
			case 'improve-team':
				return `Review my ${element || '[element]'} team and suggest safer FA improvements.${hasElement ? '' : ' (select an element above first)'}`;
			case 'review-grid':
				return `Analyze my ${element || '[element]'} grid and suggest improvements.${hasElement ? '' : ' (select an element above first)'}`;
			case 'next-upgrades':
				return `What should I prioritize farming next for ${element || '[element]'} progression?${hasElement ? '' : ' (select an element above first)'}`;
			case 'custom':
				return 'Ask anything about your roster...';
		}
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

	function buildPromptTemplate(model: PromptModel, json: string, scope: string, element: string, question: string, intent: PromptIntent) {
		const questionText = question.trim() || getQuestionPlaceholder(intent, element, Boolean(element));
		const scopeSection = [
			`Export scope: ${scope}`,
			element ? `Element filter: ${element}` : null
		].filter(Boolean).join('\n');

		if (model === 'claude') {
			return [
				'<system>',
				'You are an expert Granblue Fantasy tactical advisor specializing in Full Auto team building, grid optimization, and account progression for endgame content.',
				'',
				'Rules:',
				'- Only recommend characters, weapons, and summons present in the attached roster data.',
				'- For characters: only suggest units where is_owned is true.',
				'- For weapons: only suggest weapons where the copies array is non-empty.',
				'- For summons: only suggest summons where is_owned is true.',
				'- Never suggest units not present in the roster data.',
				'- Prioritize Full Auto reliability over raw damage output.',
				'</system>',
				'',
				scopeSection,
				'',
				'User question:',
				questionText,
				'',
				'Roster data:',
				'```json',
				json,
				'```'
			].join('\n');
		}

		if (model === 'chatgpt') {
			return [
				'You are an expert Granblue Fantasy tactical advisor specializing in Full Auto team building, grid optimization, and account progression for endgame content.',
				'',
				'Rules:',
				'- Only recommend characters, weapons, and summons present in the attached roster data.',
				'- For characters: only suggest units where is_owned is true.',
				'- For weapons: only suggest weapons where the copies array is non-empty.',
				'- For summons: only suggest summons where is_owned is true.',
				'- Never suggest units not present in the roster data.',
				'- Prioritize Full Auto reliability over raw damage output.',
				'',
				scopeSection,
				'',
				'User question:',
				questionText,
				'',
				'Roster data:',
				'```json',
				json,
				'```'
			].join('\n');
		}

		return [
			'Use the roster data below to answer the user question.',
			'',
			scopeSection,
			'',
			'Rules:',
			'- Only recommend characters, weapons, and summons present in the roster data.',
			'- For characters: only suggest units where is_owned is true.',
			'- For weapons: only suggest weapons where the copies array is non-empty.',
			'- For summons: only suggest summons where is_owned is true.',
			'- Never suggest units not present in the roster data.',
			'- Prioritize Full Auto reliability over raw damage output.',
			'',
			'User question:',
			questionText,
			'',
			'Roster data:',
			'```json',
			json,
			'```'
		].join('\n');
	}

	async function downloadRoster() {
		downloading = true;
		downloadError = null;
		
		try {
			const params = new URLSearchParams({ scope: exportScope });
			if (exportScope !== 'full' && selectedScope.needsElement) params.set('element', exportElement);
			const res = await fetch(`/api/export/roster?${params.toString()}`);
			const cloned = res.clone();
			if (!res.ok) {
				const data = await res.json().catch(() => ({})) as { error?: unknown };
				throw new Error(typeof data.error === 'string' ? data.error : `HTTP Error ${res.status}`);
			}
			
			exportJson = normalizeJson(await cloned.text());
			const blob = await res.blob();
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
		} catch (err: any) {
			downloadError = err.message || 'Failed to download roster JSON';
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
				if (exportScope !== 'full' && selectedScope.needsElement) params.set('element', exportElement);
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
			if (copyTimeout) clearTimeout(copyTimeout);
			copyTimeout = setTimeout(() => { copied = false; }, 2000);
		} catch (err) {
			console.error('Clipboard copy failed', err);
		}
	}

	async function copyPromptToClipboard() {
		if (!builtPrompt) return;
		try {
			await navigator.clipboard.writeText(builtPrompt);
			copiedPrompt = true;
			if (promptCopyTimeout) clearTimeout(promptCopyTimeout);
			promptCopyTimeout = setTimeout(() => { copiedPrompt = false; }, 2000);
		} catch (err) {
			console.error('Prompt copy failed', err);
		}
	}
</script>

<div class="mx-auto max-w-4xl space-y-6">
	<h1 class="text-2xl font-bold text-slate-900">Export</h1>
	
	<div class="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
		<h2 class="text-lg font-bold mb-2">Export Data</h2>
		<p class="text-slate-600 mb-6 text-sm">
			Full export can be large. For raid or team-building questions, Element Package is usually better.
		</p>
		<div class="grid gap-4 md:grid-cols-2 mb-6">
			<label class="block text-sm font-medium text-slate-700">
				Export type
				<select bind:value={exportScope} class="mt-1 w-full rounded border border-slate-300 px-3 py-2">
					{#each exportScopes as scope}
						<option value={scope.value}>{scope.label}</option>
					{/each}
				</select>
			</label>
			{#if selectedScope.needsElement}
				<label class="block text-sm font-medium text-slate-700">
					Element
					<select bind:value={exportElement} class="mt-1 w-full rounded border border-slate-300 px-3 py-2">
						{#each exportElements as element}
							<option value={element}>{element}</option>
						{/each}
					</select>
				</label>
			{/if}
		</div>

		<div class="mb-6 rounded-lg border border-blue-100 bg-blue-50 p-4">
			<p class="text-sm font-bold text-blue-950">{selectedScope.label}</p>
			<p class="mt-1 text-sm text-blue-900">{selectedScope.description}</p>
			{#if exportWarning}
				<p class="mt-2 text-sm text-blue-800">{exportWarning}</p>
			{/if}
		</div>

		<div class="mb-6 grid gap-3 sm:grid-cols-2">
			{#each exportScopes as scope}
				<div class="rounded-lg border border-slate-200 bg-slate-50 p-3">
					<p class="text-sm font-bold text-slate-900">{scope.label}</p>
					<p class="mt-1 text-sm leading-5 text-slate-600">{scope.description}</p>
				</div>
			{/each}
		</div>
		
		<div class="flex flex-col gap-2">
			<button 
				on:click={downloadRoster} 
				disabled={downloading}
				class="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
			>
				{#if downloading}
					<svg class="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
					Downloading...
				{:else}
					<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
				Generate Export JSON
				{/if}
			</button>
			
			{#if downloadError}
				<p class="text-red-600 text-sm font-medium mt-1">{downloadError}</p>
			{/if}
			
			{#if lastExport}
				<p class="text-sm text-slate-500 font-medium mt-1">Last exported: {lastExport}</p>
			{/if}
		</div>
	</div>

	<div class="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
		<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
			<div>
				<h2 class="text-lg font-bold">JSON Preview</h2>
				<p class="text-sm text-slate-600">View the raw output before downloading.</p>
			</div>
			<div class="flex flex-wrap items-center gap-3">
				{#if showPreview && exportJson}
					<button 
						on:click={copyToClipboard}
						class="inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors {copied ? 'bg-green-50 text-green-700 border-green-200' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'}"
					>
						{#if copied}
							<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
							Copied!
						{:else}
							<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path></svg>
							Copy to clipboard
						{/if}
					</button>
				{/if}
				<button on:click={togglePreview} class="inline-flex min-h-11 items-center justify-center rounded-lg bg-slate-100 px-4 py-2 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-200">
					{showPreview ? 'Hide Preview' : 'Preview JSON'}
				</button>
			</div>
		</div>

		{#if previewError}
			<p class="text-red-600 text-sm font-medium mt-4">{previewError}</p>
		{/if}

		{#if showPreview}
			<div class="mt-6 overflow-x-auto">
				{#if loadingPreview}
					<div class="flex items-center gap-2 text-slate-500 text-sm italic py-4">
						<svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
						Loading preview data...
					</div>
				{:else if exportJson}
					<textarea 
						readonly
						class="h-[400px] w-full rounded-lg border-none bg-slate-900 p-4 font-mono text-xs text-slate-200 shadow-inner focus:outline-none focus:ring-2 focus:ring-blue-500 sm:text-sm"
						value={exportJson}
					></textarea>
				{/if}
			</div>
		{/if}
	</div>

	<div class="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
		<div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
			<div class="min-w-0">
				<h2 class="text-lg font-bold text-slate-900">Prompt Template Builder</h2>
				{#if exportJson}
					<p class="mt-1 text-sm text-slate-600">Assemble a copy-paste-ready prompt for external AI tools.</p>
				{:else}
					<p class="mt-1 text-sm text-slate-500">Generate an export first, then build your prompt template.</p>
				{/if}
			</div>
			{#if exportJson}
				<div class="flex flex-wrap gap-2">
					<button
						type="button"
						on:click={copyPromptToClipboard}
						class="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
					>
						{copiedPrompt ? 'Copied prompt' : 'Copy prompt'}
					</button>
				</div>
			{/if}
		</div>

		{#if exportJson}
			<div class="mt-6 space-y-6">
				<div class="space-y-2">
					<p class="text-sm font-medium text-slate-700">Intent</p>
					<div class="flex flex-wrap gap-2">
						{#each promptIntents as intent}
							<button
								type="button"
								on:click={() => { promptIntent = intent.value; }}
								class="rounded border px-3 py-2 text-sm font-medium transition-colors {promptIntent === intent.value ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}"
							>
								{intent.label}
							</button>
						{/each}
					</div>
				</div>

				<div class="space-y-2">
					<p class="text-sm font-medium text-slate-700">Optimized for</p>
					<div class="inline-flex w-full flex-wrap gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
						{#each promptModels as model}
							<button
								type="button"
								on:click={() => { promptModel = model.value; }}
								class="rounded px-3 py-2 text-sm font-semibold transition-colors {promptModel === model.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-white/70'}"
							>
								{model.label}
							</button>
						{/each}
					</div>
				</div>

				{#if promptWarnings.length > 0}
					<div class="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
						<ul class="space-y-1">
							{#each promptWarnings as warning}
								<li>{warning}</li>
							{/each}
						</ul>
					</div>
				{/if}

				<div class="space-y-2">
					<label class="block text-sm font-medium text-slate-700" for="prompt-question">Your question</label>
					<textarea
						id="prompt-question"
						bind:value={promptQuestion}
						rows="4"
						class="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500"
						placeholder={questionPlaceholder}
					></textarea>
				</div>

				<div class="space-y-2">
					<div class="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
						<p class="text-sm font-medium text-slate-700">Prompt preview</p>
						<p class="text-xs text-slate-500">{scopeLabel}</p>
					</div>
					<textarea
						readonly
						class="h-[420px] w-full rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs text-slate-100 shadow-inner focus:outline-none sm:text-sm"
						value={builtPrompt}
					></textarea>
				</div>
			</div>
		{/if}
	</div>
</div>
