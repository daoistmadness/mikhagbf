<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const page = $derived(data.page);
	const canonicalUrl = $derived(data.canonicalUrl);
	const otherPages = $derived(data.otherPages);
</script>

<svelte:head>
	<title>{page.title} | GBF Roster Manager</title>
	<meta name="description" content={page.metaDescription} />
	<link rel="canonical" href={canonicalUrl} />
	
	<!-- Open Graph / Facebook -->
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Mikhagbf Roster Manager" />
	<meta property="og:title" content="{page.title} | GBF Roster Manager" />
	<meta property="og:description" content={page.metaDescription} />
	<meta property="og:url" content={canonicalUrl} />
	
	<!-- Twitter -->
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content="{page.title} | GBF Roster Manager" />
	<meta name="twitter:description" content={page.metaDescription} />
</svelte:head>

<div class="mx-auto max-w-5xl py-8 px-4 sm:py-12 sm:px-6 lg:px-8 space-y-12">
	<!-- Breadcrumbs -->
	<nav class="text-sm breadcrumbs py-0" aria-label="Breadcrumbs">
		<ul>
			<li><a href="/landing" class="hover:text-primary transition-colors">Home</a></li>
			<li><a href="/gbf" class="hover:text-primary transition-colors">GBF Library</a></li>
			<li class="text-base-content/50 truncate max-w-[200px] sm:max-w-none">{page.h1}</li>
		</ul>
	</nav>

	<!-- Page Header -->
	<header class="space-y-4">
		<div class="inline-flex items-center gap-2">
			<span class="badge badge-primary badge-outline font-mono text-[0.65rem] uppercase tracking-wider">Manual</span>
			<span class="text-xs text-base-content/50 uppercase tracking-widest">• Planning Resource</span>
		</div>
		<h1 class="text-3xl font-extrabold tracking-tight sm:text-4xl">
			{page.h1}
		</h1>
		<p class="text-base sm:text-lg text-base-content/75 leading-relaxed border-l-2 border-primary pl-4 py-1 italic bg-base-200/30 rounded-r-md">
			{page.intro}
		</p>
	</header>

	<!-- Main Grid: Sections + Related Links -->
	<div class="grid gap-8 lg:grid-cols-[1fr_260px] items-start">
		<!-- Content Sections -->
		<div class="space-y-8">
			{#each page.sections as section, i (section.title)}
				<section class="card bg-base-200 border border-base-300 rounded-lg">
					<div class="card-body p-6 gap-3">
						<div class="flex items-center gap-2 font-mono text-xs text-primary/75">
							<span>Section 0{i + 1}</span>
						</div>
						<h2 class="card-title text-xl font-bold text-base-content">
							{section.title}
						</h2>
						<p class="text-sm leading-relaxed text-base-content/80 whitespace-pre-line">
							{section.content}
						</p>
					</div>
				</section>
			{/each}
		</div>

		<!-- Sidebar with Related Manuals -->
		<aside class="space-y-6 lg:sticky lg:top-24">
			<div class="card bg-base-200 border border-base-300 rounded-lg p-5">
				<h3 class="text-xs font-bold uppercase tracking-wider text-base-content/50 mb-3">Other Manuals</h3>
				<ul class="space-y-3">
					{#each otherPages as item (item.slug)}
						<li>
							<a
								href="/gbf/{item.slug}"
								class="text-sm font-medium hover:text-primary transition-colors flex items-start gap-1.5"
							>
								<span class="text-primary mt-0.5" aria-hidden="true">📄</span>
								<span>{item.title}</span>
							</a>
						</li>
					{/each}
					<li class="pt-2 border-t border-base-300">
						<a
							href="/gbf"
							class="text-xs font-semibold hover:text-primary transition-colors flex items-center gap-1"
						>
							<span>← Back to Library Hub</span>
						</a>
					</li>
				</ul>
			</div>
		</aside>
	</div>

	<!-- FAQ Section (Accordion) -->
	<section class="space-y-6">
		<div class="border-b border-base-300 pb-3">
			<h2 class="text-2xl font-bold">Frequently Asked Questions</h2>
			<p class="text-sm text-base-content/65">Learn more about operational planning and app behavior.</p>
		</div>
		<div class="join join-vertical w-full border border-base-300 rounded-lg">
			{#each page.faq as item, i (item.question)}
				<div class="collapse collapse-arrow join-item border-b border-base-300 last:border-b-0 bg-base-200">
					<input type="radio" name="gbf-faq-accordion" checked={i === 0} aria-label={item.question} />
					<div class="collapse-title text-base font-bold text-base-content">
						{item.question}
					</div>
					<div class="collapse-content text-sm text-base-content/85 leading-relaxed">
						<p>{item.answer}</p>
					</div>
				</div>
			{/each}
		</div>
	</section>

	<!-- Call to Action Banner -->
	<section class="card border border-base-300 bg-base-200 p-8 text-center rounded-lg space-y-5 max-w-3xl mx-auto shadow-sm">
		<div class="space-y-3">
			<h2 class="text-2xl font-bold">Manage Your Roster Securely</h2>
			<p class="text-sm text-base-content/70 max-w-xl mx-auto leading-relaxed">
				Mikhagbf Roster Manager stores your roster, weapon copies, summon levels, and active grids in a private, isolated workspace. No email or personal identifiers required.
			</p>
		</div>
		<div class="flex flex-wrap gap-4 justify-center items-center">
			{#if data.user}
				<a href="/" class="btn btn-primary px-8">Open Your Dashboard</a>
			{:else}
				<a href="/welcome" class="btn btn-primary px-8">Create Private Account</a>
				<a href="/login" class="btn btn-outline px-8">Log In</a>
			{/if}
		</div>
	</section>
</div>
