<script lang="ts">
	const elements = [
		{ value: 'Fire' },
		{ value: 'Water' },
		{ value: 'Earth' },
		{ value: 'Wind' },
		{ value: 'Light' },
		{ value: 'Dark' }
	] as const;

	type ElementName = (typeof elements)[number]['value'];

	type Props = {
		active: ElementName;
		label?: string;
		class?: string;
		hrefForElement?: (element: ElementName) => string;
		onChange?: (element: ElementName) => void;
	};

	let {
		active,
		label = 'Switch element',
		class: className = '',
		hrefForElement,
		onChange
	}: Props = $props();

	function handleSelect(element: ElementName) {
		onChange?.(element);
	}
</script>

<section class={`space-y-2 ${className}`} aria-label={`${label}. Current element: ${active}`}>
	<p class="text-xs font-semibold uppercase tracking-wide text-base-content/50">{label}</p>
	<div class="flex gap-2 overflow-x-auto pb-2 [-webkit-overflow-scrolling:touch] snap-x">
		{#each elements as element (element.value)}
			{#if hrefForElement}
				<a
					href={hrefForElement(element.value)}
					aria-current={active === element.value ? 'page' : undefined}
					aria-label={`${element.value}${active === element.value ? ', selected' : ''}`}
					class={`btn btn-sm min-h-11 shrink-0 snap-start whitespace-nowrap rounded-full px-4 ${
						active === element.value
							? 'btn-primary'
							: 'btn-outline border-base-300 text-base-content/80 hover:border-primary/40 hover:text-base-content'
					}`}
				>
					{element.value}
					{#if active === element.value}
						<span class="sr-only">selected</span>
					{/if}
				</a>
			{:else}
				<button
					type="button"
					onclick={() => handleSelect(element.value)}
					aria-pressed={active === element.value}
					aria-label={`${element.value}${active === element.value ? ', selected' : ''}`}
					class={`btn btn-sm min-h-11 shrink-0 snap-start whitespace-nowrap rounded-full px-4 ${
						active === element.value
							? 'btn-primary'
							: 'btn-outline border-base-300 text-base-content/80 hover:border-primary/40 hover:text-base-content'
					}`}
				>
					{element.value}
					{#if active === element.value}
						<span class="sr-only">selected</span>
					{/if}
				</button>
			{/if}
		{/each}
	</div>
</section>
