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

	let lastExport: string | null = null;
	let downloading = false;
	let downloadError: string | null = null;
	let exportScope: ExportScope = 'full';
	let exportElement: ExportElement = 'Fire';
	$: selectedScope = exportScopes.find((scope) => scope.value === exportScope) ?? exportScopes[0];

	let showPreview = false;
	let previewData: string | null = null;
	let loadingPreview = false;
	let previewError: string | null = null;

	let copied = false;
	let copyTimeout: ReturnType<typeof setTimeout>;

	onMount(() => {
		lastExport = localStorage.getItem('gbf_last_export');
	});

	async function downloadRoster() {
		downloading = true;
		downloadError = null;
		
		try {
			const params = new URLSearchParams({ scope: exportScope });
			if (exportScope !== 'full' && selectedScope.needsElement) params.set('element', exportElement);
			const res = await fetch(`/api/export/roster?${params.toString()}`);
			if (!res.ok) {
				const data = await res.json().catch(() => ({})) as { error?: unknown };
				throw new Error(typeof data.error === 'string' ? data.error : `HTTP Error ${res.status}`);
			}
			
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
		
		if (showPreview && !previewData) {
			loadingPreview = true;
			previewError = null;
			try {
				const params = new URLSearchParams({ scope: exportScope });
				if (exportScope !== 'full' && selectedScope.needsElement) params.set('element', exportElement);
				const data = await apiFetch<any>(`/api/export/roster?${params.toString()}`);
				previewData = JSON.stringify(data, null, 2);
			} catch (err: any) {
				previewError = err.message || 'Failed to fetch preview data';
				showPreview = false;
			} finally {
				loadingPreview = false;
			}
		}
	}

	async function copyToClipboard() {
		if (!previewData) return;
		try {
			await navigator.clipboard.writeText(previewData);
			copied = true;
			if (copyTimeout) clearTimeout(copyTimeout);
			copyTimeout = setTimeout(() => { copied = false; }, 2000);
		} catch (err) {
			console.error('Clipboard copy failed', err);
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
				{#if showPreview && previewData}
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
				{:else if previewData}
					<textarea 
						readonly
						class="h-[400px] w-full rounded-lg border-none bg-slate-900 p-4 font-mono text-xs text-slate-200 shadow-inner focus:outline-none focus:ring-2 focus:ring-blue-500 sm:text-sm"
						value={previewData}
					></textarea>
				{/if}
			</div>
		{/if}
	</div>
</div>
