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

<div class="flex h-screen bg-slate-50 text-slate-900 overflow-hidden">
	<!-- Mobile Top Nav -->
	<div class="md:hidden flex items-center justify-end p-4 bg-white border-b border-slate-200 fixed w-full z-20 top-0">
		<button 
			on:click={toggleNav} 
			class="p-2 rounded hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
			aria-label="Toggle navigation"
		>
			<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
				{#if navOpen}
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
				{:else}
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
				{/if}
			</svg>
		</button>
	</div>

	<!-- Sidebar -->
	<aside class="{navOpen ? 'block' : 'hidden'} md:block fixed md:relative z-10 w-64 h-full bg-white border-r border-slate-200 pt-16 md:pt-6 overflow-y-auto">
		<nav class="px-4 space-y-5">
			{#each navGroups as group}
				<div>
					<p class="px-4 text-[11px] font-bold uppercase tracking-wide text-slate-400">{group.label}</p>
					<div class="mt-1 space-y-1">
						{#each group.links as link}
							<a 
								href={link.href}
								on:click={closeNav}
								class="block px-4 py-2 rounded-md text-sm font-medium transition-colors {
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
	</aside>

	<!-- Main Content -->
	<main class="flex-1 overflow-y-auto pt-16 md:pt-0 h-full w-full">
		<div class="p-6 h-full">
			<slot />
		</div>
	</main>
</div>
