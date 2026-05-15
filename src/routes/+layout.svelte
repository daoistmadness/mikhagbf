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

<div class="min-h-screen bg-base-200 text-base-content md:flex md:overflow-hidden">
	<div class="md:hidden sticky top-0 z-30 border-b border-base-200 bg-base-100">
		<div class="px-4 py-3">
			<p class="text-xs font-semibold uppercase tracking-wide text-base-content/40">GBF roster manager</p>
			<p class="text-sm font-semibold text-base-content">Navigation</p>
		</div>
		<nav class="border-t border-base-200 bg-base-100 px-4 py-4">
			<div class="space-y-4">
				{#each navGroups as group}
					<div class="space-y-1">
						<p class="text-[11px] font-bold uppercase tracking-wide text-base-content/40">{group.label}</p>
						<div class="grid gap-1">
							{#each group.links as link}
								<a
									href={link.href}
									class="rounded-md px-3 py-2 text-sm font-medium transition-colors {
										$page.url.pathname === link.href || (link.href !== '/' && $page.url.pathname.startsWith(link.href + '/'))
											? 'bg-primary/10 text-primary'
											: 'text-base-content/70 hover:bg-base-200 hover:text-base-content'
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
	</div>

	<aside class="hidden md:flex md:w-64 md:flex-col md:border-r md:border-base-200 md:bg-base-100">
		<div class="sticky top-0 flex h-screen flex-col overflow-y-auto py-6">
			<nav class="px-4 space-y-5">
				{#each navGroups as group}
					<div>
						<p class="px-4 text-[11px] font-bold uppercase tracking-wide text-base-content/40">{group.label}</p>
						<div class="mt-1 space-y-1">
							{#each group.links as link}
								<a
									href={link.href}
									class="block rounded-md px-4 py-2 text-sm font-medium transition-colors {
										$page.url.pathname === link.href || (link.href !== '/' && $page.url.pathname.startsWith(link.href + '/'))
											? 'bg-primary/10 text-primary'
											: 'text-base-content/70 hover:bg-base-200 hover:text-base-content'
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
