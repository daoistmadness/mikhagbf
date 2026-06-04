<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const planningGuides = [
		{
			slug: 'roster-planner',
			title: 'Private Roster Planner & Tracker',
			description: 'Track owned characters, uncap levels, and versions. Learn the benefits of structured database isolation over traditional spreadsheet management.',
			badge: 'Roster Setup'
		},
		{
			slug: 'weapon-grid-planner',
			title: 'Weapon Grid Planner & Highlander Logic',
			description: 'Plan weapon grids across mainhand, basic, and extra slots. Understand automated Highlander checks and key optimizations.',
			badge: 'Grid Setup'
		},
		{
			slug: 'team-planner',
			title: 'Team Planner & Front/Backline Roles',
			description: 'Link element-specific grids, main character classes, sub-skills, and customize roles for tactical frontline/backline coordination.',
			badge: 'Squad Setup'
		}
	];

	const workflowsAndChecklists = [
		{
			slug: 'daily-weekly-checklist',
			title: 'Daily & Weekly Checklist Manual',
			description: 'Organize and track your daily host routines, weekly skips, and monthly shop resets without memory lag or scattered notes.',
			badge: 'Routine'
		},
		{
			slug: 'unite-and-fight-planner',
			title: 'Unite & Fight Prep Planner',
			description: 'Prepare weapon grids, character setups, and team compositions in advance of Guild War. Focus on preparation checklists.',
			badge: 'Events'
		},
		{
			slug: 'account-progression-tracker',
			title: 'Account Progression Tracker',
			description: 'Track long-term progression milestones, uncap goals, Evoker domains, Eternal recruitments, and custom progression notes.',
			badge: 'Progression'
		},
		{
			slug: 'ai-roster-analysis-export',
			title: 'Structured Export for External AI Analysis',
			description: 'Build schema-conforming JSON exports for external AI models. Explicitly designed as a database exporter, not an in-app chatbot.',
			badge: 'AI Integration'
		}
	];

	const planningTemplates = [
		{
			slug: 'grid-notes-template',
			title: 'Grid Notes Template',
			description: 'Copy and utilize a practical manual layout blueprint for documenting weapon lists, extra slots, sub-summons, and grid notes.',
			badge: 'Grid Form'
		},
		{
			slug: 'team-notes-template',
			title: 'Team Notes Template',
			description: 'Copy and utilize a manual layout blueprint to document MC classes, front/backline positions, turn routines, and strategies.',
			badge: 'Team Form'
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

<div class="mx-auto max-w-5xl px-4 pb-12 pt-14 space-y-12 sm:px-6 sm:pt-16 lg:px-8 lg:pt-20">
	<!-- Hero Section -->
	<section class="mx-auto max-w-3xl space-y-4 text-center">
		<div class="inline-flex items-center gap-2">
			<span class="badge badge-primary badge-outline font-mono text-[0.65rem] uppercase tracking-wider">Planning Resources</span>
			<span class="text-xs uppercase tracking-widest text-base-content/65">• Library Hub</span>
		</div>
		<h1 class="text-4xl font-extrabold tracking-tight sm:text-5xl">
			Granblue Fantasy Planning Library
		</h1>
		<p class="text-lg leading-relaxed text-base-content/76">
			A curated collection of operational manuals detailing roster, grid, and team planning best practices. Mikhagbf Roster Manager is a privacy-first workspace designed to automate your setups without exposing account details.
		</p>
	</section>

	<!-- Privacy Promise Alert Banner -->
	<section class="alert alert-info border border-info/20 bg-info/10 shadow-sm rounded-box flex flex-col items-start gap-4 p-5 md:flex-row">
		<div class="flex-grow space-y-1">
			<h3 class="text-base font-bold text-info-content">Privacy-First Policy</h3>
			<p class="text-sm leading-relaxed text-info-content/82">
				Unlike traditional tools, Mikhagbf Roster Manager does not collect your email, username, or game account credentials. All roster data is stored in completely isolated database partitions and accessed via a private Token + PIN flow.
			</p>
		</div>
	</section>

	<!-- 1. Planning Guides Section -->
	<section class="space-y-6">
		<div class="border-b border-base-300 pb-2">
			<h2 class="text-2xl font-extrabold tracking-tight">1. Core Planning Guides</h2>
			<p class="text-sm text-base-content/72">Learn the structural foundations of roster, grid, and team management.</p>
		</div>
		<div class="grid gap-6 md:grid-cols-3">
			{#each planningGuides as card (card.slug)}
				<a
					href="/gbf/{card.slug}"
					class="card bg-base-200 border border-base-300 hover:border-primary transition-all duration-200 hover:shadow-md cursor-pointer text-left"
				>
					<div class="card-body p-6 gap-3 flex flex-col justify-between h-full">
						<div class="space-y-2">
							<div class="flex items-center justify-between">
								<span class="badge badge-sm badge-outline border-base-300 font-medium text-base-content/75">{card.badge}</span>
							</div>
							<h3 class="card-title text-base font-bold text-base-content">
								{card.title}
							</h3>
							<p class="text-sm leading-relaxed text-base-content/76">
								{card.description}
							</p>
						</div>
						<span class="text-xs text-primary font-semibold hover:underline mt-4 block">Read Manual →</span>
					</div>
				</a>
			{/each}
		</div>
	</section>

	<!-- 2. Workflows & Checklists Section -->
	<section class="space-y-6">
		<div class="border-b border-base-300 pb-2">
			<h2 class="text-2xl font-extrabold tracking-tight">2. Workflows & Checklists</h2>
			<p class="text-sm text-base-content/72">Optimize your daily gaming schedules and prepare for competitive team events.</p>
		</div>
		<div class="grid gap-6 md:grid-cols-2">
			{#each workflowsAndChecklists as card (card.slug)}
				<a
					href="/gbf/{card.slug}"
					class="card bg-base-200 border border-base-300 hover:border-primary transition-all duration-200 hover:shadow-md cursor-pointer text-left"
				>
					<div class="card-body p-6 gap-3 flex flex-col justify-between h-full">
						<div class="space-y-2">
							<div class="flex items-center justify-between">
								<span class="badge badge-sm badge-outline border-base-300 font-medium text-base-content/75">{card.badge}</span>
							</div>
							<h3 class="card-title text-base font-bold text-base-content">
								{card.title}
							</h3>
							<p class="text-sm leading-relaxed text-base-content/76">
								{card.description}
							</p>
						</div>
						<span class="text-xs text-primary font-semibold hover:underline mt-4 block">Read Manual →</span>
					</div>
				</a>
			{/each}
		</div>
	</section>

	<!-- 3. Manual Planning Templates Section -->
	<section class="space-y-6">
		<div class="border-b border-base-300 pb-2">
			<h2 class="text-2xl font-extrabold tracking-tight">3. Manual Planning Templates</h2>
			<p class="text-sm text-base-content/72">Copyable document formats to plan grids and party setups in text archives.</p>
		</div>
		<div class="grid gap-6 md:grid-cols-2">
			{#each planningTemplates as card (card.slug)}
				<a
					href="/gbf/{card.slug}"
					class="card bg-base-200 border border-base-300 hover:border-primary transition-all duration-200 hover:shadow-md cursor-pointer text-left"
				>
					<div class="card-body p-6 gap-3 flex flex-col justify-between h-full">
						<div class="space-y-2">
							<div class="flex items-center justify-between">
								<span class="badge badge-sm badge-outline border-base-300 font-medium text-base-content/75">{card.badge}</span>
							</div>
							<h3 class="card-title text-base font-bold text-base-content">
								{card.title}
							</h3>
							<p class="text-sm leading-relaxed text-base-content/76">
								{card.description}
							</p>
						</div>
						<span class="text-xs text-primary font-semibold hover:underline mt-4 block">Read Template →</span>
					</div>
				</a>
			{/each}
		</div>
	</section>

	<!-- Call to Action Section -->
	<section class="card border border-base-300 bg-base-200 p-8 text-center rounded-lg space-y-6 max-w-3xl mx-auto shadow-sm">
		<div class="space-y-3">
			<h2 class="text-2xl font-bold">Ready to Start Planning Your Account?</h2>
			<p class="mx-auto max-w-xl text-sm leading-relaxed text-base-content/76">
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
