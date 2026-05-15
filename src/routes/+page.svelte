<script lang="ts">
	const setupSteps = [
		'Sync GBF Wiki catalog',
		'Mark owned characters',
		'Record weapon/summon copies',
		'Build grids',
		'Build teams',
		'Check readiness',
		'Export scoped JSON for AI'
	];

	const quickActions = [
		{
			href: '/sync-tool',
			label: 'Sync Wiki Data',
			description: 'Refresh the local catalog from GBF Wiki sources.'
		},
		{
			href: '/roster/characters',
			label: 'Mark Owned Characters',
			description: 'Flag owned units so exports stay grounded in your account.'
		},
		{
			href: '/roster/weapons',
			label: 'Record Weapons',
			description: 'Track copies, uncaps, and weapon inventory details.'
		},
		{
			href: '/grids',
			label: 'Build Grids',
			description: 'Assemble weapon and summon setups by element.'
		},
		{
			href: '/teams',
			label: 'Build Teams',
			description: 'Save frontline, backline, MC class, and notes.'
		},
		{
			href: '/readiness',
			label: 'Check Readiness',
			description: 'Review account setup gaps before planning.'
		},
		{
			href: '/export',
			label: 'AI Export',
			description: 'Generate scoped JSON for tactical AI analysis.'
		}
	];
</script>

<svelte:head>
	<title>Dashboard | GBF Roster Manager</title>
</svelte:head>

<div class="max-w-6xl space-y-8">
	<section class="space-y-3">
		<p class="text-sm font-semibold uppercase tracking-wide text-primary">Dashboard</p>
		<h1 class="text-3xl font-bold text-base-content">GBF roster manager</h1>
		<p class="max-w-3xl text-base-content/70">
			Use this app as your Granblue Fantasy roster manager and AI export source of truth. Keep owned characters, weapon copies, summons, grids, teams, and readiness notes current, then export scoped JSON for external roster analysis.
		</p>
	</section>

	<section class="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
		<div class="card bg-base-100 border border-base-200 shadow-sm">
			<div class="card-body p-5">
				<h2 class="card-title text-lg">Setup Checklist</h2>
				<ol class="mt-4 space-y-3">
					{#each setupSteps as step, index}
						<li class="flex gap-3 text-sm text-base-content/80">
							<span class="badge badge-neutral font-bold mt-0.5">{index + 1}</span>
							<span>{step}</span>
						</li>
					{/each}
				</ol>
			</div>
		</div>

		<div>
			<h2 class="text-lg font-bold text-base-content mb-4">Quick Actions</h2>
			<div class="grid gap-3 sm:grid-cols-2">
				{#each quickActions as action}
					<a
						href={action.href}
						class="card bg-base-100 border border-base-200 shadow-sm transition-colors hover:border-primary hover:bg-base-200/50"
					>
						<div class="card-body p-4 gap-1">
							<span class="card-title text-sm">{action.label}</span>
							<span class="text-sm leading-5 text-base-content/70">{action.description}</span>
						</div>
					</a>
				{/each}
			</div>
		</div>
	</section>
</div>
