<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const features = [
		{
			emoji: '👥',
			title: 'Roster Tracking',
			description: 'Manage owned characters, weapons, and summons with awakening levels, transcendence stages, and notes.'
		},
		{
			emoji: '⚔️',
			title: 'Grid & Team Planning',
			description: 'Build precise layouts for all 6 elements. Optimize weapon keys, mainhands, support summon combinations, and front/backline positioning.'
		},
		{
			emoji: '📅',
			title: 'Recurring Tasks',
			description: 'Never miss daily host checks, weekly skips, or monthly chores. Set priority levels and customize templates to fit your progression goals.'
		},
		{
			emoji: '🧠',
			title: 'AI-Ready Export',
			description: 'Generate high-density, scope-isolated JSON models calibrated for external LLM models (e.g. Claude 3.5 Sonnet) to receive advanced advice.'
		},
		{
			emoji: '🔗',
			title: 'Optional Public Share',
			description: 'Publish securely randomized share URLs of your GBF roster snapshot without exposing usernames, emails, or personal details.'
		},
		{
			emoji: '💾',
			title: 'Backup & Restore',
			description: 'Keep full ownership of your account state. Seamlessly export complete database backups or restore local JSON copies at any time.'
		}
	];

	const safetyItems = [
		{
			title: 'No Email Required',
			text: 'Your registration stores zero personal identifiers. No password resets, no tracking, and 100% absolute data privacy.'
		},
		{
			title: 'Token + PIN Login',
			text: 'Access your secure database isolations using a cryptographically unique 20-digit numeric token and a personal PIN.'
		},
		{
			title: 'Optional Sharing',
			text: 'Roster exports are disabled by default. You have absolute control to enable, disable, or regenerate link slugs whenever you wish.'
		},
		{
			title: 'Account-Scoped Isolation',
			text: 'Roster, grid, team, and chore progression states are partitioned per-user. registry items remain canonical global entities.'
		}
	];

	const steps = [
		{ num: '1', title: 'Create Account', text: 'Instantly spin up a private partition in seconds.' },
		{ num: '2', title: 'Save Token', text: 'Securely save your generated 20-digit numeric recovery key.' },
		{ num: '3', title: 'Sync Registry', text: 'Import weapons, characters, and summons via browser wiki sync.' },
		{ num: '4', title: 'Track Roster', text: 'Record stars, transcendence depths, keys, and teams.' },
		{ num: '5', title: 'Export or Share', text: 'Generate AI advice payloads or distribute read-only links.' }
	];
</script>

<svelte:head>
	<title>Mikhagbf Roster Manager | Premium GBF Roster & Grid Optimizer</title>
	<meta name="description" content="Optimize your Granblue Fantasy account with a localized, privacy-first database tracker featuring wiki sync, element grids, team setups, recurring chores, and AI advice." />
</svelte:head>

<main class="min-h-screen bg-base-200 text-base-content selection:bg-primary selection:text-primary-content">
	<!-- Navbar Header -->
	<header class="sticky top-0 z-40 w-full border-b border-base-300 bg-base-100/90 backdrop-blur">
		<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
			<div class="navbar min-h-16 p-0 justify-between">
				<div class="flex items-center gap-2">
					<span class="text-xl font-bold tracking-tight text-primary">🌌 GBF Roster Manager</span>
				</div>
				<div class="flex items-center gap-3">
					{#if data.user}
						<a href="/profile" class="btn btn-ghost btn-sm px-4">Account</a>
						<a href="/" class="btn btn-primary btn-sm px-4 font-semibold">Open App</a>
					{:else}
						<a href="/login" class="btn btn-ghost btn-sm px-4">Log in</a>
						<a href="/welcome" class="btn btn-primary btn-sm px-4 font-semibold">Get Started</a>
					{/if}
				</div>
			</div>
		</div>
	</header>

	<!-- Hero Section -->
	<section class="relative overflow-hidden py-16 sm:py-24 border-b border-base-300 bg-base-100">
		<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 relative z-10 text-center space-y-6">
			<div class="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-primary">
				🚀 Now Live: Privacy-First GBF Tracking
			</div>
			<h1 class="mx-auto max-w-3xl text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
				The Premium Optimizer for <span class="text-primary">Granblue Fantasy</span> Tacticians
			</h1>
			<p class="mx-auto max-w-2xl text-base sm:text-lg lg:text-xl leading-relaxed text-base-content/75">
				Manage your roster, plan weapon grids, build element teams, automate daily chores, and export high-density JSON custom-fit for advanced AI advice.
			</p>
			<div class="flex flex-col sm:flex-row justify-center items-center gap-4 pt-4">
				{#if data.user}
					<a href="/" class="btn btn-primary btn-md min-h-11 w-full sm:w-auto px-8 font-bold text-base shadow-lg shadow-primary/20">
						Open Dashboard
					</a>
					<a href="/profile" class="btn btn-outline btn-secondary btn-md min-h-11 w-full sm:w-auto px-8 font-semibold text-base">
						Manage Account
					</a>
				{:else}
					<a href="/welcome" class="btn btn-primary btn-md min-h-11 w-full sm:w-auto px-8 font-bold text-base shadow-lg shadow-primary/20">
						Create Free Account
					</a>
					<a href="/login" class="btn btn-outline btn-secondary btn-md min-h-11 w-full sm:w-auto px-8 font-semibold text-base">
						I already have a token
					</a>
				{/if}
			</div>
		</div>
	</section>

	<!-- Features Grid Section -->
	<section class="py-16 sm:py-24">
		<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
			<div class="text-center space-y-3">
				<h2 class="text-xs font-bold uppercase tracking-wider text-primary">Features</h2>
				<h3 class="text-3xl font-extrabold tracking-tight sm:text-4xl">Everything you need to optimize your roster</h3>
				<p class="mx-auto max-w-2xl text-sm leading-relaxed text-base-content/70">
					Custom-engineered dashboards built around the Granblue Fantasy meta to help you streamline your tactical decisions.
				</p>
			</div>

			<div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
				{#each features as feat}
					<div class="card border border-base-300 bg-base-100 shadow-sm hover:shadow-md transition-shadow rounded-xl">
						<div class="card-body p-6 gap-3">
							<div class="text-3xl" aria-hidden="true">{feat.emoji}</div>
							<h4 class="card-title text-base font-bold">{feat.title}</h4>
							<p class="text-sm text-base-content/75 leading-relaxed">{feat.description}</p>
						</div>
					</div>
				{/each}
			</div>
		</div>
	</section>

	<!-- Safety & Privacy Section -->
	<section class="py-16 sm:py-24 border-y border-base-300 bg-base-100">
		<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
			<div class="text-center space-y-3">
				<h2 class="text-xs font-bold uppercase tracking-wider text-primary">Zero-PII Trust</h2>
				<h3 class="text-3xl font-extrabold tracking-tight sm:text-4xl">A completely private, secure database</h3>
				<p class="mx-auto max-w-2xl text-sm leading-relaxed text-base-content/70">
					Your data belongs solely to you. We store no personal identification records, cookies are locked, and logins are isolated.
				</p>
			</div>

			<div class="grid gap-6 sm:grid-cols-2">
				{#each safetyItems as item}
					<div class="flex gap-4 p-5 rounded-xl border border-base-300 bg-base-200/30">
						<div class="text-primary shrink-0" aria-hidden="true">
							<svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 stroke-current" fill="none" viewBox="0 0 24 24">
								<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
							</svg>
						</div>
						<div class="space-y-1">
							<h4 class="font-extrabold text-base">{item.title}</h4>
							<p class="text-sm leading-relaxed text-base-content/75">{item.text}</p>
						</div>
					</div>
				{/each}
			</div>
		</div>
	</section>

	<!-- Onboarding Steps -->
	<section class="py-16 sm:py-24">
		<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
			<div class="text-center space-y-3">
				<h2 class="text-xs font-bold uppercase tracking-wider text-primary">Onboarding</h2>
				<h3 class="text-3xl font-extrabold tracking-tight sm:text-4xl">Start planning in five simple steps</h3>
				<p class="mx-auto max-w-2xl text-sm leading-relaxed text-base-content/70">
					From registration to weapon configuration, the setup pipeline takes less than two minutes.
				</p>
			</div>

			<div class="grid gap-6 sm:grid-cols-3 lg:grid-cols-5">
				{#each steps as step}
					<div class="card border border-base-300 bg-base-100 shadow-sm rounded-xl text-center relative overflow-hidden">
						<div class="absolute -right-2 -top-4 text-7xl font-black text-base-content/5 select-none" aria-hidden="true">
							{step.num}
						</div>
						<div class="card-body p-6 gap-2">
							<div class="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-sm">
								{step.num}
							</div>
							<h4 class="font-bold text-sm mt-2">{step.title}</h4>
							<p class="text-xs leading-normal text-base-content/70">{step.text}</p>
						</div>
					</div>
				{/each}
			</div>
		</div>
	</section>

	<!-- Bottom Call to Action Section -->
	<section class="py-16 sm:py-20 border-t border-base-300 bg-base-100 text-center">
		<div class="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-6">
			<h3 class="text-3xl font-extrabold tracking-tight sm:text-4xl">Ready to take control of your progression?</h3>
			<p class="text-sm leading-relaxed text-base-content/75 max-w-xl mx-auto">
				Create a private, localized account today. Back up your grids and characters, track your routines, and get optimal AI advices.
			</p>
			<div class="flex flex-col sm:flex-row justify-center items-center gap-3 pt-3">
				{#if data.user}
					<a href="/" class="btn btn-primary btn-md min-h-11 px-8 font-bold w-full sm:w-auto shadow-lg shadow-primary/20">
						Open Dashboard
					</a>
					<a href="/profile" class="btn btn-outline btn-secondary btn-md min-h-11 px-8 font-semibold w-full sm:w-auto">
						Manage Account
					</a>
				{:else}
					<a href="/welcome" class="btn btn-primary btn-md min-h-11 px-8 font-bold w-full sm:w-auto shadow-lg shadow-primary/20">
						Create Free Account
					</a>
					<a href="/login" class="btn btn-outline btn-secondary btn-md min-h-11 px-8 font-semibold w-full sm:w-auto">
						Log in to Account
					</a>
				{/if}
			</div>
		</div>
	</section>

	<!-- Footer -->
	<footer class="border-t border-base-300 bg-base-200/50 py-8 text-center text-xs text-base-content/50">
		<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-2">
			<p>© 2026 GBF Roster Manager. Built with privacy and high performance in mind.</p>
			<p class="font-mono text-[10px]">Cloudflare Pages • D1 SQLite • Drizzle ORM • SvelteKit</p>
		</div>
	</footer>
</main>
