<script lang="ts">
	let dropdownOpen = false;

	function closeDropdown() {
		dropdownOpen = false;
	}
</script>

<div class="dropdown dropdown-end">
	<button
		tabindex="0"
		class="btn btn-ghost btn-circle min-h-11 h-11 w-11 flex items-center justify-center border border-base-300 bg-base-200/50 hover:bg-base-300/50"
		aria-label="Account menu"
		onclick={() => dropdownOpen = !dropdownOpen}
	>
		<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 stroke-current" fill="none" viewBox="0 0 24 24">
			<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
		</svg>
	</button>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<ul
		tabindex="0"
		class="dropdown-content menu p-2 shadow-xl bg-base-100 border border-base-200 rounded-box w-56 mt-2 z-[60]"
	>
		<li class="menu-title px-4 py-2 text-xs font-bold uppercase tracking-wider text-base-content/40">Account</li>
		<li>
			<a href="/account" class="flex items-center gap-2 py-2.5 text-sm font-medium" onclick={closeDropdown}>
				<span class="text-base" aria-hidden="true">⚙️</span> Account Settings
			</a>
		</li>
		<li>
			<a href="/profile" class="flex items-center gap-2 py-2.5 text-sm font-medium" onclick={closeDropdown}>
				<span class="text-base" aria-hidden="true">🔗</span> Share Settings
			</a>
		</li>
		<li>
			<a href="/backup" class="flex items-center gap-2 py-2.5 text-sm font-medium" onclick={closeDropdown}>
				<span class="text-base" aria-hidden="true">💾</span> Backup & Restore
			</a>
		</li>
		<li>
			<a href="/setup" class="flex items-center gap-2 py-2.5 text-sm font-medium" onclick={closeDropdown}>
				<span class="text-base" aria-hidden="true">🛠️</span> Setup Tools
			</a>
		</li>
		<div class="my-1 border-t border-base-200"></div>
		<li>
			<form method="POST" action="/logout" class="w-full p-0">
				<button
					type="submit"
					class="w-full text-left text-error hover:bg-error/10 hover:text-error py-2.5 px-4 text-sm font-semibold flex items-center gap-2"
				>
					<span class="text-base" aria-hidden="true">🚪</span> Log out
				</button>
			</form>
		</li>
	</ul>
</div>
