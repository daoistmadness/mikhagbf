<!-- Hallmark · inherited from landing · genre: editorial · macrostructure: Map / Diagram · theme: custom midnight-navy archive · enrichment: none for auth surface · nav: N6 · footer: Ft4 -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let token = $state('');
	let pin = $state('');
	let confirmPin = $state('');
	let loading = $state(false);
	let error = $state('');
	let tokenSaved = $state(false);
	let copied = $state(false);
	const pinPattern = '[0-9]{4,8}';
	const structuredData = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'WebApplication',
			name: 'Mikhagbf',
			description: 'Granblue Fantasy roster and grid manager with AI export.',
			applicationCategory: 'GameApplication',
			operatingSystem: 'Web',
			url: data.canonicalUrl,
			offers: {
				'@type': 'Offer',
				price: '0',
				priceCurrency: 'USD'
			}
		}).replace(/</g, '\\u003c')
	);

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

	function pasteDigits(event: ClipboardEvent, field: 'pin' | 'confirmPin') {
		event.preventDefault();
		const digits = sanitizePin(event.clipboardData?.getData('text') ?? '');
		if (field === 'pin') {
			pin = digits;
			return;
		}
		confirmPin = digits;
	}

	async function copyToken() {
		try {
			await navigator.clipboard.writeText(token);
			copied = true;
			setTimeout(() => {
				copied = false;
			}, 2000);
		} catch (err) {
			console.error('Failed to copy token', err);
		}
	}

	async function createAccount() {
		loading = true;
		error = '';

		try {
			const response = await fetch('/api/auth/register', { method: 'POST' });
			const body = (await response.json()) as { token?: string; error?: string };
			if (!response.ok) throw new Error(body.error || 'Failed to create account.');
			if (!body.token) throw new Error('Failed to create account.');
			token = body.token;
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to create account.';
		} finally {
			loading = false;
		}
	}

	async function setPin() {
		error = '';

		if (!/^\d{4,8}$/.test(pin)) {
			error = 'PIN must be 4 to 8 digits.';
			return;
		}

		if (pin !== confirmPin) {
			error = 'PINs do not match.';
			return;
		}

		loading = true;
		try {
			const response = await fetch('/api/auth/set-pin', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ pin })
			});
			const body = (await response.json()) as { error?: string };
			if (!response.ok) throw new Error(body.error || 'Failed to set PIN.');
			await goto('/');
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to set PIN.';
		} finally {
			loading = false;
		}
	}
</script>

<svelte:head>
	<title>Create Account | Mikhagbf</title>
	<meta
		name="description"
		content="Create a private Granblue Fantasy roster planning workspace with Token + PIN login, structured account tracking, and portable exports for external AI analysis."
	/>
	<link rel="canonical" href={data.canonicalUrl} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Mikhagbf" />
	<meta property="og:title" content="Create Account | Mikhagbf" />
	<meta
		property="og:description"
		content="Create a private Granblue Fantasy roster planning workspace with Token + PIN login, structured account tracking, and portable exports for external AI analysis."
	/>
	<meta property="og:url" content={data.canonicalUrl} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Create Account | Mikhagbf" />
	<meta
		name="twitter:description"
		content="Create a private Granblue Fantasy roster planning workspace with Token + PIN login, structured account tracking, and portable exports for external AI analysis."
	/>
	<meta name="robots" content="index, follow" />
	{@html `<script type="application/ld+json">${structuredData}</script>`}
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
					<p class="font-mono text-xs uppercase tracking-[0.28em] text-warning">GBF Roster Manager</p>
					<p class="mt-1 text-sm text-neutral-content/72">Private roster planning for Granblue Fantasy tacticians</p>
				</div>
				<a href="/landing" class="btn btn-ghost btn-sm">Back to landing</a>
			</div>
		</div>
	</header>

	<section class="mx-auto grid min-h-[calc(100vh-8rem)] max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(22rem,0.75fr)] lg:px-8 lg:py-14">
		<div class="space-y-8">
			<div class="space-y-4">
				<p class="font-mono text-xs uppercase tracking-[0.32em] text-warning">
					{token ? 'Token issued' : 'Account creation'}
				</p>
				<h1 class="max-w-3xl font-serif text-5xl leading-none tracking-tight text-neutral-content sm:text-6xl">
					{token ? 'Save token, then set PIN' : 'Create account'}
				</h1>
				<p class="max-w-2xl text-base leading-8 text-neutral-content/72">
					Create a private GBF roster workspace with Token + PIN login, structured account tracking, and portable exports for external AI analysis.
				</p>
			</div>

			<div class="grid gap-4 md:grid-cols-2">
				<div class="rounded-box border border-neutral-content/10 bg-base-100/5 p-5">
					<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">No Email Required</p>
					<p class="mt-3 text-sm leading-7 text-neutral-content/68">
						Your registration stores zero personal identifiers. No password resets, no tracking, and 100% absolute data privacy.
					</p>
				</div>
				<div class="rounded-box border border-neutral-content/10 bg-base-100/5 p-5">
					<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Recovery Rule</p>
					<p class="mt-3 text-sm leading-7 text-neutral-content/68">
						Your login token is shown only once. If you lose it, your account cannot be recovered.
					</p>
				</div>
			</div>

			<div class="rounded-box border border-neutral-content/10 bg-base-100/5 p-5 sm:p-6">
				<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">How it works</p>
				<div class="mt-4 space-y-4">
					<div class="flex gap-4">
						<span class="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-warning/30 font-mono text-xs text-warning">1</span>
						<div>
							<p class="text-sm font-medium text-neutral-content">Create the private account partition.</p>
							<p class="text-sm leading-7 text-neutral-content/68">The service generates a unique 20-digit numeric access token.</p>
						</div>
					</div>
					<div class="flex gap-4">
						<span class="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-warning/30 font-mono text-xs text-warning">2</span>
						<div>
							<p class="text-sm font-medium text-neutral-content">Save the token before continuing.</p>
							<p class="text-sm leading-7 text-neutral-content/68">Write it down or store it in a password manager.</p>
						</div>
					</div>
					<div class="flex gap-4">
						<span class="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-warning/30 font-mono text-xs text-warning">3</span>
						<div>
							<p class="text-sm font-medium text-neutral-content">Set a 4 to 8 digit PIN.</p>
							<p class="text-sm leading-7 text-neutral-content/68">Future logins use the token and PIN together.</p>
						</div>
					</div>
				</div>
			</div>
		</div>

		<section class="rounded-box border border-neutral-content/10 bg-base-100/5 p-5 sm:p-6">
			<div class="space-y-2 border-b border-neutral-content/10 pb-5">
				<p class="font-mono text-xs uppercase tracking-[0.32em] text-warning">
					{token ? 'PIN setup' : 'Registration'}
				</p>
				<h2 class="font-serif text-3xl text-neutral-content">
					{token ? 'Finalize credentials' : 'Create secure access'}
				</h2>
			</div>

			{#if error}
				<div class="alert alert-error mt-6 border-error/20 bg-error/10 text-sm text-error-content shadow-none">
					<span>{error}</span>
				</div>
			{/if}

			{#if token}
				<div class="mt-6 space-y-6">
					<div class="rounded-box border border-warning/20 bg-warning/10 p-5">
						<div class="space-y-3">
							<div class="flex items-center gap-2">
								<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Save this token now</p>
							</div>
							<p class="text-sm leading-7 text-neutral-content/72">
								Your token is shown once and cannot be recovered. Save it before setting your PIN.
							</p>
						</div>
						<div class="mt-4 space-y-4">
							<p class="break-all rounded-box border border-neutral-content/10 bg-neutral/70 px-4 py-3 font-mono text-xl tracking-[0.26em] text-neutral-content">
								{token}
							</p>
							<div class="flex flex-col gap-3 sm:flex-row sm:items-center">
								<button class="btn btn-outline border-warning/30 text-warning hover:bg-warning/10" type="button" onclick={copyToken}>
									{copied ? 'Copied!' : 'Copy Token'}
								</button>
								<p class="text-xs uppercase tracking-[0.28em] text-neutral-content/70">Store offline or in a password manager</p>
							</div>
						</div>
					</div>

					<form class="space-y-5" onsubmit={(event) => { event.preventDefault(); void setPin(); }}>
						<label class="flex gap-3 rounded-box border border-neutral-content/10 bg-neutral/40 p-4">
							<input type="checkbox" class="checkbox checkbox-warning mt-0.5" bind:checked={tokenSaved} />
							<span class="text-sm leading-6 text-neutral-content">
								I have saved my token in a safe place
							</span>
						</label>

						<div class="grid gap-4 sm:grid-cols-2">
							<div class="form-control w-full">
								<label for="pin-input" class="label pb-2">
									<span class="label-text font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">PIN</span>
								</label>
								<input
									id="pin-input"
									class="input input-bordered w-full border-neutral-content/15 bg-neutral/70 text-center font-mono text-lg tracking-[0.42em] text-neutral-content"
									inputmode="numeric"
									autocomplete="new-password"
									placeholder="••••"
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
									onpaste={(event) => {
										pasteDigits(event, 'pin');
									}}
									required
								/>
								<p class="mt-2 text-xs uppercase tracking-[0.24em] text-neutral-content/70">Numbers only • 4 to 8 digits</p>
							</div>
							<div class="form-control w-full">
								<label for="confirm-pin-input" class="label pb-2">
									<span class="label-text font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Confirm PIN</span>
								</label>
								<input
									id="confirm-pin-input"
									class="input input-bordered w-full border-neutral-content/15 bg-neutral/70 text-center font-mono text-lg tracking-[0.42em] text-neutral-content"
									inputmode="numeric"
									autocomplete="new-password"
									placeholder="••••"
									bind:value={confirmPin}
									minlength="4"
									maxlength="8"
									pattern={pinPattern}
									title="PIN must be 4 to 8 digits."
									type="password"
									onbeforeinput={blockNonDigitInput}
									oninput={(event) => {
										confirmPin = sanitizePin(event.currentTarget.value);
									}}
									onpaste={(event) => {
										pasteDigits(event, 'confirmPin');
									}}
									required
								/>
								<p class="mt-2 text-xs uppercase tracking-[0.24em] text-neutral-content/70">Numbers only • 4 to 8 digits</p>
							</div>
						</div>

						<button class="btn btn-warning mt-2 w-full min-h-12 font-bold uppercase tracking-[0.18em] text-warning-content" type="submit" disabled={loading || !tokenSaved}>
							{loading ? 'Saving PIN...' : 'Set PIN and continue'}
						</button>
					</form>
				</div>
			{:else}
				<div class="mt-6 space-y-5">
					<div class="rounded-box border border-warning/20 bg-warning/10 p-5">
						<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Save your token</p>
						<p class="mt-3 text-sm leading-7 text-neutral-content/72">
							Your login token is shown only once. If you lose it, your account cannot be recovered. Write it down or store it in a password manager before continuing.
						</p>
					</div>

						<button class="btn btn-warning w-full min-h-12 font-bold uppercase tracking-[0.18em] text-warning-content" type="button" onclick={createAccount} disabled={loading}>
							{loading ? 'Creating...' : 'Create new account'}
						</button>
						<div class="rounded-box border border-neutral-content/10 bg-neutral/40 p-4">
							<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-neutral-content/70">Returning user</p>
							<a class="btn btn-outline mt-3 w-full border-neutral-content/15 text-neutral-content hover:bg-base-100/10" href="/login">
								I already have a token
							</a>
							<p class="mt-4 text-center text-xs uppercase tracking-[0.24em] text-neutral-content/70">
								Need the full product overview?
								<a class="ml-2 text-neutral-content/72 transition-colors hover:text-neutral-content/82" href="/landing">
									Read the landing page
								</a>
							</p>
						</div>
					</div>
				{/if}
		</section>
	</section>

	<footer class="bg-neutral py-8">
		<div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
			<div class="border border-neutral-content/10 bg-base-100/5 p-5 text-sm leading-7 text-neutral-content/70 sm:p-6">
				<p class="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Colophon</p>
				<p class="mt-3">© 2026 GBF Roster Manager. Built with privacy and high performance in mind.</p>
				<p class="font-mono text-[0.68rem] uppercase tracking-[0.24em] text-neutral-content/60">
					Cloudflare Pages • D1 SQLite • Drizzle ORM • SvelteKit
				</p>
			</div>
		</div>
	</footer>
</main>
