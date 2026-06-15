<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const guide = $derived(data.guide);
	const setup = $derived(guide.setup);
	const relatedGbfPages = $derived(data.relatedGbfPages);
</script>

<svelte:head>
	<title>{guide.title} | GBF Setup Guide</title>
	<meta name="description" content={guide.summary} />
	<link rel="canonical" href={data.canonicalUrl} />
	<meta property="og:type" content="article" />
	<meta property="og:site_name" content="Mikhagbf" />
	<meta property="og:title" content="{guide.title} | GBF Setup Guide" />
	<meta property="og:description" content={guide.summary} />
	<meta property="og:url" content={data.canonicalUrl} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="{guide.title} | GBF Setup Guide" />
	<meta name="twitter:description" content={guide.summary} />
	<meta name="robots" content="index, follow" />
</svelte:head>

<article class="min-h-screen bg-base-100 text-base-content">
	<div class="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
		<nav class="text-sm breadcrumbs py-0" aria-label="Breadcrumbs">
			<ul>
				<li><a href="/landing" class="hover:text-primary">Home</a></li>
				<li><a href="/setups" class="hover:text-primary">Setup Guides</a></li>
				<li class="max-w-[14rem] truncate text-base-content/70 sm:max-w-none" aria-current="page">{guide.title}</li>
			</ul>
		</nav>

		<header class="space-y-5">
			<div class="flex flex-wrap gap-2">
				<span class="badge badge-primary badge-outline">{guide.element}</span>
				<span class="badge badge-outline">{guide.contentType}</span>
				<span class="badge badge-outline">{guide.difficulty}</span>
				<span class="badge badge-outline">{guide.teamType}</span>
			</div>
			<div class="max-w-3xl space-y-3">
				<h1 class="text-3xl font-extrabold tracking-tight sm:text-4xl">{guide.title}</h1>
				<p class="text-base leading-relaxed text-base-content/75 sm:text-lg">{guide.summary}</p>
			</div>
			<div class="flex flex-wrap items-center gap-3 border-y border-base-300 py-4">
				<div class="flex flex-wrap gap-2">
					{#each guide.tags as tag (tag)}
						<span class="badge badge-ghost border border-base-300">{tag}</span>
					{/each}
				</div>
				<p class="text-xs font-medium uppercase tracking-wide text-base-content/60">
					Updated {guide.updatedAt}
				</p>
			</div>
		</header>

		<div class="grid gap-8 lg:grid-cols-[1fr_18rem] lg:items-start">
			<div class="space-y-6">
				{#each guide.sections as section (section.title)}
					<section class="card border border-base-300 bg-base-200">
						<div class="card-body gap-3 p-5 sm:p-6">
							<h2 class="card-title text-xl font-bold">{section.title}</h2>
							<p class="whitespace-pre-line text-sm leading-relaxed text-base-content/80 sm:text-base">
								{section.body}
							</p>
						</div>
					</section>
				{/each}

				{#if setup}
					<section class="card border border-base-300 bg-base-200">
						<div class="card-body gap-5 p-5 sm:p-6">
							<div class="space-y-2">
								<h2 class="card-title text-xl font-bold">Optional AI Payload</h2>
								<p class="text-sm leading-relaxed text-base-content/75">
									Public structured setup notes for this guide. This block is manually authored and does not use private roster exports.
								</p>
							</div>

							{#if setup.mcClass || setup.mcSkills?.length}
								<div class="rounded-lg border border-base-300 bg-base-100 p-4">
									<h3 class="text-sm font-bold uppercase tracking-wide text-base-content/70">Main Character</h3>
									{#if setup.mcClass}
										<p class="mt-2 text-sm"><span class="font-semibold">Class:</span> {setup.mcClass}</p>
									{/if}
									{#if setup.mcSkills?.length}
										<div class="mt-3 flex flex-wrap gap-2">
											{#each setup.mcSkills as skill (skill)}
												<span class="badge badge-outline">{skill}</span>
											{/each}
										</div>
									{/if}
								</div>
							{/if}

							{#if setup.characters?.length}
								<div class="space-y-3">
									<h3 class="text-sm font-bold uppercase tracking-wide text-base-content/70">Characters</h3>
									<div class="grid gap-3 sm:grid-cols-2">
										{#each setup.characters as character (`${character.slot}-${character.name}`)}
											<div class="rounded-lg border border-base-300 bg-base-100 p-4">
												<p class="text-xs font-semibold uppercase tracking-wide text-base-content/60">{character.slot}</p>
												<p class="mt-1 font-semibold">{character.name}</p>
												{#if character.role}
													<p class="mt-1 text-sm text-base-content/75">{character.role}</p>
												{/if}
												{#if character.notes}
													<p class="mt-2 text-sm leading-relaxed text-base-content/70">{character.notes}</p>
												{/if}
											</div>
										{/each}
									</div>
								</div>
							{/if}

							{#if setup.weapons?.length}
								<div class="space-y-3">
									<h3 class="text-sm font-bold uppercase tracking-wide text-base-content/70">Weapon Grid</h3>
									<div class="grid gap-3">
										{#each setup.weapons as weapon (`${weapon.slot}-${weapon.name}`)}
											<div class="rounded-lg border border-base-300 bg-base-100 p-4">
												<p class="text-xs font-semibold uppercase tracking-wide text-base-content/60">{weapon.slot}</p>
												<p class="mt-1 font-semibold">{weapon.name}</p>
												{#if weapon.notes}
													<p class="mt-2 text-sm leading-relaxed text-base-content/70">{weapon.notes}</p>
												{/if}
											</div>
										{/each}
									</div>
								</div>
							{/if}

							{#if setup.summons?.length}
								<div class="space-y-3">
									<h3 class="text-sm font-bold uppercase tracking-wide text-base-content/70">Summons</h3>
									<div class="grid gap-3">
										{#each setup.summons as summon (`${summon.slot}-${summon.name}`)}
											<div class="rounded-lg border border-base-300 bg-base-100 p-4">
												<p class="text-xs font-semibold uppercase tracking-wide text-base-content/60">{summon.slot}</p>
												<p class="mt-1 font-semibold">{summon.name}</p>
												{#if summon.notes}
													<p class="mt-2 text-sm leading-relaxed text-base-content/70">{summon.notes}</p>
												{/if}
											</div>
										{/each}
									</div>
								</div>
							{/if}

							{#if setup.notes?.length}
								<div class="alert border border-base-300 bg-base-100">
									<ul class="list-disc space-y-1 pl-5 text-sm leading-relaxed text-base-content/75">
										{#each setup.notes as note (note)}
											<li>{note}</li>
										{/each}
									</ul>
								</div>
							{/if}
						</div>
					</section>
				{/if}
			</div>

			<aside class="space-y-4 lg:sticky lg:top-8">
				<div class="card border border-base-300 bg-base-200">
					<div class="card-body gap-4 p-5">
						<h2 class="text-sm font-bold uppercase tracking-wide text-base-content/70">Guide Metadata</h2>
						<dl class="space-y-3 text-sm">
							<div>
								<dt class="text-base-content/60">Published</dt>
								<dd class="font-medium">{guide.publishedAt}</dd>
							</div>
							<div>
								<dt class="text-base-content/60">Updated</dt>
								<dd class="font-medium">{guide.updatedAt}</dd>
							</div>
							<div>
								<dt class="text-base-content/60">Type</dt>
								<dd class="font-medium">{guide.contentType} / {guide.difficulty}</dd>
							</div>
						</dl>
					</div>
				</div>

				{#if relatedGbfPages.length > 0}
					<div class="card border border-base-300 bg-base-200">
						<div class="card-body gap-3 p-5">
							<h2 class="text-sm font-bold uppercase tracking-wide text-base-content/70">Evergreen Resources</h2>
							<ul class="space-y-2 text-sm">
								{#each relatedGbfPages as page (page.slug)}
									<li>
										<a href="/gbf/{page.slug}" class="font-medium text-primary hover:underline">{page.title}</a>
									</li>
								{/each}
							</ul>
						</div>
					</div>
				{/if}
			</aside>
		</div>

		<footer class="flex flex-col gap-3 border-t border-base-300 pt-6 sm:flex-row sm:items-center sm:justify-between">
			<a href="/setups" class="btn btn-outline">Back to Setup Guides</a>
			<a href="/gbf" class="btn btn-ghost">Open GBF Library</a>
		</footer>
	</div>
</article>
