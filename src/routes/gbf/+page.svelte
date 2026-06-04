<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const libraryCards = [
		{
			slug: 'roster-planner',
			title: 'Private Roster Planner',
			description: 'Track owned characters, uncap levels, and versions. Learn the benefits of structured database isolation over traditional spreadsheet management.',
			badge: 'Progression'
		},
		{
			slug: 'weapon-grid-planner',
			title: 'Weapon Grid Planner & Highlander Logic',
			description: 'Plan weapon grids across mainhand, basic, and extra slots. Understand automated Highlander checks and key optimizations.',
			badge: 'Weapons'
		},
		{
			slug: 'team-planner',
			title: 'Team Planner & Front/Backline Roles',
			description: 'Link element-specific grids, main character classes, sub-skills, and customize roles for tactical frontline/backline coordination.',
			badge: 'Squad Setup'
		},
		{
			slug: 'ai-roster-analysis-export',
			title: 'Structured Export for External AI Analysis',
			description: 'Build schema-conforming JSON exports for external AI models. Explicitly designed as a database exporter, not an in-app chatbot.',
			badge: 'AI Integration'
		}
	];
</script>

<svelte:head>
	<title>GBF Planning Library & Roster Resource Hub | GBF Roster Manager</title>
	<meta
		name="description"
		content="Explore our Granblue Fantasy planning resource library. Learn about private roster planning, weapon grid duplicate checks, team configurations, and structured AI roster analysis exports."
	/>
	<link rel="canonical" href={data.canonicalUrl} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Mikhagbf Roster Manager" />
	<meta property="og:title" content="GBF Planning Library & Roster Resource Hub | GBF Roster Manager" />
	<meta property="og:description" content="Explore our Granblue Fantasy planning resource library. Learn about private roster planning, weapon grid duplicate checks, team configurations, and structured AI roster analysis exports." />
	<meta property="og:url" content={data.canonicalUrl} />
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content="GBF Planning Library & Roster Resource Hub | GBF Roster Manager" />
	<meta name="twitter:description" content="Explore our Granblue Fantasy planning resource library. Learn about private roster planning, weapon grid duplicate checks, team configurations, and structured AI roster analysis exports." />
</svelte:head>

<div class="mx-auto max-w-5xl py-12 px-4 sm:px-6 lg:px-8 space-y-12">
	<!-- Hero Section -->
	<section class="text-center space-y-4 max-w-3xl mx-auto">
		<div class="inline-flex items-center gap-2">
			<span class="badge badge-primary badge-outline font-mono text-[0.65rem] uppercase tracking-wider">Planning Resources</span>
			<span class="text-xs text-base-content/50 uppercase tracking-widest">• Hub Page</span>
		</div>
		<h1 class="text-4xl font-extrabold tracking-tight sm:text-5xl">
			Granblue Fantasy Planning Library
		</h1>
		<p class="text-lg text-base-content/70 leading-relaxed">
			A curated collection of operational resources detailing roster, grid, and team planning best practices. Mikhagbf Roster Manager is a privacy-first workspace designed to automate your setups without exposing account details.
		</p>
	</section>

	<!-- Privacy Promise Alert Banner -->
	<section class="alert alert-info border border-base-300 bg-base-200/50 shadow-sm rounded-lg flex flex-col md:flex-row items-start gap-4 p-5">
		<div class="flex-grow space-y-1">
			<h3 class="font-bold text-base">Privacy-First Policy</h3>
			<p class="text-sm text-base-content/70 leading-relaxed">
				Unlike traditional tools, Mikhagbf Roster Manager does not collect your email, username, or game account credentials. All roster data is stored in completely isolated database partitions and accessed via a private Token + PIN flow.
			</p>
		</div>
	</section>

	<!-- Guides Grid -->
	<section class="space-y-6">
		<div class="border-b border-base-300 pb-3">
			<h2 class="text-xl font-bold">Available Planning Manuals</h2>
			<p class="text-sm text-base-content/65">Choose a resource below to learn more about structuring your account data.</p>
		</div>
		<div class="grid gap-6 md:grid-cols-2">
			{#each libraryCards as card (card.slug)}
				<a
					href="/gbf/{card.slug}"
					class="card bg-base-200 border border-base-300 hover:border-primary transition-all duration-200 hover:shadow-md cursor-pointer text-left"
				>
					<div class="card-body p-6 gap-3">
						<div class="flex items-center justify-between">
							<span class="badge badge-sm badge-outline border-base-300 font-medium text-base-content/70">{card.badge}</span>
							<span class="text-xs text-primary font-semibold hover:underline">Read Manual →</span>
						</div>
						<h3 class="card-title text-lg font-bold text-base-content group-hover:text-primary transition-colors">
							{card.title}
						</h3>
						<p class="text-sm text-base-content/70 leading-relaxed">
							{card.description}
						</p>
					</div>
				</a>
			{/each}
		</div>
	</section>

	<!-- Call to Action Section -->
	<section class="card border border-base-300 bg-base-200 p-8 text-center rounded-lg space-y-6 max-w-3xl mx-auto shadow-sm">
		<div class="space-y-3">
			<h2 class="text-2xl font-bold">Ready to Start Planning Your Account?</h2>
			<p class="text-sm text-base-content/70 max-w-xl mx-auto leading-relaxed">
				Spin up a private roster manager partition in seconds. Keep your characters, weapon copies, and active grid keys validated automatically.
			</p>
		</div>
		<div class="flex flex-wrap gap-4 justify-center items-center">
			{#if data.user}
				<a href="/" class="btn btn-primary px-8">Open Your Dashboard</a>
			{:else}
				<a href="/welcome" class="btn btn-primary px-8">Create Private Account</a>
				<a href="/login" class="btn btn-outline px-8">Log in to Account</a>
			{/if}
		</div>
	</section>
</div>
