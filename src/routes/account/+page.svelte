<script lang="ts">
	import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import type { LayoutData } from '../$types';

	let { data }: { data: LayoutData } = $props();
</script>

<svelte:head>
	<title>Account Settings | Mikhagbf Roster Manager</title>
	<meta name="description" content="Manage your session, public sharing, backup, and account safety settings." />
</svelte:head>

<div class="max-w-4xl space-y-6 mx-auto">
	<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Account' }]} />

	<PageHeader
		title="Account Settings"
		category="Settings"
		description="Securely manage your session, public sharing configurations, and localized user database operations."
	/>

	<!-- Warning Alert block: Authentication Model Explanation -->
	<div role="alert" class="alert alert-warning items-start p-5 text-sm leading-relaxed border border-warning/20 bg-warning/5 shadow-md rounded-xl">
		<svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 shrink-0 stroke-current text-warning mt-0.5" fill="none" viewBox="0 0 24 24">
			<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
		</svg>
		<div>
			<h3 class="font-extrabold text-warning-content text-base">Token + PIN Security Notice</h3>
			<p class="mt-1 text-base-content/85">
				This application enforces a strict zero-PII storage policy. Your account is identified solely by a 
				<strong class="font-semibold text-warning-content">20-digit recovery token</strong> and a 
				<strong class="font-semibold text-warning-content">numeric PIN</strong>.
			</p>
			<ul class="list-disc pl-5 mt-2 space-y-1 text-base-content/80">
				<li>Your login token was displayed once during account creation.</li>
				<li><strong class="font-bold text-error">Lost tokens cannot be recovered.</strong> There is no email registration or recovery system.</li>
				<li>Always store your token securely in a password manager or write it down in a safe place.</li>
			</ul>
		</div>
	</div>

	<section class="grid gap-6 md:grid-cols-2">
		<!-- Section 1: Active Session & Logout -->
		<div class="card border border-base-300 bg-base-100 shadow-sm rounded-xl">
			<div class="card-body gap-4 p-6">
				<div class="flex items-center gap-3">
					<span class="text-2xl" aria-hidden="true">🔑</span>
					<div>
						<h2 class="card-title text-base font-bold">Active Session</h2>
						<p class="text-xs text-base-content/60 leading-normal mt-0.5">
							Manage your current browser login session.
						</p>
					</div>
				</div>

				{#if data.user}
					<div class="rounded-lg bg-base-200/50 border border-base-300/40 p-3.5 mt-2">
						<p class="text-[10px] font-bold uppercase tracking-wider text-base-content/40">Logged in as</p>
						<p class="text-xs font-mono text-base-content/80 truncate mt-1">{data.user.id}</p>
					</div>
				{/if}

				<div class="mt-4 border-t border-base-200/50 pt-4 flex flex-col gap-3">
					<form method="POST" action="/logout" class="w-full">
						<button type="submit" class="btn btn-error w-full min-h-11">
							🚪 Log out of browser
						</button>
					</form>
					<p class="text-xs text-base-content/60 text-center leading-relaxed">
						Log out of this browser session. Your roster data will remain securely saved in the database.
					</p>
				</div>
			</div>
		</div>

		<!-- Section 2: Public Share settings -->
		<div class="card border border-base-300 bg-base-100 shadow-sm rounded-xl">
			<div class="card-body gap-4 p-6">
				<div class="flex items-center gap-3">
					<span class="text-2xl" aria-hidden="true">🔗</span>
					<div>
						<h2 class="card-title text-base font-bold">Public Sharing</h2>
						<p class="text-xs text-base-content/60 leading-normal mt-0.5">
							Enable or disable shareable read-only snapshot links.
						</p>
					</div>
				</div>
				<p class="text-sm text-base-content/75 leading-relaxed">
					Public exports allow you to share a read-only view of your Granblue Fantasy characters, weapons, and summons with friends or external optimization utilities.
				</p>
				<div class="mt-auto pt-4">
					<a href="/profile" class="btn btn-outline w-full min-h-11">
						Configure Public Share
					</a>
				</div>
			</div>
		</div>

		<!-- Section 3: Backup & Restore -->
		<div class="card border border-base-300 bg-base-100 shadow-sm rounded-xl">
			<div class="card-body gap-4 p-6">
				<div class="flex items-center gap-3">
					<span class="text-2xl" aria-hidden="true">💾</span>
					<div>
						<h2 class="card-title text-base font-bold">Backup & Restore</h2>
						<p class="text-xs text-base-content/60 leading-normal mt-0.5">
							Download a complete backup or restore previously saved data.
						</p>
					</div>
				</div>
				<p class="text-sm text-base-content/75 leading-relaxed">
					Create full JSON data backups of your weapon copies, summon copies, element grids, team setups, and progression flags to keep your account data safe.
				</p>
				<div class="mt-auto pt-4">
					<a href="/backup" class="btn btn-outline w-full min-h-11">
						Backup Utilities
					</a>
				</div>
			</div>
		</div>

		<!-- Section 4: Setup Tools -->
		<div class="card border border-base-300 bg-base-100 shadow-sm rounded-xl">
			<div class="card-body gap-4 p-6">
				<div class="flex items-center gap-3">
					<span class="text-2xl" aria-hidden="true">🛠️</span>
					<div>
						<h2 class="card-title text-base font-bold">Setup Tools</h2>
						<p class="text-xs text-base-content/60 leading-normal mt-0.5">
							Perform destructive slates or seed starter grids.
						</p>
					</div>
				</div>
				<p class="text-sm text-base-content/75 leading-relaxed">
					Destructive-but-safe tools to reset your account copy-state data to a completely clean slate, or seed a starter Rank 120 Wind Omega test setup.
				</p>
				<div class="mt-auto pt-4">
					<a href="/setup" class="btn btn-outline w-full min-h-11">
						Setup & Reset Tools
					</a>
				</div>
			</div>
		</div>
	</section>
</div>
