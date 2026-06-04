<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { LayoutData } from './$types';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();
</script>

<div class="min-h-screen bg-base-100 text-base-content flex flex-col">
	<!-- Public Header -->
	<header class="border-b border-base-300 bg-base-100 sticky top-0 z-50 backdrop-blur-md bg-opacity-95">
		<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
			<!-- Top thin bar -->
			<div class="py-2 text-[0.7rem] uppercase tracking-[0.25em] text-base-content/60 sm:flex sm:items-center sm:justify-between border-b border-base-200">
				<p>Privacy-First GBF Planning Hub</p>
				<p>No Personal Identifiers • Private Database Isolation</p>
			</div>
			<!-- Brand header -->
			<div class="flex items-center justify-between gap-4 py-4">
				<a href="/landing" class="flex flex-col min-w-0 hover:opacity-80 transition-opacity">
					<p class="font-mono text-xs uppercase tracking-[0.2em] text-primary">🌌 GBF Roster Manager</p>
					<h2 class="text-sm font-semibold text-base-content/80 mt-0.5">Planning & Progression Guides</h2>
				</a>
				<nav class="flex items-center gap-3">
					<a href="/gbf" class="btn btn-ghost btn-sm">Library</a>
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

	<!-- Main Content Area -->
	<main class="flex-grow">
		{@render children?.()}
	</main>

	<!-- Public Footer -->
	<footer class="bg-base-200 border-t border-base-300 py-10">
		<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
			<div class="grid gap-8 md:grid-cols-3">
				<div>
					<p class="font-mono text-xs uppercase tracking-[0.2em] text-primary mb-3">🌌 GBF Roster Manager</p>
					<p class="text-sm text-base-content/70 leading-relaxed">
						A privacy-first Granblue Fantasy account planner. Track characters, weapons, summons, grids, teams, and recurring chores without sacrificing your data privacy.
					</p>
				</div>
				<div>
					<p class="text-xs font-bold uppercase tracking-wider text-base-content/50 mb-3">Planning Resources</p>
					<ul class="space-y-2 text-sm">
						<li><a href="/gbf/roster-planner" class="hover:text-primary transition-colors">Roster Planner</a></li>
						<li><a href="/gbf/weapon-grid-planner" class="hover:text-primary transition-colors">Weapon Grid Planner</a></li>
						<li><a href="/gbf/team-planner" class="hover:text-primary transition-colors">Team Planner</a></li>
						<li><a href="/gbf/ai-roster-analysis-export" class="hover:text-primary transition-colors">Structured AI Export</a></li>
					</ul>
				</div>
				<div>
					<p class="text-xs font-bold uppercase tracking-wider text-base-content/50 mb-3">Privacy & Control</p>
					<p class="text-sm text-base-content/70 leading-relaxed">
						No email required. Authenticate using a secure 20-digit token and PIN. Roster planners can be used manually, while the application provides a secure, structured workspace.
					</p>
				</div>
			</div>
			<div class="border-t border-base-300 mt-8 pt-6 text-center text-xs text-base-content/50">
				<p>© 2026 Mikhagbf Roster Manager. Built with privacy and operational clarity in mind.</p>
				<p class="mt-1 font-mono tracking-wide text-base-content/40">Private Roster Planning • Structured Exports • Granblue Fantasy Optimization</p>
			</div>
		</div>
	</footer>
</div>
