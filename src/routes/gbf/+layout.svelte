<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { LayoutData } from './$types';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();
</script>

<div class="min-h-screen overflow-x-clip bg-neutral text-neutral-content selection:bg-warning selection:text-warning-content flex flex-col">
	<header class="border-b border-neutral-content/10">
		<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
			<div class="py-3 text-[0.65rem] uppercase tracking-[0.32em] text-neutral-content/55 sm:flex sm:items-center sm:justify-between border-b border-neutral-content/10">
				<p>Privacy-First GBF Planning Hub</p>
				<p>Public library • Crawlable guides • Structured exports</p>
			</div>
			<div class="flex items-center justify-between gap-4 border-t border-neutral-content/10 py-5">
				<a href="/landing" class="flex flex-col min-w-0 hover:opacity-80 transition-opacity">
					<p class="font-mono text-xs uppercase tracking-[0.28em] text-warning">🌌 GBF Roster Manager</p>
					<p class="mt-1 text-sm text-neutral-content/72">Planning & Progression Guides</p>
				</a>
				<nav class="flex items-center gap-3">
					<a href="/gbf" class="btn btn-primary btn-sm" aria-current="page">Library</a>
					{#if data.user}
						<a href="/" class="btn btn-primary btn-sm">Dashboard</a>
					{:else}
						<a href="/login" class="btn btn-ghost btn-sm">Log in</a>
						<a href="/welcome" class="btn btn-primary btn-sm">Create Account</a>
					{/if}
				</nav>
			</div>
		</div>
	</header>

	<main class="flex-grow">
		{@render children?.()}
	</main>

	<footer class="bg-neutral py-8">
		<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
			<div class="border border-neutral-content/10 bg-base-100/5 p-5 text-sm leading-7 text-neutral-content/70 sm:p-6 space-y-4">
				<div class="flex flex-wrap gap-x-6 gap-y-2 text-xs font-mono uppercase tracking-[0.15em] border-b border-neutral-content/10 pb-4">
					<a href="/gbf" class="text-warning hover:underline">Planning Library</a>
					<a href="/gbf/roster-planner" class="text-neutral-content/78 hover:underline">Roster Planner</a>
					<a href="/gbf/weapon-grid-planner" class="text-neutral-content/78 hover:underline">Grid Planner</a>
					<a href="/gbf/team-planner" class="text-neutral-content/78 hover:underline">Team Planner</a>
					<a href="/gbf/ai-roster-analysis-export" class="text-neutral-content/78 hover:underline">AI Export</a>
				</div>
				<div>
					<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Colophon</p>
					<p class="mt-3">© 2026 GBF Roster Manager. Built with privacy and high performance in mind.</p>
					<p class="font-mono text-[0.68rem] uppercase tracking-[0.24em] text-neutral-content/58">Private roster planning. Structured exports. Built for long-term GBF optimization.</p>
				</div>
			</div>
		</div>
	</footer>
</div>
