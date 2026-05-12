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
		<p class="text-sm font-semibold uppercase tracking-wide text-blue-700">Dashboard</p>
		<h1 class="text-3xl font-bold text-slate-950">GBF roster manager</h1>
		<p class="max-w-3xl text-slate-600">
			Use this app as your Granblue Fantasy roster manager and AI export source of truth. Keep owned characters, weapon copies, summons, grids, teams, and readiness notes current, then export scoped JSON for external roster analysis.
		</p>
	</section>

	<section class="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
		<div class="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
			<h2 class="text-lg font-bold text-slate-900">Setup Checklist</h2>
			<ol class="mt-4 space-y-3">
				{#each setupSteps as step, index}
					<li class="flex gap-3 text-sm text-slate-700">
						<span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">{index + 1}</span>
						<span class="pt-0.5">{step}</span>
					</li>
				{/each}
			</ol>
		</div>

		<div>
			<h2 class="text-lg font-bold text-slate-900">Quick Actions</h2>
			<div class="mt-4 grid gap-3 sm:grid-cols-2">
				{#each quickActions as action}
					<a
						href={action.href}
						class="block rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-blue-300 hover:bg-blue-50/40"
					>
						<span class="text-sm font-bold text-slate-900">{action.label}</span>
						<span class="mt-1 block text-sm leading-5 text-slate-600">{action.description}</span>
					</a>
				{/each}
			</div>
		</div>
	</section>
</div>
