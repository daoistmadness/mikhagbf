<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';

	// Automatically redirect to characters roster as it's the primary view
	onMount(() => {
		goto('/roster/characters');
	});
</script>

<div class="flex items-center justify-center min-h-[60vh]">
	<div class="text-center animate-pulse">
		<h1 class="text-2xl font-bold text-slate-800 mb-2">Loading Granblue Roster...</h1>
		<p class="text-slate-500">Redirecting to characters view</p>
	</div>
</div>
