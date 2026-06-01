<script lang="ts">
	import { goto } from '$app/navigation';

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
		<section class="w-full rounded-md border border-base-300 bg-base-100 p-6 shadow-sm sm:p-8">
			<div class="space-y-2">
				<p class="text-sm font-semibold uppercase tracking-wide text-primary">GBF roster manager</p>
				<h1 class="text-3xl font-bold">Log in</h1>
			</div>

			{#if error}
				<div class="alert alert-error mt-6 text-sm">{error}</div>
			{/if}

			<form class="mt-6 space-y-4" onsubmit={(event) => { event.preventDefault(); void login(); }}>
				<label class="form-control">
					<span class="label-text font-medium">Access token</span>
					<input class="input input-bordered font-mono tracking-wide" inputmode="numeric" autocomplete="username" bind:value={token} minlength="20" maxlength="20" required />
				</label>
				<label class="form-control">
					<span class="label-text font-medium">PIN</span>
					<input class="input input-bordered" inputmode="numeric" autocomplete="current-password" bind:value={pin} minlength="4" maxlength="8" type="password" required />
				</label>
				<button class="btn btn-primary w-full" type="submit" disabled={loading}>
					{loading ? 'Logging in...' : 'Log in'}
				</button>
			</form>

			<p class="text-sm text-base-content/60 mt-4 text-center">
				Lost your token?
				<span class="font-medium text-base-content">
					Tokens cannot be recovered. You will need to create a new account.
				</span>
			</p>

			<a class="btn btn-ghost mt-4 w-full" href="/welcome">Create a new account</a>
		</section>
	</div>
</main>
