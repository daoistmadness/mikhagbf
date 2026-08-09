<!-- Hallmark · inherited from landing · genre: editorial · macrostructure: Map / Diagram · theme: custom midnight-navy archive · enrichment: none for auth surface · nav: N6 · footer: Ft4 -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let token = $state('');
	let pin = $state('');
	let loading = $state(false);
	let error = $state('');
	const pinPattern = '[0-9]{4,8}';

	function sanitizePin(value: string) {
		return value.replace(/\D/g, '').slice(0, 8);
	}

	function blockNonDigitInput(event: InputEvent) {
		if (!event.inputType.startsWith('insert')) return;
		if (!event.data) return;
		if (/\D/.test(event.data)) {
			event.preventDefault();
		}
	}

	function pasteDigits(event: ClipboardEvent) {
		event.preventDefault();
		pin = sanitizePin(event.clipboardData?.getData('text') ?? '');
	}

	async function login() {
		error = '';

		if (!/^\d{20}$/.test(token) || !/^\d{4,8}$/.test(pin)) {
			error = 'Invalid token or PIN.';
			return;
		}

		loading = true;
		try {
			const response = await fetch('/api/auth/login', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ token, pin })
			});
			const body = (await response.json()) as { error?: string };
			if (!response.ok) throw new Error(body.error || 'Invalid token or PIN.');
			await goto('/');
		} catch (err) {
			error = err instanceof Error ? err.message : 'Invalid token or PIN.';
		} finally {
			loading = false;
		}
	}
</script>

<svelte:head>
	<title>Login | Mikhagbf</title>
	<meta
		name="description"
		content="Log in with your Token + PIN to access private Granblue Fantasy roster planning, structured account tracking, and export tools for external AI analysis."
	/>
	<link rel="canonical" href={data.canonicalUrl} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Mikhagbf" />
	<meta property="og:title" content="Login | Mikhagbf" />
	<meta
		property="og:description"
		content="Access your private GBF roster workspace with a 20-digit token and PIN for structured roster tracking, team planning, and export for external AI analysis."
	/>
	<meta property="og:url" content={data.canonicalUrl} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Login | Mikhagbf" />
	<meta
		name="twitter:description"
		content="Access your private GBF roster workspace with a 20-digit token and PIN for structured roster tracking, team planning, and export for external AI analysis."
	/>
	<meta name="robots" content="index, follow" />
</svelte:head>

<main class="min-h-screen overflow-x-clip bg-neutral text-neutral-content selection:bg-warning selection:text-warning-content">
	<header class="border-b border-neutral-content/10">
		<div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
			<div class="py-3 text-[0.65rem] uppercase tracking-[0.32em] text-neutral-content/65 sm:flex sm:items-center sm:justify-between">
				<p>Privacy-First GBF Tracking</p>
				<p>Private workspace • Token + PIN login • Structured exports</p>
			</div>
			<div class="flex items-center justify-between gap-4 border-t border-neutral-content/10 py-5">
				<div class="min-w-0">
					<p class="font-mono text-xs uppercase tracking-[0.28em] text-warning">🌌 GBF Roster Manager</p>
					<p class="mt-1 text-sm text-neutral-content/72">Private roster planning for Granblue Fantasy tacticians</p>
				</div>
				<a href="/landing" class="btn btn-ghost btn-sm">Back to landing</a>
			</div>
		</div>
	</header>

	<section class="mx-auto grid min-h-[calc(100vh-8rem)] max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(22rem,0.75fr)] lg:px-8 lg:py-14">
		<div class="space-y-8">
			<div class="space-y-4">
				<p class="font-mono text-xs uppercase tracking-[0.32em] text-warning">Account access</p>
				<h1 class="max-w-3xl font-serif text-5xl leading-none tracking-tight text-neutral-content sm:text-6xl">
					Log in
				</h1>
				<p class="max-w-2xl text-base leading-8 text-neutral-content/72">
					Access your private GBF roster workspace with a 20-digit token and PIN for structured roster tracking, team planning, and export for external AI analysis.
				</p>
			</div>

			<div class="grid gap-4 md:grid-cols-2">
				<div class="rounded-box border border-neutral-content/10 bg-base-100/5 p-5">
					<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Token + PIN Login</p>
					<p class="mt-3 text-sm leading-7 text-neutral-content/68">
						Your data belongs solely to you. We store no personal identification records, cookies are locked, and logins are isolated.
					</p>
				</div>
				<div class="rounded-box border border-neutral-content/10 bg-base-100/5 p-5">
					<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">No Email Required</p>
					<p class="mt-3 text-sm leading-7 text-neutral-content/68">
						Your registration stores zero personal identifiers. No password resets, no tracking, and 100% absolute data privacy.
					</p>
				</div>
			</div>

			<div class="rounded-box border border-neutral-content/10 bg-base-100/5 p-5 sm:p-6">
				<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Recovery note</p>
				<p class="mt-3 text-sm leading-7 text-neutral-content/68">
					Lost your token?
				</p>
				<p class="mt-1 text-sm font-medium leading-7 text-neutral-content">
					Tokens cannot be recovered. You will need to create a new account.
				</p>
			</div>
		</div>

		<section class="rounded-box border border-neutral-content/10 bg-base-100/5 p-5 sm:p-6">
			<div class="space-y-2 border-b border-neutral-content/10 pb-5">
				<p class="font-mono text-xs uppercase tracking-[0.32em] text-warning">Authentication</p>
				<h2 class="font-serif text-3xl text-neutral-content">Enter credentials</h2>
			</div>

			{#if $page.url.searchParams.get('logged_out') === '1'}
				<div class="alert alert-success mt-6 border-success/20 bg-success/10 text-sm text-success-content shadow-none">
					<span>You have been logged out. Your roster data remains securely saved in the cloud.</span>
				</div>
			{/if}

			{#if $page.url.searchParams.get('expired') === '1'}
				<div class="alert alert-warning mt-6 border-warning/20 bg-warning/10 text-sm text-neutral-content shadow-none">
					<span>Your session has expired. Please log in again using your recovery token and PIN.</span>
				</div>
			{/if}

			{#if error}
				<div class="alert alert-error mt-6 border-error/20 bg-error/10 text-sm text-error-content shadow-none">
					<span>{error}</span>
				</div>
			{/if}

			<form class="mt-6 space-y-5" onsubmit={(event) => { event.preventDefault(); void login(); }}>
				<div class="form-control w-full">
					<label for="login-token" class="label pb-2">
						<span class="label-text font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Access token</span>
					</label>
					<input
						id="login-token"
						class="input input-bordered w-full border-neutral-content/15 bg-neutral/70 font-mono tracking-[0.22em] text-neutral-content"
						inputmode="numeric"
						autocomplete="username"
						bind:value={token}
						minlength="20"
						maxlength="20"
						required
					/>
				</div>

				<div class="form-control w-full">
					<label for="login-pin" class="label pb-2">
						<span class="label-text font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">PIN</span>
					</label>
					<input
						id="login-pin"
						class="input input-bordered w-full border-neutral-content/15 bg-neutral/70 text-center font-mono text-lg tracking-[0.42em] text-neutral-content"
						inputmode="numeric"
						placeholder="••••"
						autocomplete="current-password"
						bind:value={pin}
						minlength="4"
						maxlength="8"
						pattern={pinPattern}
						title="PIN must be 4 to 8 digits."
						type="password"
						onbeforeinput={blockNonDigitInput}
						oninput={(event) => {
							pin = sanitizePin(event.currentTarget.value);
						}}
						onpaste={pasteDigits}
						required
					/>
					<p class="mt-2 text-xs uppercase tracking-[0.24em] text-neutral-content/70">Numbers only • 4 to 8 digits</p>
				</div>

				<button class="btn btn-warning mt-2 w-full min-h-12 font-bold uppercase tracking-[0.18em] text-warning-content" type="submit" disabled={loading}>
					{loading ? 'Logging in...' : 'Log in'}
				</button>
			</form>

			<div class="mt-6 flex flex-col gap-3 border-t border-neutral-content/10 pt-5">
				<a class="btn btn-outline border-neutral-content/15 text-neutral-content hover:bg-base-100/10" href="/welcome">Create a new account</a>
				<a class="text-center text-xs uppercase tracking-[0.28em] text-neutral-content/70 transition-colors hover:text-neutral-content/80" href="/landing">
					Learn more about the app
				</a>
			</div>
		</section>
	</section>

	<footer class="bg-neutral py-8">
		<div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
			<div class="border border-neutral-content/10 bg-base-100/5 p-5 text-sm leading-7 text-neutral-content/70 sm:p-6">
				<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Colophon</p>
				<p class="mt-3">© 2026 GBF Roster Manager. Built with privacy and high performance in mind.</p>
				<p class="font-mono text-[0.68rem] uppercase tracking-[0.24em] text-neutral-content/70">
					Cloudflare Pages • D1 SQLite • Drizzle ORM • SvelteKit
				</p>
			</div>
		</div>
	</footer>
</main>
