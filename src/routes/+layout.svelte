<script lang="ts">
	import '../app.css';
	import { page } from '$app/stores';
	import { tick } from 'svelte';
	import type { Snippet } from 'svelte';
	import AccountMenu from '$lib/components/AccountMenu.svelte';

	import type { LayoutData } from './$types';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	let navOpen = $state(false);
	let navButton = $state<HTMLButtonElement>();
	let firstNavLink = $state<HTMLAnchorElement>();

	const navGroups = [
		{
			label: 'Dashboard',
			links: [
				{ href: '/', label: 'Home' },
				{ href: '/readiness', label: 'Readiness' },
				{ href: '/profile', label: 'Profile & Account' }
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
			links: [
				{ href: '/sync-tool', label: 'Sync Wiki Data' },
				{ href: '/backup', label: 'Backup / Restore' }
			]
		},
		{
			label: 'Analysis',
			links: [
				{ href: '/advisor', label: 'Prompt Builder' },
				{ href: '/export', label: 'Structured Export' }
			]
		}
	];

	async function openNav() {
		navOpen = true;
		await tick();
		firstNavLink?.focus();
	}

	async function closeNav() {
		const wasOpen = navOpen;
		navOpen = false;
		if (wasOpen) {
			await tick();
			navButton?.focus();
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && navOpen) void closeNav();
	}

	function isActive(href: string) {
		return $page.url.pathname === href || (href !== '/' && $page.url.pathname.startsWith(`${href}/`));
	}

	function isAuthShell(pathname: string) {
		return pathname === '/login' || pathname === '/welcome' || pathname === '/landing' || pathname.startsWith('/share/') || pathname.startsWith('/gbf');
	}

	const bottomNav = [
		{ href: '/', label: 'Home' },
		{ href: '/roster/characters', label: 'Roster' },
		{ href: '/grids', label: 'Grids' },
		{ href: '/recurring-tasks', label: 'Tasks' },
		{ href: '/advisor', label: 'Prompts' }
	];
</script>

<svelte:head>
	<title>Mikhagbf | GBF Roster & Grid Manager</title>
	<meta
		name="description"
		content="Track your Granblue Fantasy roster, build weapon grids, manage teams, and export your account state for AI advisor analysis."
	/>
	<link rel="canonical" href={data.canonicalUrl} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Mikhagbf" />
	<meta property="og:title" content="Mikhagbf | GBF Roster & Grid Manager" />
	<meta
		property="og:description"
		content="Track your Granblue Fantasy roster, build weapon grids, manage teams, and export your account state for AI advisor analysis."
	/>
	<meta property="og:image" content={data.ogImageUrl} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="Mikhagbf - GBF Roster & Grid Manager" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Mikhagbf | GBF Roster & Grid Manager" />
	<meta
		name="twitter:description"
		content="Track your Granblue Fantasy roster, build weapon grids, manage teams, and export your account state for AI advisor analysis."
	/>
	<meta name="twitter:image" content={data.ogImageUrl} />
	<meta name="robots" content={data.robots} />
</svelte:head>

<svelte:window onkeydown={handleKeydown} />

{#if isAuthShell($page.url.pathname)}
	{@render children?.()}
{:else}
<div class="drawer lg:drawer-open">
	<input id="app-nav-drawer" bind:checked={navOpen} type="checkbox" class="drawer-toggle" />

	<div class="drawer-content flex min-h-screen flex-col bg-base-200 text-base-content">
		<header class="sticky top-0 z-20 border-b border-base-200 bg-base-100/95 backdrop-blur lg:hidden">
			<div class="navbar min-h-0 px-4 py-3">
				<div class="navbar-start gap-3">
					<button bind:this={navButton} type="button" class="btn btn-ghost btn-square min-h-11 h-11 w-11" aria-label="Open navigation" aria-expanded={navOpen} aria-controls="app-navigation" onclick={openNav}>
						<span class="text-lg" aria-hidden="true">☰</span>
					</button>
					<div>
						<p class="text-xs font-semibold uppercase tracking-wide text-base-content/40">GBF roster manager</p>
						<p class="text-sm font-semibold text-base-content">Power-user tools</p>
					</div>
				</div>
				<div class="navbar-end gap-2">
					<a href="/advisor" class="btn btn-primary btn-sm min-h-10">Advisor</a>
					{#if data.user}
						<AccountMenu />
					{/if}
				</div>
			</div>
		</header>

		<main class="min-w-0 flex-1 overflow-x-hidden pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
			<div class="px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
				{@render children?.()}
			</div>
		</main>

		<nav class="btm-nav z-40 min-h-16 border-t border-base-200 bg-base-100/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Primary mobile navigation">
			{#each bottomNav as item (item.href)}
				<a href={item.href} class="min-h-16 {isActive(item.href) ? 'active' : ''}" aria-current={isActive(item.href) ? 'page' : undefined}>
					<span class="text-xs font-medium">{item.label}</span>
				</a>
			{/each}
		</nav>
	</div>

	<aside class="drawer-side z-50" id="app-navigation" aria-label="Application navigation">
		<label for="app-nav-drawer" class="drawer-overlay" aria-label="Close navigation"></label>
		<div class="min-h-full w-[min(20rem,calc(100vw-2rem))] bg-base-100 text-base-content flex flex-col justify-between">
			<div>
				<div class="border-b border-base-200 px-5 py-5">
					<p class="text-xs font-semibold uppercase tracking-wide text-base-content/40">GBF roster manager</p>
					<h2 class="mt-1 text-lg font-bold">Navigation</h2>
				</div>
				<nav class="space-y-5 px-3 py-4">
					{#each navGroups as group (group.label)}
						<div>
							<p class="px-3 text-[0.6875rem] font-bold uppercase tracking-wide text-base-content/40">{group.label}</p>
							<div class="mt-1 space-y-1">
								{#each group.links as link (link.href)}
									{#if group.label === 'Dashboard' && link.href === '/'}
										<a
											bind:this={firstNavLink}
											href={link.href}
											onclick={closeNav}
											class="flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-medium transition-colors {isActive(link.href) ? 'bg-primary/10 text-primary' : 'text-base-content/70 hover:bg-base-200 hover:text-base-content'}"
										>
											{link.label}
										</a>
									{:else}
										<a
											href={link.href}
											onclick={closeNav}
											class="flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-medium transition-colors {isActive(link.href) ? 'bg-primary/10 text-primary' : 'text-base-content/70 hover:bg-base-200 hover:text-base-content'}"
										>
											{link.label}
										</a>
									{/if}
								{/each}
							</div>
						</div>
					{/each}
				</nav>
			</div>

			{#if data.user}
				<div class="border-t border-base-200 p-4 bg-base-200/20">
					<div class="flex items-center justify-between gap-3">
						<div class="flex items-center gap-2.5 min-w-0">
							<div class="avatar placeholder shrink-0">
								<div class="bg-primary/10 text-primary rounded-full w-9 h-9 flex items-center justify-center font-bold text-xs">
									U
								</div>
							</div>
							<div class="min-w-0">
								<p class="text-[0.625rem] font-bold uppercase tracking-wider text-base-content/40 leading-none">Active Account</p>
								<p class="text-xs font-mono text-base-content/70 truncate mt-1">ID: {data.user.id.slice(0, 8)}</p>
							</div>
						</div>
						<AccountMenu />
					</div>
				</div>
			{/if}
		</div>
	</aside>
</div>
{/if}
