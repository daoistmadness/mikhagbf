<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';

	let token = $state('');
	let pin = $state('');
	let loading = $state(false);
	let error = $state('');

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
			const body = await response.json() as { error?: string };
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
	<title>Login | GBF Roster Manager</title>
</svelte:head>

<main class="min-h-screen bg-base-200 px-4 py-8 text-base-content sm:px-6">
	<div class="mx-auto flex min-h-[calc(100vh-4rem)] max-w-xl items-center">
		<section class="w-full rounded-xl border border-base-300 bg-base-100 p-6 shadow-xl border-t-4 border-t-primary sm:p-8">
			<div class="space-y-2">
				<p class="text-xs font-bold uppercase tracking-wider text-primary">GBF Roster Manager</p>
				<h1 class="text-3xl font-extrabold tracking-tight">Log in</h1>
			</div>

			{#if $page.url.searchParams.get('logged_out') === '1'}
				<div class="alert alert-success mt-6 text-sm flex items-start gap-2 border border-success/20 bg-success/5 shadow-sm">
					<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 shrink-0 stroke-current text-success mt-0.5" fill="none" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
					</svg>
					<span>You have been logged out. Your roster data remains securely saved in the cloud.</span>
				</div>
			{/if}

			{#if $page.url.searchParams.get('expired') === '1'}
				<div class="alert alert-warning mt-6 text-sm flex items-start gap-2 border border-warning/20 bg-warning/5 shadow-sm">
					<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 shrink-0 stroke-current text-warning mt-0.5" fill="none" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
					</svg>
					<span>Your session has expired. Please log in again using your recovery token and PIN.</span>
				</div>
			{/if}

			{#if error}
				<div class="alert alert-error mt-6 text-sm flex items-start gap-2">
					<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 shrink-0 stroke-current" fill="none" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
					</svg>
					<span>{error}</span>
				</div>
			{/if}

			<form class="mt-6 space-y-4" onsubmit={(event) => { event.preventDefault(); void login(); }}>
				<div class="form-control w-full">
					<label for="login-token" class="label pb-1">
						<span class="label-text font-semibold text-sm">Access token</span>
					</label>
					<input
						id="login-token"
						class="input input-bordered font-mono tracking-wide w-full"
						inputmode="numeric"
						autocomplete="username"
						bind:value={token}
						minlength="20"
						maxlength="20"
						required
					/>
				</div>
				<div class="form-control w-full">
					<label for="login-pin" class="label pb-1">
						<span class="label-text font-semibold text-sm">PIN</span>
					</label>
					<input
						id="login-pin"
						class="input input-bordered font-mono text-center tracking-widest text-lg w-full"
						inputmode="numeric"
						placeholder="••••"
						autocomplete="current-password"
						bind:value={pin}
						minlength="4"
						maxlength="8"
						type="password"
						required
					/>
				</div>
				<button class="btn btn-primary w-full mt-2" type="submit" disabled={loading}>
					{loading ? 'Logging in...' : 'Log in'}
				</button>
			</form>

			<p class="text-sm text-base-content/60 mt-5 text-center leading-relaxed">
				Lost your token?
				<span class="font-medium text-base-content block">
					Tokens cannot be recovered. You will need to create a new account.
				</span>
			</p>

			<a class="btn btn-ghost mt-4 w-full" href="/welcome">Create a new account</a>
			<a class="btn btn-ghost btn-xs mt-2 w-full text-base-content/40 hover:text-base-content" href="/landing">Learn more about the app</a>
		</section>
	</div>
</main>
