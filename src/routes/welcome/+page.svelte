<script lang="ts">
	import { goto } from '$app/navigation';

	let token = $state('');
	let pin = $state('');
	let confirmPin = $state('');
	let loading = $state(false);
	let error = $state('');
	let tokenSaved = $state(false);
	let copied = $state(false);

	async function copyToken() {
		try {
			await navigator.clipboard.writeText(token);
			copied = true;
			setTimeout(() => { copied = false; }, 2000);
		} catch (err) {
			console.error('Failed to copy token', err);
		}
	}

	async function createAccount() {
		loading = true;
		error = '';

		try {
			const response = await fetch('/api/auth/register', { method: 'POST' });
			const body = await response.json() as { token?: string; error?: string };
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
			const body = await response.json() as { error?: string };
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
	<title>Welcome | GBF Roster Manager</title>
</svelte:head>

<main class="min-h-screen bg-base-200 px-4 py-8 text-base-content sm:px-6">
	<div class="mx-auto flex min-h-[calc(100vh-4rem)] max-w-xl items-center">
		<section class="w-full rounded-md border border-base-300 bg-base-100 p-6 shadow-sm sm:p-8">
			<div class="space-y-2">
				<p class="text-sm font-semibold uppercase tracking-wide text-primary">GBF roster manager</p>
				<h1 class="text-3xl font-bold">Create account</h1>
				<p class="text-sm leading-6 text-base-content/70">No email or username is collected. Your access token is shown once and cannot be recovered.</p>
			</div>

			{#if error}
				<div class="alert alert-error mt-6 text-sm">{error}</div>
			{/if}

			{#if token}
				<div class="mt-6 space-y-5">
					<div class="rounded-md border border-warning/30 bg-warning/10 p-4">
						<p class="text-sm font-semibold text-warning-content">Save this token now</p>
						<div class="mt-3 flex items-center justify-between gap-3">
							<p class="break-all font-mono text-2xl font-bold tracking-wide text-base-content">{token}</p>
							<button class="btn btn-sm btn-outline btn-secondary shrink-0" type="button" onclick={copyToken}>
								{copied ? 'Copied!' : 'Copy'}
							</button>
						</div>
					</div>

					<form class="space-y-4" onsubmit={(event) => { event.preventDefault(); void setPin(); }}>
						<div class="form-control">
							<label class="label cursor-pointer justify-start gap-3">
								<input type="checkbox" class="checkbox checkbox-primary" bind:checked={tokenSaved} />
								<span class="label-text text-sm font-medium">I have saved my token in a safe place</span>
							</label>
						</div>

						<label class="form-control">
							<span class="label-text font-medium">PIN</span>
							<input class="input input-bordered" inputmode="numeric" autocomplete="new-password" bind:value={pin} minlength="4" maxlength="8" type="password" required />
						</label>
						<label class="form-control">
							<span class="label-text font-medium">Confirm PIN</span>
							<input class="input input-bordered" inputmode="numeric" autocomplete="new-password" bind:value={confirmPin} minlength="4" maxlength="8" type="password" required />
						</label>
						<button class="btn btn-primary w-full" type="submit" disabled={loading || !tokenSaved}>
							{loading ? 'Saving...' : 'Set PIN and continue'}
						</button>
					</form>
				</div>
			{:else}
				<div class="mt-6 space-y-4">
					<div role="alert" class="alert alert-warning mb-4">
						<svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 shrink-0 stroke-current" fill="none" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
						</svg>
						<div>
							<h3 class="font-bold">Save your token — it cannot be recovered</h3>
							<p class="text-sm">
								Your login token is shown only once. If you lose it, your account
								cannot be recovered. Write it down or store it in a password manager
								before continuing.
							</p>
						</div>
					</div>

					<button class="btn btn-primary w-full" type="button" onclick={createAccount} disabled={loading}>
						{loading ? 'Creating...' : 'Create new account'}
					</button>
					<a class="btn btn-ghost w-full" href="/login">I already have a token</a>
				</div>
			{/if}
		</section>
	</div>
</main>
