<script lang="ts">
	type BreadcrumbItem = {
		label: string;
		href?: string;
	};

	type Props = {
		items: BreadcrumbItem[];
		class?: string;
	};

	let { items, class: className = '' }: Props = $props();
</script>

<nav aria-label="Breadcrumb" class={`w-full overflow-x-auto ${className}`}>
	<ol class="breadcrumbs min-w-max text-sm text-base-content/70">
		{#each items as item, index (item.href ?? `${item.label}-${index}`)}
			<li>
				{#if item.href && index < items.length - 1}
					<a href={item.href} class="hover:text-base-content">{item.label}</a>
				{:else}
					<span aria-current={index === items.length - 1 ? 'page' : undefined} class="text-base-content">
						{item.label}
					</span>
				{/if}
			</li>
		{/each}
	</ol>
</nav>
