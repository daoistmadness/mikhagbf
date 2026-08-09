<script lang="ts">
	export let title: string;
	export let description: string = '';
	let className: string = '';
	export { className as class };
</script>

<div class="card bg-base-100 border border-dashed border-base-300 shadow-sm {className}">
	<div class="card-body items-center p-6 text-center sm:p-8">
		<h2 class="card-title text-base-content font-bold">{title}</h2>
		{#if description}
			<p class="max-w-md text-sm text-base-content/60">{description}</p>
		{/if}
		{#if $$slots.action}
			<div class="mt-2">
				<slot name="action" />
			</div>
		{/if}
	</div>
</div>
