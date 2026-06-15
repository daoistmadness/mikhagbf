<!-- Hallmark · genre: editorial · macrostructure: Map / Diagram · theme: custom midnight-navy archive · enrichment: Tier-A CSS diagram underlay · nav: N6 · footer: Ft4 -->
<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const features = [
		{
			code: 'CHR',
			title: 'Roster & Progression Tracking',
			description:
				'Track characters, weapons, summons, and progression (Eternals, Evokers, Sandbox zones, and Proud clears) in one unified dashboard.'
		},
		{
			code: 'GRD',
			title: 'Grid & Team Planning',
			description:
				'Build precise layouts for all elements. Optimize weapon keys, mainhands, summons, frontline/backline characters, and plan GW/Unite and Fight readiness.'
		},
		{
			code: 'RPT',
			title: 'Tasks & Sandbox Checks',
			description:
				'Never miss daily host checks, weekly skips, or monthly chores. Setup custom tasks to track Sandbox farming or proud quest clears.'
		},
		{
			code: 'API',
			title: 'Export for AI Analysis',
			description:
				'Export structured roster JSON safely for external AI analysis, planning workflows, and long-term account review.'
		},
		{
			code: 'PUB',
			title: 'Optional Public Share',
			description:
				'Publish securely randomized share URLs of your GBF roster snapshot without exposing usernames, emails, or personal details.'
		}
	];

	const safetyItems = [
		{
			title: 'No Email Required',
			text: 'Your registration stores zero personal identifiers. No password resets, no tracking, and 100% absolute data privacy.'
		},
		{
			title: 'Token + PIN Login',
			text: 'Use a private 20-digit token and PIN to access your roster workspace without email, usernames, or shared account state.'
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
		{
			num: '2',
			title: 'Save Token',
			text: 'Securely save your generated 20-digit numeric recovery key.'
		},
		{
			num: '3',
			title: 'Sync Registry',
			text: 'Import weapons, characters, and summons via browser wiki sync.'
		},
		{
			num: '4',
			title: 'Track Roster',
			text: 'Record stars, transcendence depths, keys, and teams.'
		},
		{
			num: '5',
			title: 'Export or Share',
			text: 'Export structured roster JSON or distribute read-only links.'
		}
	];
</script>

<svelte:head>
	<title>Mikhagbf | GBF Roster & Grid Manager</title>
	<meta
		name="description"
		content="Plan Granblue Fantasy grids, teams, weapons, summons, tasks, and structured roster exports in one private workspace with Token + PIN login."
	/>
	<link rel="canonical" href={data.canonicalUrl} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Mikhagbf" />
	<meta property="og:title" content="Mikhagbf | GBF Roster & Grid Manager" />
	<meta
		property="og:description"
		content="Track your Granblue Fantasy roster, build weapon grids, manage teams, and export your account state for external AI analysis."
	/>
	<meta property="og:url" content={data.canonicalUrl} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Mikhagbf | GBF Roster & Grid Manager" />
	<meta
		name="twitter:description"
		content="Track your Granblue Fantasy roster, build weapon grids, manage teams, and export your account state for external AI analysis."
	/>
	<meta name="robots" content="index, follow" />
</svelte:head>

<main class="overflow-x-clip bg-neutral text-neutral-content selection:bg-primary selection:text-primary-content">
	<header class="border-b border-neutral-content/10">
		<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
			<div class="py-3 text-[0.65rem] uppercase tracking-[0.32em] text-neutral-content/65 sm:flex sm:items-center sm:justify-between">
				<p>Privacy-First GBF Tracking</p>
				<p>Private workspace • Token + PIN login • Structured exports</p>
			</div>
			<div class="flex items-center justify-between gap-4 border-t border-neutral-content/10 py-5">
				<div class="min-w-0">
					<p class="font-mono text-xs uppercase tracking-[0.28em] text-warning">🌌 GBF Roster Manager</p>
					<p class="mt-1 text-sm text-neutral-content/65">Private roster planning for Granblue Fantasy tacticians</p>
				</div>
				<div class="flex items-center gap-3">
					{#if data.user}
						<a href="/profile" class="btn btn-ghost btn-sm">Account</a>
					{:else}
						<a href="/login" class="btn btn-ghost btn-sm">Log in</a>
					{/if}
				</div>
			</div>
		</div>
	</header>

	<section class="border-b border-neutral-content/10">
		<div class="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(20rem,0.9fr)] lg:px-8 lg:py-20">
			<div class="space-y-7">
				<div class="flex flex-wrap items-center gap-3">
					<span class="badge badge-outline border-warning/40 px-3 py-3 font-mono text-[0.65rem] uppercase tracking-[0.28em] text-warning">
						Now Live
					</span>
					<span class="text-xs uppercase tracking-[0.32em] text-neutral-content/65">Field Manual / Account Archive / Tactical Export</span>
				</div>
				<div class="space-y-5">
					<h1 class="max-w-4xl font-serif text-5xl leading-none tracking-tight text-neutral-content sm:text-6xl lg:text-7xl">
						The private roster planner for <span class="text-primary">Granblue Fantasy</span> tacticians
					</h1>
					<p class="max-w-3xl text-lg leading-8 text-neutral-content/72">
						Track characters, weapons, summons, grids, teams, and progression (Sandbox, Evokers, Eternals, Proud clears, and tasks) in a private, secure workspace.
					</p>
				</div>
				<div class="flex flex-wrap items-center gap-4">
					{#if data.user}
						<a href="/" class="btn btn-primary min-h-12 px-7 text-sm font-bold uppercase tracking-[0.18em]">
							Open Dashboard
						</a>
					{:else}
						<a href="/welcome" class="btn btn-warning min-h-12 px-7 text-sm font-bold uppercase tracking-[0.18em] text-warning-content">
							Create Free Account
						</a>
					{/if}
					<p class="text-sm text-neutral-content/70">
						Register, sync your roster, and start planning in a private account workspace.
					</p>
				</div>
			</div>

			<div class="relative min-w-0 overflow-hidden rounded-box border border-neutral-content/10 bg-base-100/5 p-5 sm:p-6">
				<div class="pointer-events-none absolute inset-0">
					<div class="absolute left-[18%] top-[18%] h-px w-[64%] bg-neutral-content/12"></div>
					<div class="absolute left-[18%] top-[18%] h-[56%] w-px bg-neutral-content/12"></div>
					<div class="absolute right-[18%] top-[18%] h-[56%] w-px bg-neutral-content/12"></div>
					<div class="absolute left-[18%] bottom-[24%] h-px w-[64%] bg-neutral-content/12"></div>
					<div class="absolute left-1/2 top-[18%] h-[56%] w-px -translate-x-1/2 bg-warning/30"></div>
					<div class="absolute left-[18%] top-[46%] h-px w-[64%] bg-warning/20"></div>
					<div class="absolute left-[18%] top-[74%] h-2 w-2 rounded-full bg-warning/70"></div>
					<div class="absolute right-[18%] top-[74%] h-2 w-2 rounded-full bg-warning/70"></div>
					<div class="absolute left-[18%] top-[18%] h-2 w-2 rounded-full bg-warning/70"></div>
					<div class="absolute right-[18%] top-[18%] h-2 w-2 rounded-full bg-warning/70"></div>
				</div>
				<div class="relative grid gap-4 sm:grid-cols-2">
					<div class="rounded-box border border-neutral-content/10 bg-neutral/70 p-4">
						<p class="font-mono text-[0.65rem] uppercase tracking-[0.28em] text-warning">Registry</p>
						<p class="mt-2 font-serif text-2xl text-neutral-content">Weapons / Summons / Characters</p>
						<p class="mt-2 text-sm leading-6 text-neutral-content/65">
							Track the state of your roster with structured records for the units and equipment that shape each grid.
						</p>
					</div>
					<div class="rounded-box border border-neutral-content/10 bg-neutral/70 p-4">
						<p class="font-mono text-[0.65rem] uppercase tracking-[0.28em] text-warning">Account</p>
						<p class="mt-2 font-serif text-2xl text-neutral-content">Token + PIN Login</p>
						<p class="mt-2 text-sm leading-6 text-neutral-content/65">
							Keep the workspace private with Token + PIN access and a roster archive built around long-term account planning.
						</p>
					</div>
					<div class="rounded-box border border-neutral-content/10 bg-neutral/70 p-4 sm:col-span-2">
						<p class="font-mono text-[0.65rem] uppercase tracking-[0.28em] text-warning">Operational Promise</p>
						<p class="mt-2 font-serif text-2xl text-neutral-content">The workspace stays focused on the current state of your account, ready for planning and export.</p>
					</div>
				</div>
			</div>
		</div>
	</section>

	<section class="border-b border-neutral-content/10">
		<div class="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-18">
			<div class="grid gap-10 lg:grid-cols-[minmax(16rem,0.32fr)_minmax(0,1fr)]">
				<div class="space-y-4">
					<p class="font-mono text-xs uppercase tracking-[0.32em] text-warning">Features</p>
					<h2 class="font-serif text-4xl leading-tight text-neutral-content sm:text-5xl">Everything needed to track and plan your account</h2>
					<p class="max-w-sm text-sm leading-7 text-neutral-content/65">
						Track the record, map the equipment, and keep each export aligned to the exact state of the account.
					</p>
				</div>

				<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
					{#each features as feature, index (feature.title)}
						<article class={`rounded-box border border-neutral-content/10 bg-base-100/5 p-5 ${index === 0 ? 'xl:col-span-1' : ''} ${index === 1 ? 'md:col-span-2 xl:col-span-2' : ''} ${index === 2 ? 'xl:col-span-1' : ''} ${index === 3 ? 'md:col-span-2 xl:col-span-2' : ''} ${index === 4 ? 'md:col-span-2 xl:col-span-2' : ''}`}>
							<div class="flex items-start justify-between gap-4">
								<div>
									<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">{feature.code}</p>
									<h3 class="mt-3 font-serif text-2xl text-neutral-content">{feature.title}</h3>
								</div>
								<span class="text-xs uppercase tracking-[0.28em] text-neutral-content/70">Node {index + 1}</span>
							</div>
							<p class="mt-4 max-w-2xl text-sm leading-7 text-neutral-content/68">{feature.description}</p>
						</article>
					{/each}
				</div>
			</div>
		</div>
	</section>

	<section class="border-b border-neutral-content/10 bg-base-100/5">
		<div class="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-18">
			<div class="grid gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(18rem,0.75fr)]">
				<div class="rounded-box border border-neutral-content/10 bg-neutral p-5 sm:p-6">
					<div class="flex items-center justify-between gap-4 border-b border-neutral-content/10 pb-4">
						<div>
							<p class="font-mono text-xs uppercase tracking-[0.32em] text-warning">Structured Roster Export</p>
							<h2 class="mt-2 font-serif text-3xl text-neutral-content sm:text-4xl">Export portable JSON for external AI analysis</h2>
						</div>
						<span class="badge badge-outline border-warning/30 text-warning">/api/export/roster</span>
					</div>
					<div class="grid gap-6 pt-5 lg:grid-cols-[minmax(0,0.7fr)_minmax(16rem,0.3fr)]">
						<div class="space-y-4">
							<p class="text-sm leading-7 text-neutral-content/72">
								Export structured roster and account data as portable JSON for external AI analysis, planning workflows, and long-term optimization.
							</p>
							<div class="rounded-box border border-neutral-content/10 bg-base-100/5 p-4">
								<p class="font-mono text-xs text-warning">GET /api/export/roster</p>
								<div class="mt-3 flex flex-wrap gap-2 text-sm text-neutral-content/70">
									<span class="badge badge-outline border-neutral-content/15 px-3 py-3 text-neutral-content">scope=full</span>
									<span class="badge badge-outline border-neutral-content/15 px-3 py-3 text-neutral-content">scope=owned-characters</span>
									<span class="badge badge-outline border-neutral-content/15 px-3 py-3 text-neutral-content">scope=characters&element=Fire</span>
									<span class="badge badge-outline border-neutral-content/15 px-3 py-3 text-neutral-content">scope=team&element=Fire</span>
									<span class="badge badge-outline border-neutral-content/15 px-3 py-3 text-neutral-content">scope=element&element=Fire</span>
									<span class="badge badge-outline border-neutral-content/15 px-3 py-3 text-neutral-content">include_unowned=true</span>
								</div>
							</div>
						</div>
						<div class="space-y-3 rounded-box border border-neutral-content/10 bg-base-100/5 p-4">
							<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Enables</p>
							<p class="text-sm leading-7 text-neutral-content/68">
								Carry your current roster, grid, team, and summon state into external analysis tools without turning the app into an in-page chatbot.
							</p>
							<p class="text-sm leading-7 text-neutral-content/68">
								Publish an optional share link for read-only roster review without exposing usernames, emails, or personal details.
							</p>
						</div>
					</div>
				</div>

				<div class="rounded-box border border-neutral-content/10 bg-base-100/5 p-5 sm:p-6">
					<p class="font-mono text-xs uppercase tracking-[0.32em] text-warning">Zero-PII Trust</p>
					<h3 class="mt-2 font-serif text-3xl text-neutral-content">Private by design</h3>
					<p class="mt-3 text-sm leading-7 text-neutral-content/68">
						Your account data stays in a private workspace with no personal identifiers, isolated login state, and user-controlled exports.
					</p>
					<div class="mt-6 space-y-4">
						{#each safetyItems as item}
							<div class="border-l border-warning/40 pl-4">
								<p class="font-semibold text-neutral-content">{item.title}</p>
								<p class="mt-1 text-sm leading-6 text-neutral-content/65">{item.text}</p>
							</div>
						{/each}
					</div>
				</div>
			</div>
		</div>
	</section>

	<section class="border-b border-neutral-content/10">
		<div class="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-18">
			<div class="grid gap-10 lg:grid-cols-[minmax(16rem,0.32fr)_minmax(0,1fr)]">
				<div class="space-y-4">
					<p class="font-mono text-xs uppercase tracking-[0.32em] text-warning">Onboarding</p>
					<h2 class="font-serif text-4xl leading-tight text-neutral-content sm:text-5xl">Start planning in five simple steps</h2>
					<p class="max-w-sm text-sm leading-7 text-neutral-content/65">
						From registration to roster sync, the setup flow gets the workspace ready for planning quickly.
					</p>
				</div>

				<ol class="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
					{#each steps as step}
						<li class="rounded-box border border-neutral-content/10 bg-base-100/5 p-5">
							<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Step {step.num}</p>
							<h3 class="mt-3 font-serif text-2xl text-neutral-content">{step.title}</h3>
							<p class="mt-3 text-sm leading-7 text-neutral-content/68">{step.text}</p>
						</li>
					{/each}
				</ol>
			</div>
		</div>
	</section>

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
					<p class="font-mono text-[0.68rem] uppercase tracking-[0.24em] text-neutral-content/70">
						Private roster planning. Structured exports. Built for long-term GBF optimization.
					</p>
				</div>
			</div>
		</div>
	</footer>
</main>
