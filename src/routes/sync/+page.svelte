<script lang="ts">
	import { goto } from '$app/navigation';

	function openSyncTool() {
		goto('/sync-tool');
	}
</script>

<div class="max-w-2xl">
	<h1 class="text-2xl font-bold mb-4">Sync Data</h1>
	<div class="bg-amber-50 border border-amber-200 rounded-lg p-4 text-amber-900 space-y-3">
		<p>
			Server-side Wiki sync is disabled because Cloudflare-hosted requests are prone to GBF Wiki
			403 blocks. Use the browser-based sync tool instead.
		</p>
		<button
			type="button"
			on:click={openSyncTool}
			class="px-4 py-2 bg-amber-700 text-white rounded hover:bg-amber-800"
		>
			Open Sync Tool
		</button>
	</div>
</div>
