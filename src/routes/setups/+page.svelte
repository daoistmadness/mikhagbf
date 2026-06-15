<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const guides = $derived(data.guides);
</script>

<svelte:head>
	<title>GBF Setup Guides | Mikhagbf</title>
	<meta
		name="description"
		content="Read curated admin-authored Granblue Fantasy setup guides with team notes, grid notes, substitutions, and public structured setup data."
	/>
	<link rel="canonical" href={data.canonicalUrl} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Mikhagbf" />
	<meta property="og:title" content="GBF Setup Guides | Mikhagbf" />
	<meta
		property="og:description"
		content="Read curated admin-authored Granblue Fantasy setup guides with team notes, grid notes, substitutions, and public structured setup data."
	/>
	<meta property="og:url" content={data.canonicalUrl} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="GBF Setup Guides | Mikhagbf" />
	<meta
		name="twitter:description"
		content="Read curated admin-authored Granblue Fantasy setup guides with team notes, grid notes, substitutions, and public structured setup data."
	/>
	<meta name="robots" content="index, follow" />
</svelte:head>

<div class="min-h-screen bg-base-100 text-base-content">
	<div class="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
		<nav class="text-sm breadcrumbs py-0" aria-label="Breadcrumbs">
			<ul>
				<li><a href="/landing" class="hover:text-primary">Home</a></li>
				<li aria-current="page">Setup Guides</li>
			</ul>
		</nav>

		<header class="max-w-3xl space-y-4">
			<div class="flex flex-wrap items-center gap-2">
				<span class="badge badge-primary badge-outline font-mono text-[0.65rem] uppercase tracking-wider">Setup Library</span>
				<span class="text-xs uppercase tracking-widest text-base-content/70">Admin-authored notes</span>
			</div>
			<h1 class="text-3xl font-extrabold tracking-tight sm:text-4xl">GBF Setup Guides</h1>
			<p class="text-base leading-relaxed text-base-content/75 sm:text-lg">
				Curated public setup notes for Granblue Fantasy teams, grids, substitutions, and failure points. These guides are written as reusable reference notes and do not expose private roster data.
			</p>
		</header>

		{#if guides.length > 0}
			<section class="grid gap-5 md:grid-cols-2" aria-label="Published setup guides">
				{#each guides as guide (guide.slug)}
					<a
						href="/setups/{guide.slug}"
						class="card border border-base-300 bg-base-200 transition-colors hover:border-primary"
					>
						<article class="card-body gap-4 p-5 sm:p-6">
							<div class="flex flex-wrap gap-2">
								<span class="badge badge-primary badge-outline">{guide.element}</span>
								<span class="badge badge-outline">{guide.contentType}</span>
								<span class="badge badge-outline">{guide.difficulty}</span>
								<span class="badge badge-outline">{guide.teamType}</span>
							</div>
							<div class="space-y-2">
								<h2 class="card-title text-lg font-bold text-base-content">{guide.title}</h2>
								<p class="text-sm leading-relaxed text-base-content/75">{guide.summary}</p>
							</div>
							<div class="flex flex-wrap gap-2">
								{#each guide.tags as tag (tag)}
									<span class="badge badge-ghost border border-base-300">{tag}</span>
								{/each}
							</div>
							<p class="text-xs font-medium uppercase tracking-wide text-base-content/60">
								Updated {guide.updatedAt}
							</p>
						</article>
					</a>
				{/each}
			</section>
		{:else}
			<section class="alert border border-base-300 bg-base-200">
				<p>No published setup guides are available yet.</p>
			</section>
		{/if}

		<section class="card border border-base-300 bg-base-200">
			<div class="card-body gap-3 p-5 sm:p-6">
				<h2 class="card-title text-base font-bold">Evergreen planning resources</h2>
				<p class="text-sm leading-relaxed text-base-content/75">
					For general planning concepts, use the evergreen GBF resource hub. Setup guides stay separate so specific team notes do not dilute the pSEO library.
				</p>
				<div>
					<a href="/gbf" class="btn btn-outline btn-sm">Open GBF Library</a>
				</div>
			</div>
		</section>
	</div>
</div>
