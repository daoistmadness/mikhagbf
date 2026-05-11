<script lang="ts">
	import { page } from '$app/stores';
</script>

<div class="p-8">
	<h1 class="text-3xl font-bold text-red-600">Error {$page.status}</h1>
	<p class="mt-2 text-slate-700">{$page.error?.message || 'Something went wrong.'}</p>
	<a href="/" class="mt-4 inline-block text-blue-600 hover:underline">Go Home</a>
</div>
