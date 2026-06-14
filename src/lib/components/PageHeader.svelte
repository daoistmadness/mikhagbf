<script lang="ts">
	export let title: string;
	export let description: string = '';
	export let category: string = '';
	let className: string = '';
	export { className as class };
</script>

<section class="space-y-3 {className}">
	{#if category || $$slots.metadata}
		<div class="flex flex-wrap items-center gap-3">
			{#if category}
				<p class="text-sm font-semibold uppercase tracking-wide text-primary">{category}</p>
			{/if}
			<slot name="metadata" />
		</div>
	{/if}
	<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div class="min-w-0 font-sans">
			<h1 class="text-2xl font-bold text-base-content sm:text-3xl">{title}</h1>
			{#if description}
				<p class="mt-1 max-w-3xl text-sm leading-relaxed text-base-content/70">
					{description}
				</p>
			{/if}
		</div>
		{#if $$slots.actions}
			<div class="flex w-full flex-col gap-2 [&>*]:w-full sm:w-auto sm:shrink-0 sm:flex-row sm:items-center sm:[&>*]:w-auto">
				<slot name="actions" />
			</div>
		{/if}
	</div>
</section>
