<script lang="ts">
	import { onMount } from 'svelte';
	import { apiFetch } from '$lib/api';
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { promptTemplates, type PromptTemplate } from '$lib/prompt-templates';

	const exportElements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;
	type ExportElement = typeof exportElements[number];

	type PromptModel = 'universal' | 'claude' | 'gemini' | 'gpt55';
	const promptModels: Array<{ value: PromptModel; label: string; description: string }> = [
		{ value: 'universal', label: 'Universal (Any LLM)', description: 'A standard markdown format suitable for any general model.' },
		{ value: 'claude', label: 'Claude (Anthropic)', description: 'Optimized with structured XML tags for Sonnet/Opus models.' },
		{ value: 'gemini', label: 'Gemini (Google)', description: 'Formatted for Gemini 1.5/2.0 Pro, urging citation of specific JSON blocks.' },
		{ value: 'gpt55', label: 'GPT-4o / GPT-5', description: 'Structured with explicit system instructions and user sections.' }
	];

	// State
	let selectedTemplateId: string = 'fa-team-build';
	let selectedElement: ExportElement = 'Fire';
	let raidName: string = '';
	let includeUnowned = false;
	let includeCharacterDetails = false;
	let selectedModel: PromptModel = 'universal';
	let customQuestion: string = '';

	let exportJson: string | null = null;
	let generatedPrompt: string = '';
	let generating = false;
	let error: string | null = null;
	let copied = false;
	let copyTimeout: ReturnType<typeof setTimeout>;

	$: selectedTemplate = promptTemplates.find(t => t.id === selectedTemplateId) ?? promptTemplates[0];

	// Automatically update prompt when dependent options change, but keep the JSON if it is already fetched
	$: {
		if (selectedTemplateId || selectedElement || raidName || includeUnowned || includeCharacterDetails || selectedModel || customQuestion) {
			rebuildPromptFromCache();
		}
	}

	function getCategoryColor(category: PromptTemplate['category']) {
		switch (category) {
			case 'team': return 'badge-primary';
			case 'grid': return 'badge-secondary';
			case 'account': return 'badge-accent';
			case 'raid': return 'badge-error';
			case 'progression': return 'badge-info';
			default: return 'badge-ghost';
		}
	}

	async function generatePrompt() {
		generating = true;
		error = null;
		exportJson = null;
		generatedPrompt = '';

		try {
			const scope = selectedTemplate.scope;
			const params = new URLSearchParams({ scope });
			
			if (selectedTemplate.needsElement) {
				params.set('element', selectedElement);
			}
			if (includeUnowned && (scope === 'full' || scope === 'element')) {
				params.set('include_unowned', 'true');
			}
			if (includeCharacterDetails) {
				params.set('include_character_details', 'true');
			}

			const data = await apiFetch<any>(`/api/export/roster?${params.toString()}`);
			exportJson = JSON.stringify(data, null, 2);
			rebuildPromptFromCache();
		} catch (err: any) {
			error = err.message || 'Failed to fetch roster data';
		} finally {
			generating = false;
		}
	}

	function rebuildPromptFromCache() {
		if (!exportJson) return;

		let promptBase = selectedTemplate.buildPrompt(exportJson, {
			element: selectedElement,
			raidName: raidName
		});

		// Apply custom question if freeform template is used
		if (selectedTemplate.id === 'freeform') {
			const questionPlaceholder = '[Insert custom question here, e.g. "Should I build a Kengo team?"]';
			const finalQuestion = customQuestion.trim() || 'Analyze my roster and answer any query I might have based on the data.';
			promptBase = promptBase.replace(questionPlaceholder, finalQuestion);
		}

		generatedPrompt = wrapPromptByModel(promptBase);
	}

	function wrapPromptByModel(promptText: string): string {
		const role = 'You are an expert Granblue Fantasy tactical advisor specializing in Full Auto team building, grid optimization, and account progression for endgame content.';
		
		if (selectedModel === 'claude') {
			return promptText; // The template is already optimized or we can wrap it:
		} else if (selectedModel === 'gpt55') {
			return `[SYSTEM INSTRUCTIONS]\n${role}\nOptimized for OpenAI-style reasoning models. Ground every actionable recommendation in the roster schema.\n\n${promptText}`;
		} else if (selectedModel === 'gemini') {
			return `[ROLE]\n${role}\nOptimized for Google Gemini. Use broad tactical reasoning, but cite exact payload fields when making recommendations.\n\n${promptText}`;
		}
		
		return `# GBF AI Advisor Roster Prompt\n${role}\n\n${promptText}`;
	}

	// Token count estimation (roughly 4 characters per token)
	$: charCount = generatedPrompt.length;
	$: tokenEstimate = Math.ceil(charCount / 4);
	$: tokenStatus = getTokenStatus(tokenEstimate);

	function getTokenStatus(estimate: number) {
		if (estimate === 0) return { label: 'Empty', color: 'badge-ghost', desc: 'No prompt generated' };
		if (estimate < 32000) return { label: 'Excellent', color: 'badge-success text-success-content', desc: 'Fits easily in all modern AI models' };
		if (estimate < 128000) return { label: 'Medium', color: 'badge-warning text-warning-content', desc: 'Fits Claude 3, GPT-4o, and Gemini' };
		return { label: 'Very Large', color: 'badge-error text-error-content', desc: 'May require Gemini 1.5/2.0 Pro or GPT-4o long-context' };
	}

	async function copyToClipboard() {
		if (!generatedPrompt) return;
		try {
			await navigator.clipboard.writeText(generatedPrompt);
			copied = true;
			if (copyTimeout) clearTimeout(copyTimeout);
			copyTimeout = setTimeout(() => { copied = false; }, 2000);
		} catch (err) {
			console.error('Failed to copy prompt', err);
		}
	}

	function downloadPrompt() {
		if (!generatedPrompt) return;
		const blob = new Blob([generatedPrompt], { type: 'text/plain;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `gbf_advisor_prompt_${selectedTemplate.id}.txt`;
		document.body.appendChild(a);
		a.click();
		URL.revokeObjectURL(url);
		document.body.removeChild(a);
	}
</script>

<svelte:head>
	<title>External AI Prompt Builder | GBF Roster Manager</title>
	<meta name="description" content="Build structured prompts from your Granblue Fantasy roster data for external AI analysis, grid review, and team planning." />
</svelte:head>

<div class="mx-auto max-w-6xl space-y-6 text-base-content pb-12">
	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Prompt Builder' }]} />

	<PageHeader
		title="External AI prompt builder"
		category="Analysis Tools"
		description="Wrap your roster data in domain-aware prompt templates for external AI analysis, team review, and long-term account planning."
	>
		<span slot="metadata" class="badge badge-primary badge-sm">Theorycrafting</span>
	</PageHeader>

	<!-- Step Progress Indicator -->
	<div class="steps steps-horizontal w-full min-w-0 overflow-x-auto rounded-box bg-base-100 p-3 shadow-sm text-xs">
		<div class="step step-primary">1. Select Tactical Template</div>
		<div class="step {exportJson ? 'step-primary' : ''}">2. Refine Scope</div>
		<div class="step {exportJson ? 'step-primary' : ''}">3. Copy & Ask AI</div>
	</div>

	<!-- Main grid layout -->
	<div class="grid gap-6 lg:grid-cols-[1fr_350px]">
		<!-- Left: Template catalog & Prompt builder -->
		<div class="space-y-6">
			<!-- Template Catalog -->
			<section class="card bg-base-100 border border-base-200 shadow-sm">
				<div class="card-body p-5 gap-4">
					<h2 class="card-title text-base sm:text-lg flex items-center gap-2 font-bold">
						<svg class="h-5 w-5 text-primary shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path>
						</svg>
						Select a Tactical Question
					</h2>
					<p class="text-xs text-base-content/65">
						Choose a template modeled after how veteran GBF players critique layouts, construct Full-Auto chains, or plan sparks.
					</p>

					<div class="grid gap-3 sm:grid-cols-2 mt-2">
						{#each promptTemplates as template (template.id)}
							<button
								type="button"
								on:click={() => { selectedTemplateId = template.id; }}
								class="card text-left border p-4 transition-all hover:border-primary/50 hover:bg-base-200/30 hover:scale-[1.01] focus:outline-none focus:ring-2 focus:ring-primary {selectedTemplateId === template.id ? 'border-primary bg-primary/5 shadow-sm' : 'border-base-200 bg-base-100'}"
							>
								<div class="flex items-start justify-between gap-2">
									<div class="flex items-center gap-2">
										<span class="text-xl" aria-hidden="true">{template.icon}</span>
										<span class="font-bold text-sm text-base-content">{template.title}</span>
									</div>
									<span class="badge {getCategoryColor(template.category)} badge-xs uppercase font-bold shrink-0">{template.category}</span>
								</div>
								<p class="mt-2 text-xs leading-relaxed text-base-content/70">{template.description}</p>
								<div class="mt-3 flex items-center justify-between text-[10px] text-base-content/55">
									<span>Scope: <strong class="uppercase">{template.scope}</strong></span>
									{#if selectedTemplateId === template.id}
										<span class="text-primary font-bold">Selected ✓</span>
									{/if}
								</div>
							</button>
						{/each}
					</div>
				</div>
			</section>

			<!-- Prompt Output Area (shows after prompt is generated) -->
			{#if generatedPrompt}
				<section class="card bg-base-100 border border-base-200 shadow-sm transition-all animate-fade-in">
					<div class="card-body p-4 sm:p-6 gap-4">
						<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
							<div>
								<h2 class="card-title text-base sm:text-lg font-bold text-success flex items-center gap-1.5">
									<span class="h-2 w-2 rounded-full bg-success"></span>
									AI Prompt Ready!
								</h2>
								<p class="text-xs text-base-content/65">You can edit the prompt text below directly before copying.</p>
							</div>

							<div class="flex flex-wrap gap-2">
								<button on:click={copyToClipboard} class="btn btn-sm {copied ? 'btn-success text-success-content' : 'btn-primary'} min-h-10 font-bold">
									{#if copied}
										<svg class="h-4 w-4 mr-1 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
											<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
										</svg>
										Copied Prompt!
									{:else}
										<svg class="h-4 w-4 mr-1 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
											<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 002 2h2a2 2 0 012-2h2a2 2 0 012 2m-5 4h5m-5 4h5m-5 4h5"></path>
										</svg>
										Copy Prompt
									{/if}
								</button>
								<button on:click={downloadPrompt} class="btn btn-outline btn-sm min-h-10 font-bold">
									<svg class="h-4 w-4 mr-1 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
										<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
									</svg>
									Download .txt
								</button>
							</div>
						</div>

						<!-- Statistics bar -->
						<div class="flex flex-wrap items-center gap-3 bg-base-200/50 border border-base-200 rounded-lg p-3 text-xs">
							<div class="flex items-center gap-1.5">
								<span class="font-semibold">Estimated Size:</span>
								<span class="badge badge-ghost font-mono">{(charCount / 1024).toFixed(1)} KB</span>
							</div>
							<div class="flex items-center gap-1.5">
								<span class="font-semibold">Tokens (Est.):</span>
								<span class="badge badge-ghost font-mono">{tokenEstimate.toLocaleString()}</span>
							</div>
							<div class="flex items-center gap-1.5">
								<span class="font-semibold">Model Fit:</span>
								<span class="badge {tokenStatus.color}">{tokenStatus.label}</span>
							</div>
							<span class="text-[11px] text-base-content/50 hidden md:inline ml-auto">{tokenStatus.desc}</span>
						</div>

						<!-- Prompt Area -->
						<div class="space-y-1">
							<label class="sr-only" for="generated-prompt">Generated prompt text</label>
							<textarea
								id="generated-prompt"
								bind:value={generatedPrompt}
								class="h-[360px] w-full rounded-lg border border-base-300 bg-base-300/40 p-4 font-mono text-xs text-base-content shadow-inner focus:outline-none focus:ring-2 focus:ring-primary sm:h-[460px] sm:text-sm resize-y"
							></textarea>
						</div>
					</div>
				</section>
			{:else}
				<!-- Placeholder State -->
				<section class="card border border-dashed border-base-300 bg-base-100 shadow-sm p-8 text-center text-base-content/70">
					<span class="text-4xl block mb-2" aria-hidden="true">💡</span>
					<h3 class="font-bold text-base text-base-content">Prompt Not Generated Yet</h3>
					<p class="text-xs mt-1 max-w-md mx-auto">
						Refine the scope in the right panel and click <strong>Generate Prompt</strong> to inject your latest roster JSON into the selected tactical template.
					</p>
				</section>
			{/if}
		</div>

		<!-- Right: Configuration Panel -->
		<aside class="space-y-6">
			<section class="card bg-base-100 border border-base-200 shadow-sm sticky top-6">
				<div class="card-body p-4 sm:p-5 gap-4">
					<h2 class="card-title text-base sm:text-lg font-bold flex items-center gap-2">
						<svg class="h-5 w-5 text-primary shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"></path>
						</svg>
						Configure Scope
					</h2>

					<!-- Element Filter (if needed by template) -->
					{#if selectedTemplate.needsElement}
						<div class="space-y-2">
							<span class="text-xs font-bold uppercase tracking-wider text-base-content/60 block">Filter Element</span>
							<div class="grid grid-cols-3 gap-1">
								{#each exportElements as element}
									<button
										type="button"
										on:click={() => { selectedElement = element; }}
										class="btn btn-xs min-h-8 text-[11px] {selectedElement === element ? 'btn-primary' : 'btn-outline border-base-300 hover:border-primary/50'}"
									>
										{element}
									</button>
								{/each}
							</div>
							<p class="text-[10px] text-base-content/50 leading-normal mt-1">
								Pulls ONLY data relevant to {selectedElement}, which heavily compresses the payload size.
							</p>
						</div>
					{/if}

					<!-- Raid Name Input (if needed by template) -->
					{#if selectedTemplate.needsRaidName}
						<div class="space-y-2">
							<label class="text-xs font-bold uppercase tracking-wider text-base-content/60 block" for="raid-name-input">Target Raid</label>
							<input
								id="raid-name-input"
								type="text"
								bind:value={raidName}
								placeholder="e.g. Cosmos HL, Mugen HL"
								class="input input-sm input-bordered w-full text-xs"
							/>
							<p class="text-[10px] text-base-content/50 leading-normal mt-1">
								The AI will analyze triggers specific to this raid and match them against your roster.
							</p>
						</div>
					{/if}

					<!-- Custom Question for Freeform -->
					{#if selectedTemplate.id === 'freeform'}
						<div class="space-y-2">
							<label class="text-xs font-bold uppercase tracking-wider text-base-content/60 block" for="custom-question-input">Custom Question</label>
							<textarea
								id="custom-question-input"
								bind:value={customQuestion}
								rows="3"
								placeholder="e.g., Should I build a Kengo team with these units?"
								class="textarea textarea-bordered textarea-sm w-full text-xs"
							></textarea>
							<p class="text-[10px] text-base-content/50 leading-normal">
								State what you want the AI to focus on in your roster.
							</p>
						</div>
					{/if}

					<!-- LLM Target Model Wrapper -->
					<div class="space-y-2">
						<label class="text-xs font-bold uppercase tracking-wider text-base-content/60 block" for="llm-model-select">Target AI Model</label>
						<select
							id="llm-model-select"
							bind:value={selectedModel}
							class="select select-sm select-bordered w-full text-xs font-medium"
						>
							{#each promptModels as model}
								<option value={model.value}>{model.label}</option>
							{/each}
						</select>
						<p class="text-[10px] text-base-content/50 leading-normal">
							Wraps the prompt with instructions optimized for the selected model.
						</p>
					</div>

					<!-- Advanced Toggles (if scope allows) -->
					{#if selectedTemplate.scope === 'full' || selectedTemplate.scope === 'element'}
						<div class="space-y-3 border-t border-base-200 pt-3">
							<span class="text-xs font-bold uppercase tracking-wider text-base-content/60 block">Advanced Options</span>
							
							<div class="form-control rounded-box border border-base-200 bg-base-200/30 p-2.5">
								<label class="label cursor-pointer justify-start gap-2.5 p-0">
									<input type="checkbox" bind:checked={includeUnowned} class="toggle toggle-primary toggle-xs" />
									<span class="label-text font-bold text-xs">Include Unowned items</span>
								</label>
								<p class="mt-1 text-[10px] leading-normal text-base-content/60">
									{#if includeUnowned}
										Includes all catalog items as unowned reference rows (helps AI recommend what to farm).
									{:else}
										Restricts JSON strictly to owned copies. <strong>Saves ~60% size!</strong>
									{/if}
								</p>
							</div>

							<div class="form-control rounded-box border border-base-200 bg-base-200/30 p-2.5">
								<label class="label cursor-pointer justify-start gap-2.5 p-0">
									<input type="checkbox" bind:checked={includeCharacterDetails} class="toggle toggle-secondary toggle-xs" />
									<span class="label-text font-bold text-xs">Include Character Details</span>
								</label>
								<p class="mt-1 text-[10px] leading-normal text-base-content/60">
									Includes char skill breakdowns, passives, and ougi details (expands prompt size significantly).
								</p>
							</div>
						</div>
					{/if}

					<!-- Generate Action Button -->
					<div class="border-t border-base-200 pt-4 flex flex-col gap-2">
						<button
							on:click={generatePrompt}
							disabled={generating}
							class="btn btn-primary min-h-11 w-full font-bold"
						>
							{#if generating}
								<span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
								Generating Prompt...
							{:else}
								<svg class="h-4 w-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path>
								</svg>
								Generate Prompt
							{/if}
						</button>

						{#if error}
							<div class="alert alert-error items-start text-[11px] p-2.5 rounded-lg shadow-sm" role="alert">
								<div>
									<p class="font-bold">Failed to build prompt:</p>
									<p class="mt-0.5">{error}</p>
								</div>
								<button class="btn btn-outline btn-xs mt-1 shrink-0" on:click={generatePrompt}>Retry</button>
							</div>
						{/if}
					</div>
				</div>
			</section>
		</aside>
	</div>
</div>
