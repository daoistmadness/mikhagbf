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
		<section class="w-full rounded-xl border border-base-300 bg-base-100 p-6 shadow-xl border-t-4 border-t-primary sm:p-8">
			<div class="space-y-2">
				<p class="text-xs font-bold uppercase tracking-wider text-primary">GBF Roster Manager</p>
				<h1 class="text-3xl font-extrabold tracking-tight">Create account</h1>
				<p class="text-sm leading-relaxed text-base-content/70">No email or username is collected. Your access token is shown once and cannot be recovered.</p>
			</div>

			{#if error}
				<div class="alert alert-error mt-6 text-sm flex items-start gap-2">
					<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 shrink-0 stroke-current" fill="none" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
					</svg>
					<span>{error}</span>
				</div>
			{/if}

			{#if token}
				<div class="mt-6 space-y-6">
					<div class="rounded-lg border border-warning/30 bg-warning/5 p-5 shadow-sm">
						<div class="flex items-center gap-2">
							<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-warning shrink-0 stroke-current" fill="none" viewBox="0 0 24 24">
								<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
							</svg>
							<p class="text-sm font-bold text-warning">Save this token now</p>
						</div>
						<div class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
							<p class="break-all font-mono text-2xl font-black tracking-widest text-base-content select-all bg-base-200/50 px-3 py-2 rounded-md border border-base-300/40">{token}</p>
							<button class="btn btn-md btn-outline btn-secondary shrink-0" type="button" onclick={copyToken}>
								{copied ? 'Copied!' : 'Copy Token'}
							</button>
						</div>
					</div>

					<form class="space-y-5" onsubmit={(event) => { event.preventDefault(); void setPin(); }}>
						<div class="form-control">
							<label class="label cursor-pointer justify-start gap-3 items-start">
								<input type="checkbox" class="checkbox checkbox-primary mt-0.5" bind:checked={tokenSaved} />
								<span class="label-text text-sm font-medium leading-tight">I have saved my token in a safe place</span>
							</label>
						</div>

						<div class="grid gap-4 sm:grid-cols-2">
							<div class="form-control w-full">
								<label for="pin-input" class="label pb-1">
									<span class="label-text font-semibold text-sm">PIN</span>
								</label>
								<input
									id="pin-input"
									class="input input-bordered w-full font-mono text-center tracking-widest text-lg"
									inputmode="numeric"
									autocomplete="new-password"
									placeholder="••••"
									bind:value={pin}
									minlength="4"
									maxlength="8"
									type="password"
									required
								/>
							</div>
							<div class="form-control w-full">
								<label for="confirm-pin-input" class="label pb-1">
									<span class="label-text font-semibold text-sm">Confirm PIN</span>
								</label>
								<input
									id="confirm-pin-input"
									class="input input-bordered w-full font-mono text-center tracking-widest text-lg"
									inputmode="numeric"
									autocomplete="new-password"
									placeholder="••••"
									bind:value={confirmPin}
									minlength="4"
									maxlength="8"
									type="password"
									required
								/>
							</div>
						</div>

						<button class="btn btn-primary w-full mt-2" type="submit" disabled={loading || !tokenSaved}>
							{loading ? 'Saving PIN...' : 'Set PIN and continue'}
						</button>
					</form>
				</div>
			{:else}
				<div class="mt-6 space-y-5">
					<div role="alert" class="alert alert-warning items-start p-4 text-sm leading-relaxed border border-warning/20 bg-warning/5 shadow-sm">
						<svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 shrink-0 stroke-current text-warning" fill="none" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
						</svg>
						<div>
							<h3 class="font-extrabold text-warning-content">Save your token — it cannot be recovered</h3>
							<p class="mt-1 text-base-content/85">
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
					<a class="btn btn-ghost btn-xs mt-2 w-full text-base-content/40 hover:text-base-content" href="/landing">Learn more about the app</a>
				</div>
			{/if}
		</section>
	</div>
</main>
