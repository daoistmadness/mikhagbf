<script lang="ts">
	import '../app.css';
	import { page } from '$app/stores';

	let navOpen = false;

	const navGroups = [
		{
			label: 'Dashboard',
			links: [
				{ href: '/', label: 'Home' },
				{ href: '/readiness', label: 'Readiness' }
			]
		},
		{
			label: 'Roster',
			links: [
				{ href: '/roster/characters', label: 'Characters' },
				{ href: '/roster/weapons', label: 'Weapons' },
				{ href: '/roster/summons', label: 'Summons' }
			]
		},
		{
			label: 'Builds',
			links: [
				{ href: '/grids', label: 'Grids' },
				{ href: '/teams', label: 'Teams' }
			]
		},
		{
			label: 'Routine',
			links: [{ href: '/recurring-tasks', label: 'Tasks' }]
		},
		{
			label: 'Data',
			links: [{ href: '/sync-tool', label: 'Sync Wiki Data' }]
		},
		{
			label: 'AI',
			links: [{ href: '/export', label: 'AI Export' }]
		}
	];

	function toggleNav() {
		navOpen = !navOpen;
	}

	function closeNav() {
		navOpen = false;
	}
</script>

<div class="min-h-screen bg-slate-50 text-slate-900 md:flex md:overflow-hidden">
	<div class="md:hidden sticky top-0 z-30 border-b border-slate-200 bg-white">
		<div class="flex items-center justify-between gap-3 px-4 py-3">
			<div>
				<p class="text-xs font-semibold uppercase tracking-wide text-slate-400">GBF roster manager</p>
				<p class="text-sm font-semibold text-slate-900">Navigation</p>
			</div>
			<button
				type="button"
				on:click={toggleNav}
				class="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
				aria-label="Toggle navigation"
				aria-expanded={navOpen}
			>
				<svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
					{#if navOpen}
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
					{:else}
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
					{/if}
				</svg>
			</button>
		</div>
		{#if navOpen}
			<nav class="border-t border-slate-100 bg-white px-4 py-4">
				<div class="space-y-4">
					{#each navGroups as group}
						<div class="space-y-1">
							<p class="text-[11px] font-bold uppercase tracking-wide text-slate-400">{group.label}</p>
							<div class="grid gap-1">
								{#each group.links as link}
									<a
										href={link.href}
										on:click={closeNav}
										class="rounded-md px-3 py-2 text-sm font-medium transition-colors {
											$page.url.pathname === link.href || (link.href !== '/' && $page.url.pathname.startsWith(link.href + '/'))
												? 'bg-blue-100 text-blue-900'
												: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
										}"
									>
										{link.label}
									</a>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			</nav>
		{/if}
	</div>

	<aside class="hidden md:flex md:w-64 md:flex-col md:border-r md:border-slate-200 md:bg-white">
		<div class="sticky top-0 flex h-screen flex-col overflow-y-auto py-6">
			<nav class="px-4 space-y-5">
				{#each navGroups as group}
					<div>
						<p class="px-4 text-[11px] font-bold uppercase tracking-wide text-slate-400">{group.label}</p>
						<div class="mt-1 space-y-1">
							{#each group.links as link}
								<a
									href={link.href}
									class="block rounded-md px-4 py-2 text-sm font-medium transition-colors {
										$page.url.pathname === link.href || (link.href !== '/' && $page.url.pathname.startsWith(link.href + '/'))
											? 'bg-blue-100 text-blue-900'
											: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
									}"
								>
									{link.label}
								</a>
							{/each}
						</div>
					</div>
				{/each}
			</nav>
		</div>
	</aside>

	<main class="min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
		<div class="px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
			<slot />
		</div>
	</main>
</div>
