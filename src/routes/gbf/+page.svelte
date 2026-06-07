<script lang="ts">
	import { gbfPages, type GBFHubCategory } from '$lib/pseo/gbf-pages';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const hubSections: {
		category: GBFHubCategory;
		title: string;
		description: string;
		gridClass: string;
		linkLabel: string;
	}[] = [
		{
			category: 'core',
			title: '1. Core Planning Guides',
			description: 'Learn the structural foundations of roster, grid, and team management.',
			gridClass: 'md:grid-cols-3',
			linkLabel: 'Read Manual'
		},
		{
			category: 'workflow',
			title: '2. Workflows & Checklists',
			description: 'Optimize your daily gaming schedules and prepare for competitive team events.',
			gridClass: 'md:grid-cols-2',
			linkLabel: 'Read Manual'
		},
		{
			category: 'template',
			title: '3. Manual Planning Templates',
			description: 'Copyable document formats to plan grids and party setups in text archives.',
			gridClass: 'md:grid-cols-2',
			linkLabel: 'Read Template'
		}
	];

	const pages = Object.values(gbfPages);
</script>

<svelte:head>
	<title>GBF Planning Library | Mikhagbf</title>
	<meta
		name="description"
		content="Explore Granblue Fantasy planning guides for roster tracking, grid building, team setup, and structured exports."
	/>
	<link rel="canonical" href={data.canonicalUrl} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Mikhagbf" />
	<meta property="og:title" content="GBF Planning Library | Mikhagbf" />
	<meta
		property="og:description"
		content="Explore Granblue Fantasy planning guides for roster tracking, grid building, team setup, and structured exports."
	/>
	<meta property="og:url" content={data.canonicalUrl} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="GBF Planning Library | Mikhagbf" />
	<meta
		name="twitter:description"
		content="Explore Granblue Fantasy planning guides for roster tracking, grid building, team setup, and structured exports."
	/>
	<meta name="robots" content="index, follow" />
</svelte:head>

<div class="mx-auto max-w-5xl px-4 pb-12 pt-14 space-y-12 sm:px-6 sm:pt-16 lg:px-8 lg:pt-20">
	<!-- Hero Section -->
	<section class="mx-auto max-w-3xl space-y-4 text-center">
		<div class="inline-flex items-center gap-2">
			<span class="badge badge-primary badge-outline font-mono text-[0.65rem] uppercase tracking-wider">Planning Resources</span>
			<span class="text-xs uppercase tracking-widest text-base-content/75">• Library Hub</span>
		</div>
		<h1 class="text-4xl font-extrabold tracking-tight sm:text-5xl">
			Granblue Fantasy Planning Library
		</h1>
		<p class="text-lg leading-relaxed text-base-content/76">
			A curated collection of operational manuals detailing roster, grid, team, setup, sync, export, and backup planning. Mikhagbf Roster Manager is a privacy-first workspace for organizing your own account data without exposing account details.
		</p>
	</section>

	<!-- Privacy Promise Alert Banner -->
	<section class="alert alert-info border border-info/20 bg-info/10 shadow-sm rounded-box flex flex-col items-start gap-4 p-5 md:flex-row">
		<div class="flex-grow space-y-1">
			<p class="text-base font-bold text-info-content">Privacy-First Policy</p>
			<p class="text-sm leading-relaxed text-info-content/82">
				Unlike traditional tools, Mikhagbf Roster Manager does not collect your email, username, or game account credentials. All roster data is stored in completely isolated database partitions and accessed via a private Token + PIN flow.
			</p>
		</div>
	</section>

	{#each hubSections as section (section.category)}
		<section class="space-y-6">
			<div class="border-b border-base-300 pb-2">
				<h2 class="text-2xl font-extrabold tracking-tight">{section.title}</h2>
				<p class="text-sm text-base-content/72">{section.description}</p>
			</div>
			<div class={`grid gap-6 ${section.gridClass}`}>
				{#each pages.filter((page) => page.hubCategory === section.category) as card (card.slug)}
					<a
						href="/gbf/{card.slug}"
						class="card bg-base-200 border border-base-300 hover:border-primary transition-all duration-200 hover:shadow-md cursor-pointer text-left"
					>
						<div class="card-body p-6 gap-3 flex flex-col justify-between h-full">
							<div class="space-y-2">
								<div class="flex items-center justify-between">
									<span class="badge badge-sm badge-outline border-base-300 font-medium text-base-content/75">{card.hubBadge}</span>
								</div>
								<h3 class="card-title text-base font-bold text-base-content">
									{card.hubTitle}
								</h3>
								<p class="text-sm leading-relaxed text-base-content/76">
									{card.hubDescription}
								</p>
							</div>
							<span class="text-xs text-primary font-semibold hover:underline mt-4 block">{section.linkLabel} →</span>
						</div>
					</a>
				{/each}
			</div>
		</section>
	{/each}

	<!-- Call to Action Section -->
	<section class="card border border-base-300 bg-base-200 p-8 text-center rounded-lg space-y-6 max-w-3xl mx-auto shadow-sm">
		<div class="space-y-3">
			<h2 class="text-2xl font-bold">Ready to Start Planning Your Account?</h2>
			<p class="mx-auto max-w-xl text-sm leading-relaxed text-base-content/76">
				Spin up a private roster manager partition in seconds, import public GBF Wiki registry data, and export structured JSON for external AI analysis when you need a tactical review.
			</p>
		</div>
		<div class="flex flex-wrap gap-4 justify-center items-center">
			{#if data.user}
				<a href="/" class="btn btn-primary px-8">Open Your Dashboard</a>
				<a href="/sync-tool" class="btn btn-outline px-8">Sync Registry Data</a>
				<a href="/export" class="btn btn-outline px-8">Export for Analysis</a>
			{:else}
				<a href="/welcome" class="btn btn-primary px-8">Create Private Account</a>
				<a href="/login" class="btn btn-outline px-8">Log in to Account</a>
			{/if}
		</div>
	</section>
</div>
