<script lang="ts">
	import { page } from '$app/stores';
</script>

<div class="min-h-[50vh] flex items-center justify-center p-4">
	<div class="card bg-base-100 border border-base-200 shadow-sm max-w-md w-full">
		<div class="card-body gap-4 text-center">
			<div class="alert alert-error shadow-sm py-4">
				<h1 class="text-2xl font-bold">Error {$page.status}</h1>
			</div>
			
			<p class="text-base-content/70">{$page.error?.message || 'Something went wrong.'}</p>
			
			<div class="card-actions justify-center mt-2">
				<a href="/" class="btn btn-primary btn-sm">Go Home</a>
			</div>
		</div>
	</div>
</div>
